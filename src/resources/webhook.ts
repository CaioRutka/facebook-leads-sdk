import type { MetaLeadsClient } from "../client";
import type { CompanyDetails } from "../types";

/**
 * Configure where meta-leads-core dispatches new leads (your CRM endpoint).
 */
export class WebhookResource {
    constructor(private readonly client: MetaLeadsClient) {}

    /**
     * Set or replace the outbound webhook URL for the configured company.
     */
    async setUrl(url: string): Promise<void> {
        await this.client.request("PATCH", `/api/companies/${this.client.companyId}/webhook`, {
            body: { webhookUrl: url },
        });
    }

    /**
     * Read the current webhook URL from company settings.
     */
    async getUrl(): Promise<string | null> {
        const details = await this.client.request<CompanyDetails>(
            "GET",
            `/api/companies/${this.client.companyId}`
        );
        return details.webhookUrl;
    }
}
