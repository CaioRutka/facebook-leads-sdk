import type { MetaLeadsClient } from "../client";

/**
 * OAuth URL helper — users complete login on Meta; meta-leads-core stores tokens server-side.
 */
export class AuthResource {
    constructor(private readonly client: MetaLeadsClient) {}

    /**
     * URL to redirect the browser to start Facebook Login / OAuth for this company.
     */
    getOAuthUrl(): string {
        return `${this.client.baseUrl}/auth/meta?companyId=${encodeURIComponent(this.client.companyId)}`;
    }
}
