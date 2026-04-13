import { describe, it, expect, beforeEach } from "vitest";
import { InMemoryTokenStore } from "../src/stores/InMemoryTokenStore";

describe("InMemoryTokenStore", () => {
    let store: InMemoryTokenStore;

    beforeEach(() => {
        store = new InMemoryTokenStore();
    });

    it("returns null for unknown company", async () => {
        expect(await store.get("unknown")).toBeNull();
    });

    it("save and get round-trip with Date for tokenExpiresAt", async () => {
        const expires = new Date("2030-06-01T12:00:00.000Z");
        await store.save("c1", { tokenExpiresAt: expires });
        const row = await store.get("c1");
        expect(row).not.toBeNull();
        expect(row!.tokenExpiresAt.getTime()).toBe(expires.getTime());
    });

    it("delete removes the row", async () => {
        await store.save("c1", { tokenExpiresAt: new Date() });
        await store.delete("c1");
        expect(await store.get("c1")).toBeNull();
    });

    it("clear removes all rows", async () => {
        await store.save("a", { tokenExpiresAt: new Date() });
        await store.save("b", { tokenExpiresAt: new Date() });
        store.clear();
        expect(await store.get("a")).toBeNull();
        expect(await store.get("b")).toBeNull();
    });
});
