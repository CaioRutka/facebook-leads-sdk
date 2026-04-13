import { describe, it, expect } from "vitest";
import {
    FacebookSDK,
    MetaLeadsClient,
    MetaLeadsApiError,
    MetaLeadsNetworkError,
    InMemoryTokenStore,
    createLeadWebhookHandler,
    extractField,
    extractAllFields,
} from "../src/index";

describe("package public API", () => {
    it("exports facade, client, errors, webhook helpers, and token store", () => {
        expect(FacebookSDK).toBeDefined();
        expect(MetaLeadsClient).toBeDefined();
        expect(MetaLeadsApiError).toBeDefined();
        expect(MetaLeadsNetworkError).toBeDefined();
        expect(InMemoryTokenStore).toBeDefined();
        expect(createLeadWebhookHandler).toBeTypeOf("function");
        expect(extractField).toBeTypeOf("function");
        expect(extractAllFields).toBeTypeOf("function");
    });
});
