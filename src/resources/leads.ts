import type { MetaLeadsClient } from "../client";
import type { ListLeadsOptions, PaginatedLeads } from "../types";

/**
 * List leads captured by meta-leads-core for the configured company.
 */
export class LeadsResource {
    constructor(private readonly client: MetaLeadsClient) {}

    /**
     * Paginated leads (newest first).
     */
    async list(options?: ListLeadsOptions): Promise<PaginatedLeads> {
        const params: Record<string, string> = {};
        if (options?.page) params.page = String(options.page);
        if (options?.limit) params.limit = String(options.limit);

        return this.client.request<PaginatedLeads>(
            "GET",
            `/api/companies/${this.client.companyId}/leads`,
            { params }
        );
    }
}
