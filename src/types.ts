// ─── Meta Graph API Responses ────────────────────────────────────────

export interface LeadFieldData {
    /** Field name (e.g. "full_name", "email", "phone_number") */
    name: string;
    /** Field values */
    values: string[];
}

export interface LeadData {
    /** Meta lead ID */
    id: string;
    /** ISO timestamp of when the lead was created */
    created_time: string;
    /** Form field data submitted by the user */
    field_data: LeadFieldData[];
    /** ID of the Lead Ads form */
    form_id?: string;
    /** ID of the ad that generated the lead */
    ad_id?: string;
    /** ID of the ad group */
    adgroup_id?: string;
}

// ─── Dispatch Payload (what your CRM receives via webhook) ──────────

export interface LeadWebhookPayload {
    /** Meta lead ID */
    leadgenId: string;
    /** Facebook Page ID */
    pageId: string;
    /** Facebook Page name */
    pageName: string;
    /** Company ID in meta-leads-core */
    companyId: string;
    /** Full lead data from Meta Graph API */
    leadData: LeadData;
    /** ISO timestamp of when the lead was received by the server */
    receivedAt: string;
}

// ─── API Responses ──────────────────────────────────────────────────

export interface Company {
    id: string;
    name: string;
    apiKey: string;
    webhookUrl: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface CreateCompanyResponse extends Company {
    /** Warning: store this securely — it will not be shown again */
    message: string;
}

export interface CompanyDetails {
    id: string;
    name: string;
    webhookUrl: string | null;
    createdAt: string;
    facebookConnected: boolean;
    tokenExpiresAt: string | null;
    /** Present when server returns integration expiry state */
    tokenExpired?: boolean | null;
    pages: PageSummary[];
    totalLeads: number;
}

export interface PageSummary {
    id: string;
    pageId: string;
    pageName: string;
    totalLeads: number;
    createdAt: string;
}

export interface LeadEntry {
    id: string;
    leadgenId: string;
    pageName: string;
    pageId: string;
    rawData: LeadData;
    createdAt: string;
}

export interface PaginatedLeads {
    companyId: string;
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    leads: LeadEntry[];
}

export interface PageList {
    companyId: string;
    pages: PageSummary[];
}

export interface FormSummary {
    id: string;
    name: string;
    status: string;
    locale: string;
    pageId: string;
    pageName: string;
    /** ISO time from Meta when available */
    createdTime?: string;
}

/** Raw item from GET /api/companies/:id/forms (before normalisation) */
export interface FormSummaryApiRow {
    formId: string;
    formName: string;
    status: string;
    locale: string;
    createdTime: string;
    pageId: string;
    pageName: string;
}

export interface FormsListApiResponse {
    companyId: string;
    /** Omitted when no pages are connected yet */
    totalForms?: number;
    forms?: FormSummaryApiRow[];
    message?: string;
}

export interface FormDetailsApiResponse {
    companyId: string;
    /** Raw Lead Ads form object from the Meta Graph API */
    form: Record<string, unknown>;
}

export interface FormDetails {
    id: string;
    name: string;
    status: string;
    locale: string;
    questions: FormQuestion[];
    thankYouPage?: {
        title?: string;
        body?: string;
        button_text?: string;
        button_type?: string;
        website_url?: string;
    };
}

export interface FormQuestion {
    key: string;
    label: string;
    type: string;
    options?: Array<{ value: string; key: string }>;
}

// ─── Errors (body shape) ───────────────────────────────────────────

export interface ApiErrorBody {
    error?: string;
    message?: string;
    details?: unknown;
}

// ─── Token storage (adapter) ───────────────────────────────────────

/**
 * Optional OAuth/token fields — the meta-leads-core API does not expose user tokens on GET;
 * persist them only if your app receives them through a custom flow.
 */
export interface TokenStoreData {
    /** When the long-lived user token expires (synced from GET /api/companies/:id). */
    tokenExpiresAt: Date;
    accessToken?: string;
    longLivedToken?: string;
}

/**
 * Pluggable persistence for token metadata (and optional token strings).
 * Implement with Prisma, Redis, etc. See README.
 */
export interface TokenStore {
    get(companyId: string): Promise<TokenStoreData | null>;
    save(companyId: string, data: TokenStoreData): Promise<void>;
    delete(companyId: string): Promise<void>;
}

/** Error shape passed to `onAuthError` (avoids circular imports with MetaLeadsApiError). */
export interface SdkAuthError {
    status: number;
    message: string;
    body: ApiErrorBody;
}

// ─── SDK Config ─────────────────────────────────────────────────────

export interface MetaLeadsClientConfig {
    /** Base URL of your meta-leads-core server (e.g. "https://api.example.com") */
    baseUrl: string;
    /** API key obtained when creating a company (x-api-key header) */
    apiKey: string;
    /** Tenant id — used for all resource paths so callers do not repeat it */
    companyId: string;
    /** Optional persistence for token expiry (and optional token strings) */
    tokenStore?: TokenStore;
    /** Request timeout in milliseconds (default: 10000) */
    timeout?: number;
    /** Max retries for transient failures (5xx, network). Default 3. */
    retries?: number;
    /** Warn when token expires in fewer than this many days (default 7). */
    tokenExpiringThresholdDays?: number;
    /** Minimum interval between token expiry checks, ms (default 300000 = 5 min) */
    tokenCheckIntervalMs?: number;
    /** Custom headers to include in every request */
    headers?: Record<string, string>;
    /** Called when Meta user token is within `tokenExpiringThresholdDays` of expiry or already expired */
    onTokenExpiring?: (daysLeft: number) => void;
    /** Called on 401 responses before the error is thrown */
    onAuthError?: (error: SdkAuthError) => void;
}

/** Parameters for {@link MetaLeadsClient.createCompany} (no API key yet). */
export interface CreateCompanyParams {
    baseUrl: string;
    name: string;
    webhookUrl?: string;
    timeout?: number;
    retries?: number;
    headers?: Record<string, string>;
}

export interface ListLeadsOptions {
    page?: number;
    limit?: number;
}

// ─── Webhook Handler Options ────────────────────────────────────────

export interface WebhookHandlerOptions {
    /** Callback invoked for each incoming lead */
    onLead: (lead: LeadWebhookPayload) => Promise<void> | void;
    /** Optional error handler */
    onError?: (error: Error, lead?: LeadWebhookPayload) => void;
}

