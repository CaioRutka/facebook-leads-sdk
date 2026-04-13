import { MetaLeadsClient } from "./client";
import { MetaLeadsApiError, MetaLeadsNetworkError } from "./errors";
import type {
    CompanyDetails,
    CreateCompanyParams,
    CreateCompanyResponse,
    FormDetails,
    FormSummary,
    ListLeadsOptions,
    MetaLeadsClientConfig,
    PaginatedLeads,
    PageList,
    TokenStore,
    SdkAuthError,
} from "./types";

/**
 * High-level SDK configuration (credentials + optional token / HTTP behaviour).
 * Passes through to {@link MetaLeadsClient} — Meta tokens stay on the server; this only configures the HTTP client.
 */
export interface SdkConfig {
    baseUrl: string;
    apiKey: string;
    companyId: string;
    tokenStore?: TokenStore;
    timeout?: number;
    retries?: number;
    tokenExpiringThresholdDays?: number;
    tokenCheckIntervalMs?: number;
    headers?: Record<string, string>;
    /** Fires when the server-side Meta user token is close to expiry (info from GET /api/companies). */
    onTokenExpiring?: (daysLeft: number) => void;
    onAuthError?: (error: SdkAuthError) => void;
}

/**
 * Result envelope — no thrown errors; check `success` before using `data`.
 */
export type SdkResult<T> =
    | { success: true; data: T }
    | { success: false; error: string; details?: unknown };

function toClientConfig(config: SdkConfig): MetaLeadsClientConfig {
    return {
        baseUrl: config.baseUrl,
        apiKey: config.apiKey,
        companyId: config.companyId,
        tokenStore: config.tokenStore,
        timeout: config.timeout,
        retries: config.retries,
        tokenExpiringThresholdDays: config.tokenExpiringThresholdDays,
        tokenCheckIntervalMs: config.tokenCheckIntervalMs,
        headers: config.headers,
        onTokenExpiring: config.onTokenExpiring,
        onAuthError: config.onAuthError,
    };
}

function fail<T>(e: unknown): SdkResult<T> {
    if (e instanceof MetaLeadsApiError) {
        return {
            success: false,
            error: e.message,
            details: { status: e.status, body: e.body },
        };
    }
    if (e instanceof MetaLeadsNetworkError) {
        return {
            success: false,
            error: e.message,
            details: e.cause ? { cause: e.cause } : undefined,
        };
    }
    return {
        success: false,
        error: e instanceof Error ? e.message : String(e),
    };
}

/**
 * High-level facade over {@link MetaLeadsClient}: flat methods, `{ success, data | error }` results (no exceptions).
 *
 * @example
 * ```typescript
 * const fb = new FacebookSDK({
 *   baseUrl: "https://api.example.com",
 *   apiKey: "mk_...",
 *   companyId: "uuid",
 * });
 * const r = await fb.getLeads({ page: 1, limit: 20 });
 * if (r.success) console.log(r.data.leads);
 * else console.error(r.error, r.details);
 * ```
 */
export class FacebookSDK {
    private readonly client: MetaLeadsClient;

    constructor(config: SdkConfig) {
        this.client = new MetaLeadsClient(toClientConfig(config));
    }

    /**
     * Provision a tenant (no API key yet). Returns `data.apiKey` once — store securely.
     */
    static async createCompany(params: CreateCompanyParams): Promise<SdkResult<CreateCompanyResponse>> {
        try {
            const data = await MetaLeadsClient.createCompany(params);
            return { success: true, data };
        } catch (e) {
            return fail(e);
        }
    }

    async getCompany(): Promise<SdkResult<CompanyDetails>> {
        try {
            const data = await this.client.companies.get();
            return { success: true, data };
        } catch (e) {
            return fail(e);
        }
    }

    async getLeads(options?: ListLeadsOptions): Promise<SdkResult<PaginatedLeads>> {
        try {
            const data = await this.client.leads.list(options);
            return { success: true, data };
        } catch (e) {
            return fail(e);
        }
    }

    async getPages(): Promise<SdkResult<PageList>> {
        try {
            const data = await this.client.pages.list();
            return { success: true, data };
        } catch (e) {
            return fail(e);
        }
    }

    async getForms(): Promise<SdkResult<FormSummary[]>> {
        try {
            const data = await this.client.forms.list();
            return { success: true, data };
        } catch (e) {
            return fail(e);
        }
    }

    async getFormDetails(formId: string): Promise<SdkResult<FormDetails>> {
        try {
            const data = await this.client.forms.get(formId);
            return { success: true, data };
        } catch (e) {
            return fail(e);
        }
    }

    async setWebhookUrl(url: string): Promise<SdkResult<void>> {
        try {
            await this.client.webhook.setUrl(url);
            return { success: true, data: undefined };
        } catch (e) {
            return fail(e);
        }
    }

    async getWebhookUrl(): Promise<SdkResult<string | null>> {
        try {
            const data = await this.client.webhook.getUrl();
            return { success: true, data };
        } catch (e) {
            return fail(e);
        }
    }

    /**
     * Browser redirect URL for Meta OAuth — user completes login; tokens are stored by meta-leads-core.
     */
    getOAuthUrl(): string {
        return this.client.auth.getOAuthUrl();
    }

    async checkHealth(): Promise<SdkResult<{ status: string; service: string; timestamp: string }>> {
        try {
            const data = await this.client.health();
            return { success: true, data };
        } catch (e) {
            return fail(e);
        }
    }
}
