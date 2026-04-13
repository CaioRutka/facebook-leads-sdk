import type { MetaLeadsClient } from "../client";
import type { PageList } from "../types";

/**
 * Facebook pages linked to the configured company.
 */
export class PagesResource {
    constructor(private readonly client: MetaLeadsClient) {}

    async list(): Promise<PageList> {
        return this.client.request<PageList>(
            "GET",
            `/api/companies/${this.client.companyId}/pages`
        );
    }
}
