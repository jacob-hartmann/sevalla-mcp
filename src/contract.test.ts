/** Every Sevalla operation has a tool, and every tool sends what the vendor expects. */
import type { Client } from "@modelcontextprotocol/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type Operation,
  OPERATIONS,
  SPEC_OPERATION_COUNT,
} from "./api-coverage.js";
import { connect, fakeVendor, type Reply } from "./testing/harness.js";

type Covered = Extract<Operation, { tool: string }>;

const covered = OPERATIONS.filter(
  (operation): operation is Covered => "tool" in operation
);

let next: Reply = {};
const vendor = fakeVendor(() => next);
let client: Client;
let close: () => Promise<void>;
let tools: Awaited<ReturnType<Client["listTools"]>>["tools"];

beforeAll(async () => {
  ({ client, close } = await connect({
    clientOptions: { fetch: vendor.fetch },
  }));
  ({ tools } = await client.listTools());
});
afterAll(() => close());

describe("coverage manifest", () => {
  it("accounts for every vendor operation once", () => {
    const routes = new Set(OPERATIONS.map((o) => `${o.method} ${o.path}`));
    expect(routes.size).toBe(SPEC_OPERATION_COUNT);
    expect(OPERATIONS).toHaveLength(SPEC_OPERATION_COUNT);
  });

  it("matches the registered tools exactly", () => {
    expect(tools.map((t) => t.name).sort()).toEqual(
      covered.map((o) => o.tool).sort()
    );
  });

  it("describes every tool and input, with all four annotations", () => {
    for (const tool of tools) {
      expect(tool.name).toMatch(/^[a-zA-Z0-9_.-]{1,64}$/);
      expect(tool.title, tool.name).toBeTruthy();
      expect(tool.description, tool.name).toBeTruthy();
      expect(tool.outputSchema, tool.name).toBeDefined();
      for (const hint of [
        "readOnlyHint",
        "destructiveHint",
        "idempotentHint",
        "openWorldHint",
      ] as const) {
        expect(tool.annotations?.[hint], `${tool.name} ${hint}`).toBeTypeOf(
          "boolean"
        );
      }
      for (const [name, schema] of Object.entries(
        tool.inputSchema.properties ?? {}
      )) {
        expect(schema, `${tool.name} ${name}`).toHaveProperty("description");
      }
    }
  });

  it("marks only GET operations read-only, and every DELETE destructive", () => {
    for (const operation of covered) {
      const tool = tools.find((t) => t.name === operation.tool);
      expect(tool?.annotations?.readOnlyHint, operation.tool).toBe(
        operation.method === "GET"
      );
      if (operation.method === "DELETE") {
        expect(tool?.annotations?.destructiveHint, operation.tool).toBe(true);
      }
    }
  });
});

describe.each(covered)("$tool", (operation) => {
  it("requires what the vendor requires and calls its endpoint", async () => {
    const tool = tools.find((t) => t.name === operation.tool);
    expect(
      [...((tool?.inputSchema.required as string[] | undefined) ?? [])].sort()
    ).toEqual([...operation.required].sort());

    next = { status: operation.status, body: operation.response };
    vendor.seen.length = 0;
    const result = await client.callTool({
      name: operation.tool,
      arguments: {
        ...operation.pathArgs,
        ...operation.query,
        ...operation.body,
      },
    });

    expect(result.content, operation.tool).toBeDefined();
    expect(result.isError, JSON.stringify(result.content)).toBeFalsy();
    const [request] = vendor.seen;
    expect(vendor.seen).toHaveLength(1);
    expect(request?.method).toBe(operation.method);
    expect(request?.path).toBe(
      operation.path.replace(/\{(\w+)\}/g, (_, name: string) =>
        String(operation.pathArgs[name])
      )
    );
    expect(request?.query).toEqual(
      Object.fromEntries(
        Object.entries(operation.query).map(([k, v]) => [k, String(v)])
      )
    );
    expect(request?.body).toEqual(operation.body);
    expect(request?.headers["Authorization"]).toBe("Bearer test-key");

    const expected =
      operation.response === undefined || operation.response === null
        ? { success: true }
        : Array.isArray(operation.response)
          ? { items: operation.response }
          : operation.response;
    expect(result.structuredContent).toEqual(expected);
  });
});
