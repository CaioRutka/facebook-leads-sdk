import type { ApiErrorBody } from "./types";

/**
 * Error thrown when the meta-leads-core API returns a non-2xx response.
 */
export class MetaLeadsApiError extends Error {
    /** HTTP status code */
    readonly status: number;
    /** Parsed error body from the API */
    readonly body: ApiErrorBody;

    constructor(status: number, body: ApiErrorBody) {
        const message =
            body.error || body.message || `API request failed with status ${status}`;
        super(message);
        this.name = "MetaLeadsApiError";
        this.status = status;
        this.body = body;
    }
}

/**
 * Error thrown when a network/timeout error occurs.
 */
export class MetaLeadsNetworkError extends Error {
    readonly cause?: Error;

    constructor(message: string, cause?: Error) {
        super(message);
        this.name = "MetaLeadsNetworkError";
        this.cause = cause;
    }
}
