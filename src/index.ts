// ─── High-level facade (recommended) ───────────────────────────────
export { FacebookSDK } from "./facade";
export type { SdkConfig, SdkResult } from "./facade";

// ─── Main Client ────────────────────────────────────────────────────
export { MetaLeadsClient } from "./client";

// ─── Webhook Helpers ────────────────────────────────────────────────
export {
    createLeadWebhookHandler,
    extractField,
    extractAllFields,
} from "./webhook";

// ─── Errors ─────────────────────────────────────────────────────────
export { MetaLeadsApiError, MetaLeadsNetworkError } from "./errors";

// ─── Token store (default implementation) ───────────────────────────
export { InMemoryTokenStore } from "./stores";

// ─── Types ──────────────────────────────────────────────────────────
export type {
    ApiErrorBody,
    Company,
    CompanyDetails,
    CreateCompanyParams,
    CreateCompanyResponse,
    FormDetails,
    FormDetailsApiResponse,
    FormQuestion,
    FormSummary,
    FormSummaryApiRow,
    FormsListApiResponse,
    LeadData,
    LeadEntry,
    LeadFieldData,
    LeadWebhookPayload,
    ListLeadsOptions,
    MetaLeadsClientConfig,
    PageList,
    PageSummary,
    PaginatedLeads,
    SdkAuthError,
    TokenStore,
    TokenStoreData,
    WebhookHandlerOptions,
} from "./types";
