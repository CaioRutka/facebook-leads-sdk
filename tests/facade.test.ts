import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { FacebookSDK } from "../src/facade";
import type { CompanyDetails, PaginatedLeads, PageList } from "../src/types";
import { jsonErr, jsonOk } from "./helpers/mock-fetch";

describe("FacebookSDK", () => {
    let originalFetch: typeof fetch;

    beforeEach(() => {
        originalFetch = globalThis.fetch;
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
        vi.restoreAllMocks();
    });

    const baseConfig = () => ({
        baseUrl: "https://api.example.com",
        apiKey: "mk_key",
        companyId: "c1",
        retries: 1,
    });

    it("getLeads returns success with data when API succeeds", async () => {
        const data: PaginatedLeads = {
            companyId: "c1",
            page: 1,
            limit: 20,
            total: 1,
            totalPages: 1,
            leads: [],
        };
        globalThis.fetch = vi.fn().mockResolvedValue(jsonOk(data));
        const fb = new FacebookSDK(baseConfig());
        const r = await fb.getLeads({ page: 1, limit: 20 });
        expect(r.success).toBe(true);
        if (r.success) expect(r.data.total).toBe(1);
    });

    it("getLeads returns failure without throwing on API error", async () => {
        globalThis.fetch = vi.fn().mockResolvedValue(jsonErr({ error: "bad" }, 400));
        const fb = new FacebookSDK(baseConfig());
        const r = await fb.getLeads();
        expect(r.success).toBe(false);
        if (!r.success) {
            expect(r.error).toBeTruthy();
            expect(r.details).toBeDefined();
        }
    });

    it("getCompany, getPages, getForms, getFormDetails map to client", async () => {
        const company: CompanyDetails = {
            id: "c1",
            name: "Co",
            webhookUrl: null,
            createdAt: "a",
            facebookConnected: false,
            tokenExpiresAt: null,
            pages: [],
            totalLeads: 0,
        };
        const pages: PageList = { companyId: "c1", pages: [] };
        const formsList = { companyId: "c1", forms: [] as unknown[] };
        const formDetail = {
            companyId: "c1",
            form: {
                id: "f1",
                name: "Form",
                status: "ACTIVE",
                locale: "pt_BR",
                questions: [],
            },
        };

        globalThis.fetch = vi
            .fn()
            .mockResolvedValueOnce(jsonOk(company))
            .mockResolvedValueOnce(jsonOk(pages))
            .mockResolvedValueOnce(jsonOk(formsList))
            .mockResolvedValueOnce(jsonOk(formDetail));

        const fb = new FacebookSDK(baseConfig());
        const c = await fb.getCompany();
        const p = await fb.getPages();
        const f = await fb.getForms();
        const d = await fb.getFormDetails("f1");

        expect(c.success && c.data.id).toBe("c1");
        expect(p.success && p.data.companyId).toBe("c1");
        expect(f.success && f.data).toEqual([]);
        expect(d.success && d.data.name).toBe("Form");
    });

    it("setWebhookUrl and getWebhookUrl return SdkResult", async () => {
        const company: CompanyDetails = {
            id: "c1",
            name: "Co",
            webhookUrl: "https://hook.example/x",
            createdAt: "a",
            facebookConnected: true,
            tokenExpiresAt: null,
            pages: [],
            totalLeads: 0,
        };
        globalThis.fetch = vi
            .fn()
            .mockResolvedValueOnce(new Response(null, { status: 204 }))
            .mockResolvedValueOnce(jsonOk(company));

        const fb = new FacebookSDK(baseConfig());
        const set = await fb.setWebhookUrl("https://hook.example/x");
        expect(set.success).toBe(true);
        const get = await fb.getWebhookUrl();
        expect(get.success && get.data).toBe("https://hook.example/x");
    });

    it("getOAuthUrl delegates to auth resource", () => {
        const fb = new FacebookSDK(baseConfig());
        expect(fb.getOAuthUrl()).toContain("/auth/meta");
        expect(fb.getOAuthUrl()).toContain("companyId=c1");
    });

    it("checkHealth returns service payload", async () => {
        const h = { status: "ok", service: "core", timestamp: "t" };
        globalThis.fetch = vi.fn().mockResolvedValue(jsonOk(h));
        const fb = new FacebookSDK(baseConfig());
        const r = await fb.checkHealth();
        expect(r.success && r.data.status).toBe("ok");
    });

    describe("createCompany", () => {
        it("returns success envelope on 200", async () => {
            const body = {
                id: "i",
                name: "N",
                apiKey: "mk",
                webhookUrl: null,
                createdAt: "a",
                updatedAt: "a",
                message: "m",
            };
            globalThis.fetch = vi.fn().mockResolvedValue(jsonOk(body));
            const r = await FacebookSDK.createCompany({
                baseUrl: "https://api.example.com",
                name: "N",
            });
            expect(r.success).toBe(true);
            if (r.success) expect(r.data.apiKey).toBe("mk");
        });

        it("returns failure envelope on API error", async () => {
            globalThis.fetch = vi.fn().mockResolvedValue(jsonErr({ error: "nope" }, 400));
            const r = await FacebookSDK.createCompany({
                baseUrl: "https://api.example.com",
                name: "N",
                retries: 1,
            });
            expect(r.success).toBe(false);
            if (!r.success) expect(r.error).toBeTruthy();
        });
    });
});
