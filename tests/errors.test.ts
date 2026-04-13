import { describe, it, expect } from "vitest";
import { MetaLeadsApiError, MetaLeadsNetworkError } from "../src/errors";

describe("MetaLeadsApiError", () => {
    it("uses body.error as message when present", () => {
        const err = new MetaLeadsApiError(400, { error: "bad request" });
        expect(err.message).toBe("bad request");
        expect(err.status).toBe(400);
        expect(err.body).toEqual({ error: "bad request" });
        expect(err.name).toBe("MetaLeadsApiError");
    });

    it("uses body.message when error is absent", () => {
        const err = new MetaLeadsApiError(422, { message: "validation failed" });
        expect(err.message).toBe("validation failed");
    });

    it("falls back to status text when body has no message fields", () => {
        const err = new MetaLeadsApiError(500, {});
        expect(err.message).toBe("API request failed with status 500");
    });
});

describe("MetaLeadsNetworkError", () => {
    it("sets name and optional cause", () => {
        const cause = new Error("econnreset");
        const err = new MetaLeadsNetworkError("network down", cause);
        expect(err.name).toBe("MetaLeadsNetworkError");
        expect(err.message).toBe("network down");
        expect(err.cause).toBe(cause);
    });
});
