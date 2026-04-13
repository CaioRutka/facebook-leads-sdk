import type { MetaLeadsClient } from "../client";
import type {
    FormDetails,
    FormDetailsApiResponse,
    FormSummary,
    FormSummaryApiRow,
    FormsListApiResponse,
} from "../types";

function mapRowToSummary(row: FormSummaryApiRow): FormSummary {
    return {
        id: row.formId,
        name: row.formName,
        status: row.status,
        locale: row.locale,
        pageId: row.pageId,
        pageName: row.pageName,
        createdTime: row.createdTime,
    };
}

function normalizeFormDetails(raw: Record<string, unknown>): FormDetails {
    const thankRaw = raw.thank_you_page ?? raw.thankYouPage;
    let thankYouPage: FormDetails["thankYouPage"];
    if (thankRaw && typeof thankRaw === "object") {
        const t = thankRaw as Record<string, unknown>;
        thankYouPage = {
            title: t.title as string | undefined,
            body: t.body as string | undefined,
            button_text: t.button_text as string | undefined,
            button_type: t.button_type as string | undefined,
            website_url: t.website_url as string | undefined,
        };
    }

    return {
        id: String(raw.id ?? ""),
        name: String(raw.name ?? ""),
        status: String(raw.status ?? ""),
        locale: String(raw.locale ?? ""),
        questions: Array.isArray(raw.questions) ? (raw.questions as FormDetails["questions"]) : [],
        thankYouPage,
    };
}

/**
 * Lead Ads forms for pages connected to the configured company.
 */
export class FormsResource {
    constructor(private readonly client: MetaLeadsClient) {}

    /**
     * All forms discovered across connected Facebook pages.
     */
    async list(): Promise<FormSummary[]> {
        const res = await this.client.request<FormsListApiResponse>(
            "GET",
            `/api/companies/${this.client.companyId}/forms`
        );
        return (res.forms ?? []).map(mapRowToSummary);
    }

    /**
     * Single form definition (questions, thank-you page, etc.).
     */
    async get(formId: string): Promise<FormDetails> {
        const res = await this.client.request<FormDetailsApiResponse>(
            "GET",
            `/api/companies/${this.client.companyId}/forms/${encodeURIComponent(formId)}`
        );
        return normalizeFormDetails(res.form);
    }
}
