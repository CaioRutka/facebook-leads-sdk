/** Returns a `fetch` implementation that yields each `Response` in order. */
export function sequentialFetch(responses: Array<() => Response>): () => Promise<Response> {
    let i = 0;
    return (): Promise<Response> =>
        Promise.resolve(
            responses[i++]?.() ??
                new Response(JSON.stringify({ error: "mock fetch: no more responses" }), {
                    status: 500,
                })
        );
}

export function jsonOk<T>(data: T, status = 200): Response {
    return new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json" },
    });
}

export function jsonErr(body: Record<string, unknown>, status: number): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });
}

export function noContent(): Response {
    return new Response(null, { status: 204 });
}
