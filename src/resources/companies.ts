import type { MetaLeadsClient } from "../client";
import type { CompanyDetails } from "../types";

/**
 * Company profile for the tenant bound to {@link MetaLeadsClient}.
 *
 * To provision a new tenant, use {@link MetaLeadsClient.createCompany}.
 */
export class CompaniesResource {
    constructor(private readonly client: MetaLeadsClient) {}

    /**
     * Full company record: Facebook connection, token expiry, pages, lead count.
     */
    async get(): Promise<CompanyDetails> {
        return this.client.request<CompanyDetails>(
            "GET",
            `/api/companies/${this.client.companyId}`
        );
    }
}
