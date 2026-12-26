/** Protocol behaviour for both MCP eras, resources, completions and prompts. */
import { successResult } from "./tools/define.js";
import type { Client } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { PROMPTS } from "./prompts/index.js";
import {
  connect,
  fakeVendor,
  type Reply,
  type SeenRequest,
} from "./testing/harness.js";
import { selectTools, loadToolsetConfig } from "./tools/toolsets.js";

const ID = "11111111-1111-4111-8111-111111111111";
let reply: (request: SeenRequest) => Reply = () => ({ body: {} });
const vendor = fakeVendor((request) => reply(request));
let client: Client;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ client, close } = await connect({
    clientOptions: { fetch: vendor.fetch },
  }));
});
afterAll(() => close());

describe("stdio transport", () => {
  it("serves 2026-07-28 with discover and a stable, cacheable tool list", async () => {
    expect(client.getNegotiatedProtocolVersion()).toBe("2026-07-28");
    const discovered = await client.discover();
    expect(discovered.supportedVersions).toContain("2026-07-28");
    expect(discovered.instructions).toContain("Sevalla");

    const first = await client.listTools();
    expect(first.tools.map((t) => t.name)).toEqual(
      selectTools(loadToolsetConfig({})).map((t) => t.name)
    );
    expect(first).toMatchObject({ ttlMs: 3_600_000, cacheScope: "public" });
  });

  it("serves 2025-era clients through initialize", async () => {
    const legacy = await connect({ era: "legacy" });
    expect(legacy.client.getNegotiatedProtocolVersion()).toMatch(/^2025-/);
    expect((await legacy.client.listTools()).tools.length).toBeGreaterThan(200);
    await legacy.close();
  });
});

describe("tool results", () => {
  it("returns failures as tool errors that say what to do", async () => {
    reply = () => ({ status: 403, body: { message: "Missing APP:READ" } });
    const result = await client.callTool({
      name: "sevalla.applications.get",
      arguments: { id: ID },
    });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toMatch(
      /FORBIDDEN.*Missing APP:READ.*api-keys\.me/
    );
  });

  it("warns that a failed change may have been applied", async () => {
    reply = () => ({ status: 500 });
    const result = await client.callTool({
      name: "sevalla.applications.delete",
      arguments: { id: ID },
    });
    expect(JSON.stringify(result.content)).toContain("may have been applied");
  });

  it("explains a missing API key without calling Sevalla", async () => {
    const keyless = await connect({
      env: { SEVALLA_API_KEY: "" },
      clientOptions: { fetch: vendor.fetch },
    });
    vendor.seen.length = 0;
    const result = await keyless.client.callTool({
      name: "sevalla.validate",
      arguments: {},
    });
    expect(JSON.stringify(result.content)).toContain(
      "SEVALLA_API_KEY is not set"
    );
    expect(vendor.seen).toHaveLength(0);
    await keyless.close();
  });

  it("refuses dot segments in free-text path parameters", async () => {
    vendor.seen.length = 0;
    const result = await client.callTool({
      name: "sevalla.databases.backups.delete",
      arguments: { id: ID, backup_id: ".." },
    });
    expect(result.isError).toBe(true);
    expect(vendor.seen).toHaveLength(0);
  });

  it("encodes free-text path parameters", async () => {
    reply = () => ({ body: { message: "ok" } });
    vendor.seen.length = 0;
    await client.callTool({
      name: "sevalla.databases.backups.delete",
      arguments: { id: ID, backup_id: "a/b?c" },
    });
    expect(vendor.seen[0]?.path).toBe(`/databases/${ID}/backups/a%2Fb%3Fc`);
  });
});

describe("resources", () => {
  it("lists collections and item templates", async () => {
    const { resources } = await client.listResources();
    const { resourceTemplates } = await client.listResourceTemplates();
    expect(resources.map((r) => r.uri)).toContain("sevalla://applications");
    expect(resourceTemplates.map((r) => r.uriTemplate)).toContain(
      "sevalla://databases/{id}"
    );
  });

  it("reads lists and single objects as private JSON", async () => {
    reply = ({ path }) => ({ body: { path } });
    const list = await client.readResource({ uri: "sevalla://users" });
    const one = await client.readResource({ uri: `sevalla://projects/${ID}` });
    expect(list.contents[0]).toMatchObject({ text: '{"path":"/users"}' });
    expect(one.contents[0]).toMatchObject({
      text: `{"path":"/projects/${ID}"}`,
    });
    expect(one).toMatchObject({ cacheScope: "private" });
  });

  it("reports unknown resources as not found", async () => {
    reply = () => ({ status: 404 });
    for (const uri of [
      `sevalla://databases/${ID}`,
      "sevalla://databases/not-an-id",
    ]) {
      await expect(client.readResource({ uri })).rejects.toMatchObject({
        code: -32_602,
      });
    }
    reply = () => ({ status: 401 });
    await expect(
      client.readResource({ uri: "sevalla://databases" })
    ).rejects.toThrow();
  });

  it("completes IDs by name, and gives nothing when the list fails", async () => {
    const complete = async (value: string): Promise<string[]> =>
      (
        await client.complete({
          ref: { type: "ref/resource", uri: "sevalla://applications/{id}" },
          argument: { name: "id", value },
        })
      ).completion.values;
    reply = () => ({
      body: {
        data: [
          { id: ID, display_name: "Storefront" },
          { id: "other", name: "api" },
        ],
      },
    });
    expect(await complete("store")).toEqual([ID]);
    reply = () => ({ status: 401 });
    expect(await complete("store")).toEqual([]);
  });
});

describe("prompts", () => {
  it("only names tools that exist", () => {
    const names = new Set(
      selectTools(loadToolsetConfig({})).map((t) => t.name)
    );
    for (const prompt of PROMPTS) {
      const mentioned =
        prompt.text({}).match(/(?<![\w./])sevalla\.[a-z-]+(\.[a-z-]+)*/g) ?? [];
      for (const tool of [...mentioned, ...prompt.tools])
        expect(names, prompt.name).toContain(tool);
      expect(prompt.tools).toEqual(expect.arrayContaining(mentioned));
    }
  });

  it("fills in the arguments and completes application IDs", async () => {
    const { prompts } = await client.listPrompts();
    expect(prompts).toHaveLength(PROMPTS.length);
    for (const prompt of prompts) {
      const args = Object.fromEntries(
        (prompt.arguments ?? []).map((a) => [a.name, "value-x"])
      );
      const { messages } = await client.getPrompt({
        name: prompt.name,
        arguments: args,
      });
      if (prompt.arguments?.length)
        expect(JSON.stringify(messages)).toContain("value-x");
    }
    reply = () => ({ body: { data: [{ id: ID }] } });
    const { completion } = await client.complete({
      ref: { type: "ref/prompt", name: "deploy-application" },
      argument: { name: "app_id", value: "" },
    });
    expect(completion.values).toEqual([ID]);
  });
});

describe("unexpected vendor shapes", () => {
  it("never reports an accepted request as failed", async () => {
    reply = () => ({ body: { id: 42, display_name: "App" } });
    const patched = await client.callTool({
      name: "sevalla.applications.get",
      arguments: { id: ID },
    });
    expect(patched.isError).toBeFalsy();
    expect(patched.structuredContent).toEqual({
      id: null,
      display_name: "App",
    });
    expect(JSON.stringify(patched.content)).toContain('\\"id\\":42');

    // An array element may not be null, so the array is.
    reply = () => ({ body: { egress_ips: ["203.0.113.1", 7] } });
    const list = await client.callTool({
      name: "sevalla.networking.egress-ips",
      arguments: { id: ID },
    });
    expect(list.structuredContent).toEqual({ egress_ips: null });

    // Nothing can be nulled: say it worked and must not be repeated.
    const strict = z.object({ id: z.string() });
    const unfit = successResult({ id: 42 }, strict);
    expect(unfit.isError).toBe(true);
    expect(JSON.stringify(unfit.content)).toMatch(/succeeded.*not repeat.*42/);
  });
});

describe("writes with an unreadable reply", () => {
  it("are reported as done, not to be repeated", async () => {
    reply = () => ({ text: "<html>ok</html>" });
    const result = await client.callTool({
      name: "sevalla.applications.delete",
      arguments: { id: ID },
    });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toMatchObject({ success: true });
    expect(JSON.stringify(result.content)).toContain("do not repeat");
  });
});
