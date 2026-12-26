import { describe, expect, it, vi } from "vitest";
import { fakeVendor, type Reply } from "../testing/harness.js";
import { loadSevallaConfig } from "./auth.js";
import {
  type HttpMethod,
  SevallaClient,
  type SevallaClientOptions,
} from "./client.js";

function setup(replies: Reply[], options: Partial<SevallaClientOptions> = {}) {
  const vendor = fakeVendor(() => replies.shift() ?? {});
  const sleep = vi.fn(() => Promise.resolve());
  const client = new SevallaClient({
    apiKey: "test-key",
    baseUrl: "https://vendor.test/v3/",
    fetch: vendor.fetch,
    sleep,
    ...options,
  });
  const call = (method: HttpMethod = "GET") =>
    client.request({ method, path: "/things" });
  return { vendor, sleep, client, call };
}

describe("SevallaClient", () => {
  it("sends the key, query and JSON body, and refuses redirects", async () => {
    const spy = vi.fn<typeof fetch>(() => Promise.resolve(new Response("{}")));
    const { client } = setup([], { fetch: spy });
    await client.request({
      method: "POST",
      path: "/things",
      query: { a: true, skipped: undefined },
      body: { name: "x" },
    });
    const [url, init] = spy.mock.calls[0] ?? [];
    expect((url as URL).href).toBe("https://vendor.test/v3/things?a=true");
    expect(init).toMatchObject({ redirect: "manual", body: '{"name":"x"}' });
    expect(init?.headers).toMatchObject({ Authorization: "Bearer test-key" });
  });

  it("treats 204 and empty 202 as success", async () => {
    const { call } = setup([{ status: 204 }, { status: 202 }]);
    await expect(call("DELETE")).resolves.toBeUndefined();
    await expect(call("DELETE")).resolves.toBeUndefined();
  });

  it.each([
    [400, "VALIDATION_ERROR"],
    [401, "UNAUTHORIZED"],
    [403, "FORBIDDEN"],
    [404, "NOT_FOUND"],
    [409, "CONFLICT"],
    [500, "SERVER_ERROR"],
  ])("maps %i to %s with the vendor message", async (status, code) => {
    const { call } = setup([
      { status, body: { message: "why", data: { code: "err-1" } } },
    ]);
    await expect(call()).rejects.toMatchObject({
      code,
      status,
      message: "why (support code err-1)",
    });
  });

  it("copes with error bodies that are not JSON", async () => {
    const { call } = setup([{ status: 418, text: "<html>" }]);
    await expect(call()).rejects.toMatchObject({
      message: "Request failed with status 418.",
    });
  });

  it("rejects redirects and non-JSON success bodies", async () => {
    const { call } = setup([
      { status: 302, headers: { location: "https://elsewhere.test" } },
      { text: "<html>" },
    ]);
    await expect(call()).rejects.toMatchObject({ code: "REDIRECT" });
    await expect(call()).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("retries a rate limited POST after Retry-After", async () => {
    const { call, sleep, vendor } = setup([
      { status: 429, headers: { "retry-after": "2" } },
      { body: { ok: true } },
    ]);
    await expect(call("POST")).resolves.toEqual({ ok: true });
    expect(sleep).toHaveBeenCalledWith(2000);
    expect(vendor.seen).toHaveLength(2);
  });

  it("accepts Retry-After as a date", async () => {
    const { call, sleep } = setup([
      { status: 503, headers: { "retry-after": new Date(0).toUTCString() } },
      {},
    ]);
    await call();
    expect(sleep).toHaveBeenCalledWith(0);
  });

  it("does not wait when Retry-After is too long", async () => {
    const { call, sleep } = setup([
      { status: 429, headers: { "retry-after": "3600" } },
    ]);
    await expect(call()).rejects.toMatchObject({ code: "RATE_LIMITED" });
    expect(sleep).not.toHaveBeenCalled();
  });

  it("gives up after three attempts", async () => {
    const { call, vendor } = setup([
      { status: 502 },
      { status: 503 },
      { status: 504 },
    ]);
    await expect(call("PUT")).rejects.toMatchObject({ status: 504 });
    expect(vendor.seen).toHaveLength(3);
  });

  it.each(["POST", "PATCH"] as const)(
    "never repeats a %s on a gateway error",
    async (method) => {
      const { call, vendor } = setup([{ status: 503 }]);
      await expect(call(method)).rejects.toMatchObject({
        code: "SERVER_ERROR",
      });
      expect(vendor.seen).toHaveLength(1);
    }
  );

  it("retries network failures only for repeatable requests", async () => {
    const down = vi.fn<typeof fetch>(() =>
      Promise.reject(new TypeError("fetch failed"))
    );
    const { call } = setup([], { fetch: down });
    await expect(call()).rejects.toMatchObject({ code: "NETWORK_ERROR" });
    expect(down).toHaveBeenCalledTimes(3);
    await expect(call("POST")).rejects.toMatchObject({ code: "NETWORK_ERROR" });
    expect(down).toHaveBeenCalledTimes(4);
  });

  it("times out without retrying", async () => {
    const hang = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(init.signal?.reason as Error);
          });
        })
    );
    const { call, client } = setup([], { fetch: hang, timeoutMs: 5 });
    await expect(call()).rejects.toMatchObject({ code: "TIMEOUT" });
    await expect(
      client.request({
        method: "GET",
        path: "/things",
        signal: new AbortController().signal,
      })
    ).rejects.toMatchObject({ code: "TIMEOUT" });
    expect(hang).toHaveBeenCalledTimes(2);
  });

  it("backs off with real timers by default", async () => {
    const vendor = fakeVendor(() => ({
      status: 429,
      headers: { "retry-after": "0" },
    }));
    const client = new SevallaClient({
      apiKey: "k",
      baseUrl: "https://v.test",
      fetch: vendor.fetch,
    });
    await expect(
      client.request({ method: "GET", path: "/x" })
    ).rejects.toThrow();
    expect(vendor.seen).toHaveLength(3);
  });
});

describe("loadSevallaConfig", () => {
  it("reads the key and an optional base URL", () => {
    expect(loadSevallaConfig({ SEVALLA_API_KEY: "k" })).toEqual({
      apiKey: "k",
      baseUrl: "https://api.sevalla.com/v3",
    });
    expect(
      loadSevallaConfig({
        SEVALLA_API_KEY: "k",
        SEVALLA_API_BASE_URL: "http://x",
      }).baseUrl
    ).toBe("http://x");
    expect(() => loadSevallaConfig({})).toThrow("SEVALLA_API_KEY is not set");
  });
});
