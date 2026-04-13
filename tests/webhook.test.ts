import { describe, it, expect, vi } from "vitest";
import {
    createLeadWebhookHandler,
    extractField,
    extractAllFields,
} from "../src/webhook";
import type { LeadWebhookPayload } from "../src/types";

function sampleLead(): LeadWebhookPayload {
    return {
        leadgenId: "lg_1",
        pageId: "p1",
        pageName: "Test Page",
        companyId: "c1",
        receivedAt: "2025-01-01T00:00:00.000Z",
        leadData: {
            id: "ld1",
            created_time: "2025-01-01T00:00:00+0000",
            field_data: [
                { name: "full_name", values: ["João Silva"] },
                { name: "email", values: ["joao@example.com"] },
                { name: "phone_number", values: ["+5511999999999"] },
            ],
        },
    };
}

describe("createLeadWebhookHandler", () => {
    it("returns 400 when payload is invalid", async () => {
        const handler = createLeadWebhookHandler({
            onLead: async () => {},
        });
        const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
        await handler({ body: {} }, res);
        expect(res.status).toHaveBeenCalledWith(400);
    });

    it("returns 400 when leadgenId is missing", async () => {
        const handler = createLeadWebhookHandler({ onLead: async () => {} });
        const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
        const bad = { ...sampleLead(), leadgenId: "" };
        await handler({ body: bad }, res);
        expect(res.status).toHaveBeenCalledWith(400);
    });

    it("calls onLead and responds 200 on success", async () => {
        const onLead = vi.fn().mockResolvedValue(undefined);
        const handler = createLeadWebhookHandler({ onLead });
        const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
        await handler({ body: sampleLead() }, res);
        expect(onLead).toHaveBeenCalledTimes(1);
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ received: true });
    });

    it("responds 500 and calls onError when onLead throws", async () => {
        const err = new Error("db fail");
        const onLead = vi.fn().mockRejectedValue(err);
        const onError = vi.fn();
        const handler = createLeadWebhookHandler({ onLead, onError });
        const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
        const lead = sampleLead();
        await handler({ body: lead }, res);
        expect(onError).toHaveBeenCalledWith(err, lead);
        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.json).toHaveBeenCalledWith({
            error: "Failed to process lead",
            received: false,
        });
    });
});

describe("extractField", () => {
    it("returns first value for a field name", () => {
        const lead = sampleLead();
        expect(extractField(lead.leadData, "email")).toBe("joao@example.com");
        expect(extractField(lead.leadData, "missing")).toBeUndefined();
    });
});

describe("extractAllFields", () => {
    it("builds a flat record from field_data", () => {
        const lead = sampleLead();
        expect(extractAllFields(lead.leadData)).toEqual({
            full_name: "João Silva",
            email: "joao@example.com",
            phone_number: "+5511999999999",
        });
    });

    it("uses empty string when values[0] is missing", () => {
        const leadData = {
            id: "x",
            created_time: "t",
            field_data: [{ name: "a", values: [] }],
        };
        expect(extractAllFields(leadData).a).toBe("");
    });
});
