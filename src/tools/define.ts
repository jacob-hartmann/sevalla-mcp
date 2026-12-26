/**
 * A tool is declared as data: one Sevalla operation, its inputs grouped by
 * where they are sent, and the useful fields of its response.
 */
import type { McpServer } from "@modelcontextprotocol/server";
import type { CallToolResult } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  type HttpMethod,
  type SevallaClient,
  SevallaClientError,
} from "../sevalla/client.js";

/**
 * What a call does, which fixes its annotations:
 * read     changes nothing
 * create   adds something; repeating adds another
 * ensure   sets a state; repeating has no further effect
 * replace  overwrites existing values; repeating has no further effect
 * delete   removes something
 * action   disrupts, discards or flips state; repeating acts again
 */
export type ToolKind =
  "read" | "create" | "ensure" | "replace" | "delete" | "action";

const ANNOTATIONS: Record<
  ToolKind,
  { readOnly: boolean; destructive: boolean; idempotent: boolean }
> = {
  read: { readOnly: true, destructive: false, idempotent: true },
  create: { readOnly: false, destructive: false, idempotent: false },
  ensure: { readOnly: false, destructive: false, idempotent: true },
  replace: { readOnly: false, destructive: true, idempotent: true },
  delete: { readOnly: false, destructive: true, idempotent: true },
  action: { readOnly: false, destructive: true, idempotent: false },
};

type Shape = Record<string, z.ZodType>;

export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  kind: ToolKind;
  /** Method and path as in Sevalla's OpenAPI file, e.g. "GET /applications/{id}". */
  route: `${HttpMethod} /${string}`;
  path?: Shape;
  query?: Shape;
  body?: Shape;
  output: z.ZodType<Record<string, unknown>>;
}

export function annotationsFor(kind: ToolKind): {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
} {
  const { readOnly, destructive, idempotent } = ANNOTATIONS[kind];
  return {
    readOnlyHint: readOnly,
    destructiveHint: destructive,
    idempotentHint: idempotent,
    openWorldHint: true,
  };
}

/** Fills `{placeholders}` with URL-encoded values. */
export function buildPath(
  template: string,
  values: Record<string, unknown>
): string {
  return template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = String(values[name]);
    // URL parsing would resolve dot segments and change the endpoint.
    if (value === "" || value === "." || value === "..") {
      throw new SevallaClientError(
        "VALIDATION_ERROR",
        `Invalid ${name}: "${value}"`
      );
    }
    return encodeURIComponent(value);
  });
}

function pick(
  shape: Shape | undefined,
  args: Record<string, unknown>
): Record<string, unknown> | undefined {
  if (!shape) return undefined;
  return Object.fromEntries(
    Object.keys(shape)
      .filter((key) => args[key] !== undefined)
      .map((key) => [key, args[key]])
  );
}

/** Every response becomes an object, so it can be returned as structured content. */
export function toStructured(data: unknown): Record<string, unknown> {
  if (data === undefined || data === null || data === "")
    return { success: true };
  if (Array.isArray(data)) return { items: data };
  if (typeof data === "object") return data as Record<string, unknown>;
  return { value: data };
}

function nextStep(error: SevallaClientError, readOnly: boolean): string {
  switch (error.code) {
    case "UNAUTHORIZED":
      return "Check that SEVALLA_API_KEY is a valid, unexpired key.";
    case "FORBIDDEN":
      return "The API key lacks the permission for this. Check it with sevalla.api-keys.me and grant the permission or use another key.";
    case "NOT_FOUND":
      return "Check the IDs with the matching list tool.";
    case "RATE_LIMITED":
      return "Wait a minute before calling again.";
    case "VALIDATION_ERROR":
    case "CONFLICT":
      return "Correct the arguments or the resource state, then call again.";
    case "SERVER_ERROR":
    case "NETWORK_ERROR":
    case "TIMEOUT":
    case "INVALID_RESPONSE":
    case "REDIRECT":
      return readOnly
        ? "Try again later."
        : "The change may have been applied. Check with a read tool before repeating it.";
    case "NO_API_KEY":
      return "";
  }
}

/**
 * Builds the result of a call that Sevalla accepted. The SDK fails a result that
 * does not match the output schema, and a change reported as failed gets
 * repeated. So mismatching values become null; the text keeps the full response.
 */
export function successResult(
  data: unknown,
  output: ToolDefinition["output"]
): CallToolResult {
  const full = toStructured(data);
  const text = JSON.stringify(full);
  const first = output.safeParse(full);
  if (first.success)
    return { content: [{ type: "text", text }], structuredContent: full };

  // Each round nulls the failing values. A value that may not be null (an array
  // element, say) moves the next round up to its parent.
  const patched = structuredClone(full);
  const nulled = new Set<string>();
  let { issues } = first.error;
  for (let round = 0; round < 8 && issues.length > 0; round++) {
    for (const issue of issues) {
      let path = issue.path;
      while (path.length > 1 && nulled.has(path.join("/"))) {
        path = path.slice(0, -1);
      }
      nulled.add(path.join("/"));
      setNull(patched, path);
    }
    issues = output.safeParse(patched).error?.issues ?? [];
  }
  if (issues.length === 0) {
    return { content: [{ type: "text", text }], structuredContent: patched };
  }
  const message =
    "The request succeeded, so do not repeat it. The response has an unexpected shape:";
  return {
    content: [{ type: "text", text: `${message} ${text}` }],
    isError: true,
  };
}

function setNull(target: unknown, path: readonly PropertyKey[]): void {
  const parents = path.slice(0, -1);
  const last = path.at(-1);
  let node = target as Record<PropertyKey, unknown> | undefined;
  for (const key of parents)
    node = node?.[key] as Record<PropertyKey, unknown> | undefined;
  if (node && last !== undefined) node[last] = null;
}

export function errorResult(error: unknown, readOnly: boolean): CallToolResult {
  const text =
    error instanceof SevallaClientError
      ? `Sevalla error (${error.code}): ${error.message} ${nextStep(error, readOnly)}`.trim()
      : `Unexpected error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text", text }], isError: true };
}

export function registerDefinition(
  server: McpServer,
  definition: ToolDefinition,
  getClient: () => SevallaClient
): void {
  const { name, title, description, kind, route, path, query, body, output } =
    definition;
  const [method, template] = route.split(" ") as [HttpMethod, string];

  server.registerTool(
    name,
    {
      title,
      description,
      inputSchema: z.object({ ...path, ...query, ...body }),
      outputSchema: output,
      annotations: annotationsFor(kind),
    },
    async (args: Record<string, unknown>, ctx) => {
      try {
        const data = await getClient().request({
          method,
          path: buildPath(template, args),
          query: pick(query, args),
          body: pick(body, args),
          signal: ctx.mcpReq.signal,
        });
        return successResult(data, output);
      } catch (error) {
        // A 2xx reply that is not JSON still means the change was made.
        if (
          kind !== "read" &&
          error instanceof SevallaClientError &&
          error.code === "INVALID_RESPONSE"
        ) {
          return successResult(
            {
              success: true,
              message: `The request succeeded, so do not repeat it. ${error.message}`,
            },
            output
          );
        }
        return errorResult(error, kind === "read");
      }
    }
  );
}
