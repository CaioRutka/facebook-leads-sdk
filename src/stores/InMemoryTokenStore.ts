import type { TokenStore, TokenStoreData } from "../types";

/**
 * In-memory {@link TokenStore} for tests and local development.
 * Data is lost when the process exits.
 */
export class InMemoryTokenStore implements TokenStore {
    private readonly map = new Map<string, TokenStoreData>();

    async get(companyId: string): Promise<TokenStoreData | null> {
        const row = this.map.get(companyId);
        if (!row) return null;
        return {
            ...row,
            tokenExpiresAt: new Date(row.tokenExpiresAt),
        };
    }

    async save(companyId: string, data: TokenStoreData): Promise<void> {
        this.map.set(companyId, {
            ...data,
            tokenExpiresAt: new Date(data.tokenExpiresAt),
        });
    }

    async delete(companyId: string): Promise<void> {
        this.map.delete(companyId);
    }

    /** Test helper: clear all rows */
    clear(): void {
        this.map.clear();
    }
}
