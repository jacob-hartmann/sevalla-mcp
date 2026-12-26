/**
 * Sevalla v3 REST client.
 *
 * Retries 429 responses for every method (the request was not processed), and
 * 502/503/504 and network failures only for methods that are safe to repeat.
 */
import {
  MAX_ATTEMPTS,
  MAX_RETRY_DELAY_MS,
  REQUEST_TIMEOUT_MS,
} from "../constants.js";
import type { SevallaConfig } from "./auth.js";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type SevallaErrorCode =
  | "NO_API_KEY"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "VALIDATION_ERROR"
  | "SERVER_ERROR"
  | "REDIRECT"
  | "INVALID_RESPONSE"
  | "NETWORK_ERROR"
  | "TIMEOUT";

export class SevallaClientError extends Error {
  constructor(
    readonly code: SevallaErrorCode,
    message: string,
    readonly status?: number
  ) {
    super(message);
    this.name = "SevallaClientError";
  }
}

export interface SevallaRequest {
  method: HttpMethod;
  /** Path below the base URL, with path parameters already encoded. */
  path: string;
  query?: Record<string, unknown> | undefined;
  body?: unknown;
  signal?: AbortSignal | undefined;
}

export interface SevallaClientOptions extends SevallaConfig {
  fetch?: typeof fetch;
  timeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const IDEMPOTENT: ReadonlySet<HttpMethod> = new Set(["GET", "PUT", "DELETE"]);
const RETRYABLE_GATEWAY = new Set([502, 503, 504]);

export class SevallaClient {
  private readonly options: SevallaClientOptions;

  constructor(options: SevallaClientOptions) {
    this.options = options;
  }

  /** Resolves with the parsed JSON body, or `undefined` when the response has none. */
  async request(request: SevallaRequest): Promise<unknown> {
    const sleep =
      this.options.sleep ??
      ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    const idempotent = IDEMPOTENT.has(request.method);

    for (let attempt = 1; ; attempt++) {
      const backoff = 500 * 2 ** (attempt - 1);
      let response: Response;
      let text: string;
      try {
        response = await this.send(request);
        text = await response.text();
      } catch (error) {
        const failure = toNetworkError(error);
        const retry =
          idempotent &&
          failure.code === "NETWORK_ERROR" &&
          !request.signal?.aborted;
        if (!retry || attempt >= MAX_ATTEMPTS) throw failure;
        await sleep(backoff);
        continue;
      }

      const { status } = response;
      if (status === 429 || (idempotent && RETRYABLE_GATEWAY.has(status))) {
        const delay =
          retryAfterMs(response.headers.get("retry-after")) ?? backoff;
        if (attempt < MAX_ATTEMPTS && delay <= MAX_RETRY_DELAY_MS) {
          await sleep(delay);
          continue;
        }
      }
      return parseResponse(response, text);
    }
  }

  private send({
    method,
    path,
    query,
    body,
    signal,
  }: SevallaRequest): Promise<Response> {
    const url = new URL(this.options.baseUrl.replace(/\/+$/, "") + path);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value === undefined) continue;
      url.searchParams.set(
        key,
        typeof value === "string" ? value : JSON.stringify(value)
      );
    }
    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: `Bearer ${this.options.apiKey}`,
    };
    if (body !== undefined) headers["Content-Type"] = "application/json";

    const timeout = AbortSignal.timeout(
      this.options.timeoutMs ?? REQUEST_TIMEOUT_MS
    );
    return (this.options.fetch ?? fetch)(url, {
      method,
      headers,
      // A redirect could carry the API key to another host.
      redirect: "manual",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }
}

function toNetworkError(error: unknown): SevallaClientError {
  const name = error instanceof Error ? error.name : "";
  if (name === "TimeoutError" || name === "AbortError") {
    return new SevallaClientError(
      "TIMEOUT",
      "The request to Sevalla timed out or was cancelled."
    );
  }
  return new SevallaClientError(
    "NETWORK_ERROR",
    `Could not reach Sevalla: ${error instanceof Error ? error.message : String(error)}`
  );
}

function retryAfterMs(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(header);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

function parseResponse(response: Response, text: string): unknown {
  const { status } = response;
  if (status >= 300 && status < 400) {
    throw new SevallaClientError(
      "REDIRECT",
      `Sevalla answered with a redirect (${status}).`,
      status
    );
  }

  let data: unknown;
  let isJson = true;
  if (text.trim() !== "") {
    try {
      data = JSON.parse(text);
    } catch {
      isJson = false;
    }
  }

  if (status >= 200 && status < 300) {
    if (!isJson) {
      throw new SevallaClientError(
        "INVALID_RESPONSE",
        `Sevalla answered ${status} with a body that is not JSON.`,
        status
      );
    }
    return data;
  }

  throw new SevallaClientError(
    errorCode(status),
    errorMessage(data, status),
    status
  );
}

function errorCode(status: number): SevallaErrorCode {
  if (status === 401) return "UNAUTHORIZED";
  if (status === 403) return "FORBIDDEN";
  if (status === 404) return "NOT_FOUND";
  if (status === 409) return "CONFLICT";
  if (status === 429) return "RATE_LIMITED";
  return status >= 500 ? "SERVER_ERROR" : "VALIDATION_ERROR";
}

/** The vendor's `message`, plus its support code when it sends one. */
function errorMessage(body: unknown, status: number): string {
  const record = (body ?? {}) as {
    message?: unknown;
    error?: unknown;
    data?: { code?: unknown };
  };
  const message = [record.message, record.error].find(
    (v) => typeof v === "string"
  );
  const support = record.data?.code;
  return (
    (message ?? `Request failed with status ${status}.`) +
    (typeof support === "string" ? ` (support code ${support})` : "")
  );
}
