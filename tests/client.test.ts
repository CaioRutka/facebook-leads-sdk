import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { MetaLeadsClient } from "../src/client";
import { MetaLeadsApiError, MetaLeadsNetworkError } from "../src/errors";
import type { CompanyDetails, PaginatedLeads } from "../src/types";
import { jsonErr, jsonOk, sequentialFetch } from "./helpers/mock-fetch";

describe("MetaLeadsClient", () => {
    let originalFetch: typeof fetch;

    beforeEach(() => {
        originalFetch = globalThis.fetch;
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
        vi.restoreAllMocks();
    });

    it("trims trailing slashes from baseUrl", () => {
        const client = new MetaLeadsClient({
            baseUrl: "https://api.example.com///",
            apiKey: "k",
            companyId: "c1",
        });
        expect(client.baseUrl).toBe("https://api.example.com");
        expect(client.companyId).toBe("c1");
    });

    it("auth.getOAuthUrl builds /auth/meta with companyId", () => {
        const client = new MetaLeadsClient({
            baseUrl: "https://api.example.com",
            apiKey: "k",
            companyId: "tenant-uuid",
        });
        expect(client.auth.getOAuthUrl()).toBe(
            "https://api.example.com/auth/meta?companyId=tenant-uuid"
        );
    });

    describe("createCompany", () => {
        it("returns parsed JSON on 200", async () => {
            const body = {
                id: "id1",
                name: "Acme",
                apiKey: "mk_secret",
                webhookUrl: null as string | null,
                createdAt: "2025-01-01T00:00:00.000Z",
                updatedAt: "2025-01-01T00:00:00.000Z",
                message: "Save your key",
            };
            globalThis.fetch = vi.fn().mockResolvedValue(jsonOk(body));
            const r = await MetaLeadsClient.createCompany({
                baseUrl: "https://api.example.com",
                name: "Acme",
            });
            expect(r.apiKey).toBe("mk_secret");
            expect(r.id).toBe("id1");
            expect(globalThis.fetch).toHaveBeenCalledWith(
                "https://api.example.com/api/companies",
                expect.objectContaining({
                    method: "POST",
                    headers: expect.objectContaining({ "Content-Type": "application/json" }),
                })
            );
        });

        it("throws MetaLeadsApiError on 4xx without retry", async () => {
            globalThis.fetch = vi.fn().mockResolvedValue(jsonErr({ error: "duplicate" }, 409));
            await expect(
                MetaLeadsClient.createCompany({
                    baseUrl: "https://api.example.com",
                    name: "X",
                    retries: 3,
                })
            ).rejects.toThrow(MetaLeadsApiError);
            expect(globalThis.fetch).toHaveBeenCalledTimes(1);
        });

        it("throws MetaLeadsNetworkError when fetch rejects", async () => {
            globalThis.fetch = vi.fn().mockRejectedValue(new Error("dns failure"));
            await expect(
                MetaLeadsClient.createCompany({
                    baseUrl: "https://api.example.com",
                    name: "X",
                    retries: 1,
                })
            ).rejects.toThrow(MetaLeadsNetworkError);
        });
    });

    describe("request / resources", () => {
        const companyDetails = (): CompanyDetails => ({
            id: "c1",
            name: "Co",
            webhookUrl: "https://crm.example/hook",
            createdAt: "2025-01-01T00:00:00.000Z",
            facebookConnected: true,
            tokenExpiresAt: null,
            pages: [],
            totalLeads: 0,
        });

        it("companies.get sends x-api-key and returns JSON", async () => {
            globalThis.fetch = vi.fn().mockResolvedValue(jsonOk(companyDetails()));
            const client = new MetaLeadsClient({
                baseUrl: "https://api.example.com",
                apiKey: "mk_abc",
                companyId: "c1",
                retries: 1,
            });
            const profile = await client.companies.get();
            expect(profile.webhookUrl).toBe("https://crm.example/hook");
            expect(globalThis.fetch).toHaveBeenCalledWith(
                "https://api.example.com/api/companies/c1",
                expect.objectContaining({
                    headers: expect.objectContaining({
                        "x-api-key": "mk_abc",
                        "Content-Type": "application/json",
                    }),
                })
            );
        });

        it("calls onAuthError on 401 before throwing", async () => {
            const onAuthError = vi.fn();
            globalThis.fetch = vi.fn().mockResolvedValue(jsonErr({ error: "bad key" }, 401));
            const client = new MetaLeadsClient({
                baseUrl: "https://api.example.com",
                apiKey: "wrong",
                companyId: "c1",
                retries: 1,
                onAuthError,
            });
            await expect(client.companies.get()).rejects.toThrow(MetaLeadsApiError);
            expect(onAuthError).toHaveBeenCalledWith(
                expect.objectContaining({
                    status: 401,
                    message: expect.any(String),
                    body: expect.any(Object),
                })
            );
        });

        it("retries once on 503 then succeeds", async () => {
            vi.useFakeTimers();
            try {
                const ok = companyDetails();
                globalThis.fetch = vi
                    .fn()
                    .mockResolvedValueOnce(jsonErr({ error: "temp" }, 503))
                    .mockResolvedValueOnce(jsonOk(ok));
                const client = new MetaLeadsClient({
                    baseUrl: "https://api.example.com",
                    apiKey: "k",
                    companyId: "c1",
                    retries: 2,
                });
                const p = client.companies.get();
                await vi.advanceTimersByTimeAsync(5000);
                const profile = await p;
                expect(profile.id).toBe("c1");
                expect(globalThis.fetch).toHaveBeenCalledTimes(2);
            } finally {
                vi.useRealTimers();
            }
        });

        it("leads.list passes page and limit as query params", async () => {
            const page: PaginatedLeads = {
                companyId: "c1",
                page: 2,
                limit: 10,
                total: 0,
                totalPages: 0,
                leads: [],
            };
            globalThis.fetch = vi.fn().mockResolvedValue(jsonOk(page));
            const client = new MetaLeadsClient({
                baseUrl: "https://api.example.com",
                apiKey: "k",
                companyId: "c1",
                retries: 1,
            });
            await client.leads.list({ page: 2, limit: 10 });
            const url = String(globalThis.fetch.mock.calls[0][0]);
            expect(url).toContain("page=2");
            expect(url).toContain("limit=10");
        });

        it("webhook.setUrl uses PATCH with body", async () => {
            globalThis.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
            const client = new MetaLeadsClient({
                baseUrl: "https://api.example.com",
                apiKey: "k",
                companyId: "c1",
                retries: 1,
            });
            await client.webhook.setUrl("https://hook.example/new");
            expect(globalThis.fetch).toHaveBeenCalledWith(
                "https://api.example.com/api/companies/c1/webhook",
                expect.objectContaining({
                    method: "PATCH",
                    body: JSON.stringify({ webhookUrl: "https://hook.example/new" }),
                })
            );
        });

        it("webhook.getUrl reads webhookUrl from company", async () => {
            globalThis.fetch = vi.fn().mockResolvedValue(jsonOk(companyDetails()));
            const client = new MetaLeadsClient({
                baseUrl: "https://api.example.com",
                apiKey: "k",
                companyId: "c1",
                retries: 1,
            });
            const url = await client.webhook.getUrl();
            expect(url).toBe("https://crm.example/hook");
        });
    });

    describe("health", () => {
        it("GET /health without x-api-key", async () => {
            const payload = {
                status: "ok",
                service: "meta-leads-core",
                timestamp: new Date().toISOString(),
            };
            globalThis.fetch = vi.fn().mockResolvedValue(jsonOk(payload));
            const client = new MetaLeadsClient({
                baseUrl: "https://api.example.com",
                apiKey: "k",
                companyId: "c1",
            });
            const h = await client.health();
            expect(h.status).toBe("ok");
            expect(globalThis.fetch).toHaveBeenCalledWith(
                "https://api.example.com/health",
                expect.anything()
            );
            const init = globalThis.fetch.mock.calls[0][1] as RequestInit & {
                headers?: Record<string, string>;
            };
            expect(init.headers?.["x-api-key"]).toBeUndefined();
        });
    });

    describe("onTokenExpiring", () => {
        it("fires when token expires within threshold days", async () => {
            const inOneDay = new Date(Date.now() + 86_400_000).toISOString();
            const company: CompanyDetails = {
                id: "c1",
                name: "Co",
                webhookUrl: null,
                createdAt: "2025-01-01T00:00:00.000Z",
                facebookConnected: true,
                tokenExpiresAt: inOneDay,
                pages: [],
                totalLeads: 0,
            };
            const leadsPage: PaginatedLeads = {
                companyId: "c1",
                page: 1,
                limit: 20,
                total: 0,
                totalPages: 0,
                leads: [],
            };
            globalThis.fetch = vi
                .fn()
                .mockResolvedValueOnce(jsonOk(company))
                .mockResolvedValueOnce(jsonOk(leadsPage));

            const onTokenExpiring = vi.fn();
            const client = new MetaLeadsClient({
                baseUrl: "https://api.example.com",
                apiKey: "k",
                companyId: "c1",
                retries: 1,
                onTokenExpiring,
                tokenExpiringThresholdDays: 7,
            });

            await client.leads.list();
            expect(onTokenExpiring).toHaveBeenCalledTimes(1);
            const daysLeft = onTokenExpiring.mock.calls[0][0] as number;
            expect(daysLeft).toBeGreaterThan(0);
            expect(daysLeft).toBeLessThan(2);
        });
    });

    describe("timeout", () => {
        it("throws MetaLeadsNetworkError on abort", async () => {
            globalThis.fetch = vi.fn().mockImplementation(
                () =>
                    new Promise<Response>((_, reject) => {
                        const err = new DOMException("Aborted", "AbortError");
                        reject(err);
                    })
            );
            const client = new MetaLeadsClient({
                baseUrl: "https://api.example.com",
                apiKey: "k",
                companyId: "c1",
                retries: 1,
                timeout: 50,
            });
            await expect(client.companies.get()).rejects.toThrow(MetaLeadsNetworkError);
        });
    });
});

describe("MetaLeadsClient.createCompany sequentialFetch", () => {
    let originalFetch: typeof fetch;

    beforeEach(() => {
        originalFetch = globalThis.fetch;
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    it("succeeds after one 500 and one 200 when retries allow", async () => {
        vi.useFakeTimers();
        try {
            const okBody = {
                id: "i",
                name: "n",
                apiKey: "mk",
                webhookUrl: null,
                createdAt: "a",
                updatedAt: "a",
                message: "m",
            };
            globalThis.fetch = vi.fn(
                sequentialFetch([
                    () => jsonErr({ error: "retry" }, 500),
                    () => jsonOk(okBody),
                ])
            );
            const p = MetaLeadsClient.createCompany({
                baseUrl: "https://api.example.com",
                name: "N",
                retries: 2,
            });
            await vi.advanceTimersByTimeAsync(5000);
            const r = await p;
            expect(r.apiKey).toBe("mk");
            expect(globalThis.fetch).toHaveBeenCalledTimes(2);
        } finally {
            vi.useRealTimers();
        }
    });
});
