import { request } from "node:http";
import type { AddressInfo } from "node:net";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createServerFactory } from "../create-server.js";
import { type RunningHttpServer, startHttpServer } from "./http-server.js";

const factory = createServerFactory({ env: { SEVALLA_TOOLSETS: "account" } });
let running: RunningHttpServer;
let url: string;

beforeAll(async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  running = await startHttpServer(factory, { host: "127.0.0.1", port: 0 });
  url = `http://127.0.0.1:${(running.server.address() as AddressInfo).port}/mcp`;
});
afterAll(async () => {
  await running.close();
  vi.restoreAllMocks();
});

const post = (
  body: string,
  headers: Record<string, string> = {}
): Promise<Response> =>
  fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...headers,
    },
    body,
  });

/** `fetch` will not send a custom Host header, so use node:http. */
const statusWithHost = (host: string): Promise<number | undefined> =>
  new Promise((resolve, reject) => {
    request(url, { method: "POST", headers: { host } }, (res) => {
      res.resume();
      resolve(res.statusCode);
    })
      .on("error", reject)
      .end();
  });

describe("Streamable HTTP", () => {
  it.each(["auto", "legacy"] as const)(
    "serves a %s-era client",
    async (mode) => {
      const client = new Client(
        { name: "test", version: "1.0.0" },
        { versionNegotiation: { mode } }
      );
      await client.connect(new StreamableHTTPClientTransport(new URL(url)));
      expect(client.getNegotiatedProtocolVersion()).toMatch(
        mode === "auto" ? /^2026/ : /^2025/
      );
      expect((await client.listTools()).tools.map((t) => t.name)).toContain(
        "sevalla.validate"
      );
      await client.close();
    }
  );

  it("has no sessions to resume or delete", async () => {
    expect((await fetch(url, { method: "DELETE" })).status).toBe(405);
  });

  it("sets security, no-store and rate limit headers", async () => {
    const response = await post("{}");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("content-security-policy")).toContain(
      "default-src 'self'"
    );
    expect(response.headers.get("ratelimit-limit")).toBe("100");
  });

  it("rejects foreign Host headers on a loopback bind", async () => {
    expect(await statusWithHost("attacker.example")).toBe(403);
  });

  it("rejects browser origins from elsewhere", async () => {
    for (const origin of ["https://attacker.example", "null"]) {
      expect((await post("{}", { Origin: origin })).status).toBe(403);
    }
    const other = await fetch(url.replace("/mcp", "/other"), {
      headers: { Origin: "http://localhost:5173" },
    });
    expect(other.status).toBe(403);
  });

  it("answers preflight requests from local pages", async () => {
    const response = await fetch(url, {
      method: "OPTIONS",
      headers: { Origin: "http://localhost:5173" },
    });
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe(
      "http://localhost:5173"
    );
    expect(response.headers.get("access-control-allow-headers")).toContain(
      "Mcp-Method"
    );
  });

  it("limits the body size and reports bad JSON", async () => {
    expect(
      (await post(JSON.stringify({ big: "x".repeat(1_100_000) }))).status
    ).toBe(413);
    const bad = await post("{not json");
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ error: { code: -32_700 } });
  });

  it("warns when bound beyond loopback", async () => {
    const open = await startHttpServer(factory, { host: "0.0.0.0", port: 0 });
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("without client authentication")
    );
    await open.close();
  });

  it("fails to start on a port already in use", async () => {
    const { port } = running.server.address() as AddressInfo;
    await expect(
      startHttpServer(factory, { host: "127.0.0.1", port })
    ).rejects.toThrow("EADDRINUSE");
  });
});
