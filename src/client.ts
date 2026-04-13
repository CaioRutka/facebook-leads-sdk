import type {
    ApiErrorBody,
    CompanyDetails,
    CreateCompanyParams,
    CreateCompanyResponse,
    MetaLeadsClientConfig,
} from "./types";
import { MetaLeadsApiError, MetaLeadsNetworkError } from "./errors";
import { CompaniesResource } from "./resources/companies";
import { LeadsResource } from "./resources/leads";
import { PagesResource } from "./resources/pages";
import { FormsResource } from "./resources/forms";
import { AuthResource } from "./resources/auth";
import { WebhookResource } from "./resources/webhook";

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Main client for interacting with the meta-leads-core API.
 *
 * @example
 * ```typescript
 * const client = new MetaLeadsClient({
 *   baseUrl: 'https://your-api.com',
 *   apiKey: 'mk_abc123...',
 *   companyId: 'uuid',
 * });
 *
 * const details = await client.companies.get();
 * const { leads } = await client.leads.list({ page: 1 });
 * ```
 */
export class MetaLeadsClient {
    readonly baseUrl: string;
    readonly companyId: string;

    private readonly apiKey: string;
    private readonly timeout: number;
    private readonly maxRetries: number;
    private readonly customHeaders: Record<string, string>;
    private readonly config: MetaLeadsClientConfig;

    private lastTokenCheckAt = 0;
    private tokenExpiringNotified = false;

    /** Company profile for the configured tenant */
    readonly companies: CompaniesResource;
    readonly leads: LeadsResource;
    readonly pages: PagesResource;
    readonly forms: FormsResource;
    readonly auth: AuthResource;
    readonly webhook: WebhookResource;

    constructor(config: MetaLeadsClientConfig) {
        this.config = config;
        this.baseUrl = config.baseUrl.replace(/\/+$/, "");
        this.companyId = config.companyId;
        this.apiKey = config.apiKey;
        this.timeout = config.timeout ?? 10_000;
        this.maxRetries = Math.max(1, config.retries ?? 3);
        this.customHeaders = config.headers ?? {};

        this.companies = new CompaniesResource(this);
        this.leads = new LeadsResource(this);
        this.pages = new PagesResource(this);
        this.forms = new FormsResource(this);
        this.auth = new AuthResource(this);
        this.webhook = new WebhookResource(this);
    }

    /**
     * Create a new company (no API key yet). Use this before constructing {@link MetaLeadsClient}.
     */
    static async createCompany(params: CreateCompanyParams): Promise<CreateCompanyResponse> {
        const baseUrl = params.baseUrl.replace(/\/+$/, "");
        const timeout = params.timeout ?? 10_000;
        const maxRetries = Math.max(1, params.retries ?? 3);
        const headers: Record<string, string> = {
            "Content-Type": "application/json",
            ...(params.headers ?? {}),
        };

        let lastError: unknown;
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                return await MetaLeadsClient.singleFetch<CreateCompanyResponse>(
                    baseUrl,
                    "POST",
                    "/api/companies",
                    {
                        headers,
                        timeout,
                        body: {
                            name: params.name,
                            ...(params.webhookUrl ? { webhookUrl: params.webhookUrl } : {}),
                        },
                    }
                );
            } catch (e) {
                lastError = e;
                if (e instanceof MetaLeadsApiError) {
                    if (e.status >= 400 && e.status < 500) throw e;
                } else if (!(e instanceof MetaLeadsNetworkError)) {
                    throw e;
                }
                if (attempt === maxRetries) break;
                await sleep(1000 * Math.pow(2, attempt - 1));
            }
        }
        throw lastError;
    }

    private static async singleFetch<T>(
        baseUrl: string,
        method: string,
        path: string,
        options: {
            headers: Record<string, string>;
            timeout: number;
            body?: unknown;
            params?: Record<string, string>;
        }
    ): Promise<T> {
        const url = new URL(`${baseUrl}${path}`);
        if (options.params) {
            for (const [key, value] of Object.entries(options.params)) {
                url.searchParams.set(key, value);
            }
        }

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), options.timeout);

        try {
            const response = await fetch(url.toString(), {
                method,
                headers: options.headers,
                body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
                signal: controller.signal,
            });

            if (!response.ok) {
                let errorBody: ApiErrorBody = {};
                try {
                    errorBody = (await response.json()) as ApiErrorBody;
                } catch {
                    /* empty */
                }
                throw new MetaLeadsApiError(response.status, errorBody);
            }

            if (response.status === 204) {
                return undefined as T;
            }

            return (await response.json()) as T;
        } catch (error) {
            if (error instanceof MetaLeadsApiError) {
                throw error;
            }
            if (error instanceof DOMException && error.name === "AbortError") {
                throw new MetaLeadsNetworkError(
                    `Request to ${method} ${path} timed out after ${options.timeout}ms`
                );
            }
            throw new MetaLeadsNetworkError(
                `Network error on ${method} ${path}: ${error instanceof Error ? error.message : String(error)}`,
                error instanceof Error ? error : undefined
            );
        } finally {
            clearTimeout(timeoutId);
        }
    }

    private async ensureTokenMeta(): Promise<void> {
        if (!this.config.onTokenExpiring) {
            return;
        }

        const interval = this.config.tokenCheckIntervalMs ?? 300_000;
        const now = Date.now();
        if (now - this.lastTokenCheckAt < interval) {
            return;
        }
        this.lastTokenCheckAt = now;

        await this.syncTokenStateFromCompany();
    }

    private async maybeSyncTokenFromServer(): Promise<void> {
        const interval = this.config.tokenCheckIntervalMs ?? 300_000;
        if (Date.now() - this.lastTokenCheckAt < interval) {
            return;
        }
        this.lastTokenCheckAt = Date.now();
        await this.syncTokenStateFromCompany();
    }

    private async syncTokenStateFromCompany(): Promise<void> {
        const details = await this.request<CompanyDetails>("GET", `/api/companies/${this.companyId}`, {
            skipTokenCheck: true,
        });

        if (!details.tokenExpiresAt) {
            this.tokenExpiringNotified = false;
            return;
        }

        const expiresAt = new Date(details.tokenExpiresAt);
        const thresholdDays = this.config.tokenExpiringThresholdDays ?? 7;
        const msPerDay = 86_400_000;
        const daysLeft = (expiresAt.getTime() - Date.now()) / msPerDay;

        if (this.config.tokenStore) {
            const prev = await this.config.tokenStore.get(this.companyId);
            await this.config.tokenStore.save(this.companyId, {
                ...prev,
                tokenExpiresAt: expiresAt,
                accessToken: prev?.accessToken,
                longLivedToken: prev?.longLivedToken,
            });
        }

        if (!this.config.onTokenExpiring) {
            return;
        }

        if (daysLeft >= thresholdDays) {
            this.tokenExpiringNotified = false;
            return;
        }

        if (!this.tokenExpiringNotified) {
            this.config.onTokenExpiring(daysLeft);
            this.tokenExpiringNotified = true;
        }
    }

    /**
     * Single HTTP round-trip (no retries, no token pre-check).
     */
    private async doFetch<T>(
        method: string,
        path: string,
        options?: { body?: unknown; params?: Record<string, string> }
    ): Promise<T> {
        const url = new URL(`${this.baseUrl}${path}`);

        if (options?.params) {
            for (const [key, value] of Object.entries(options.params)) {
                url.searchParams.set(key, value);
            }
        }

        const headers: Record<string, string> = {
            "Content-Type": "application/json",
            ...this.customHeaders,
        };

        if (this.apiKey) {
            headers["x-api-key"] = this.apiKey;
        }

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeout);

        try {
            const response = await fetch(url.toString(), {
                method,
                headers,
                body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
                signal: controller.signal,
            });

            if (!response.ok) {
                let errorBody: ApiErrorBody = {};
                try {
                    errorBody = (await response.json()) as ApiErrorBody;
                } catch {
                    /* empty */
                }
                throw new MetaLeadsApiError(response.status, errorBody);
            }

            if (response.status === 204) {
                return undefined as T;
            }

            return (await response.json()) as T;
        } catch (error) {
            if (error instanceof MetaLeadsApiError) {
                throw error;
            }
            if (error instanceof DOMException && error.name === "AbortError") {
                throw new MetaLeadsNetworkError(
                    `Request to ${method} ${path} timed out after ${this.timeout}ms`
                );
            }
            throw new MetaLeadsNetworkError(
                `Network error on ${method} ${path}: ${error instanceof Error ? error.message : String(error)}`,
                error instanceof Error ? error : undefined
            );
        } finally {
            clearTimeout(timeoutId);
        }
    }

    /**
     * Internal method used by resources. Handles retries, optional token sync, and typed errors.
     */
    async request<T>(
        method: string,
        path: string,
        options?: {
            body?: unknown;
            params?: Record<string, string>;
            /** Skip token expiry sync (prevents recursion) */
            skipTokenCheck?: boolean;
        }
    ): Promise<T> {
        if (!options?.skipTokenCheck) {
            if (this.config.onTokenExpiring) {
                await this.ensureTokenMeta();
            } else if (this.config.tokenStore) {
                await this.maybeSyncTokenFromServer();
            }
        }

        let lastError: unknown;

        for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
            try {
                return await this.doFetch<T>(method, path, options);
            } catch (error) {
                lastError = error;

                if (error instanceof MetaLeadsApiError) {
                    if (error.status === 401) {
                        this.config.onAuthError?.({
                            status: error.status,
                            message: error.message,
                            body: error.body,
                        });
                        throw error;
                    }
                    if (error.status >= 400 && error.status < 500) {
                        throw error;
                    }
                } else if (!(error instanceof MetaLeadsNetworkError)) {
                    throw error;
                }

                if (attempt === this.maxRetries) {
                    break;
                }

                const delay = 1000 * Math.pow(2, attempt - 1);
                await sleep(delay);
            }
        }

        throw lastError;
    }

    /**
     * Check if the server is healthy.
     */
    async health(): Promise<{ status: string; service: string; timestamp: string }> {
        return MetaLeadsClient.singleFetch<{ status: string; service: string; timestamp: string }>(
            this.baseUrl,
            "GET",
            "/health",
            {
                headers: { ...this.customHeaders },
                timeout: this.timeout,
            }
        );
    }
}
