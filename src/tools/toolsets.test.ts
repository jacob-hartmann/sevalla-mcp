import { describe, expect, it } from "vitest";
import { connect } from "../testing/harness.js";
import { loadToolsetConfig, selectTools, TOOL_GROUPS } from "./toolsets.js";

describe("toolsets", () => {
  it("enables every group by default", () => {
    const config = loadToolsetConfig({});
    expect(config).toEqual({
      groups: new Set(Object.keys(TOOL_GROUPS)),
      readOnly: false,
    });
  });

  it("limits tools to the requested groups", () => {
    const tools = selectTools(
      loadToolsetConfig({ SEVALLA_TOOLSETS: " projects, webhooks " })
    );
    expect(tools.length).toBe(
      (TOOL_GROUPS["projects"]?.length ?? 0) +
        (TOOL_GROUPS["webhooks"]?.length ?? 0)
    );
  });

  it("keeps only read tools in read-only mode", () => {
    const tools = selectTools(loadToolsetConfig({ SEVALLA_READ_ONLY: "TRUE" }));
    expect(tools.length).toBeGreaterThan(100);
    expect(tools.every((tool) => tool.kind === "read")).toBe(true);
  });

  it("fails at startup on an unknown group and lists the valid ones", () => {
    expect(() => loadToolsetConfig({ SEVALLA_TOOLSETS: "apps" })).toThrow(
      /Unknown SEVALLA_TOOLSETS group: apps\. Valid groups: account, applications/
    );
  });

  it("drops resources and prompts that need a disabled group", async () => {
    const { client, close } = await connect({
      env: { SEVALLA_TOOLSETS: "account,api-keys" },
    });
    const { resources } = await client.listResources();
    const { prompts } = await client.listPrompts();
    expect(resources.map((r) => r.uri)).toEqual(["sevalla://users"]);
    expect(prompts.map((p) => p.name)).toEqual(["setup-api-key"]);
    await close();
  });
});
