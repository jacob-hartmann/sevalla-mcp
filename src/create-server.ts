/** Builds MCP server instances. A factory, because each HTTP request gets its own. */
import { createRequire } from "node:module";
import { McpServer } from "@modelcontextprotocol/server";
import { registerPrompts } from "./prompts/index.js";
import { registerResources } from "./resources/index.js";
import { loadSevallaConfig } from "./sevalla/auth.js";
import { SevallaClient, type SevallaClientOptions } from "./sevalla/client.js";
import {
  loadToolsetConfig,
  registerTools,
  selectTools,
} from "./tools/toolsets.js";

export const SERVER_NAME = "sevalla-mcp";

const require = createRequire(import.meta.url);
export const SERVER_VERSION = (
  require("../package.json") as { version: string }
).version;

const HOUR = 3_600_000;
// Lists depend only on the server's configuration. Reads return account data.
const STATIC_LIST = { ttlMs: HOUR, cacheScope: "public" } as const;
const ACCOUNT_DATA = { ttlMs: 30_000, cacheScope: "private" } as const;

const INSTRUCTIONS =
  "Tools for the Sevalla hosting platform: applications, static sites, databases and related services. " +
  "Find IDs with the list tools. Many changes run asynchronously, so check status afterwards. " +
  "Some tools cost money, delete data or affect production: confirm those with the user.";

export interface ServerFactoryOptions {
  env?: NodeJS.ProcessEnv;
  clientOptions?: Partial<SevallaClientOptions>;
}

/** Reads the tool filters once, so a bad SEVALLA_TOOLSETS fails at startup. */
export function createServerFactory({
  env = process.env,
  clientOptions,
}: ServerFactoryOptions = {}): () => McpServer {
  const toolsets = loadToolsetConfig(env);
  const toolNames = new Set(selectTools(toolsets).map((tool) => tool.name));
  // Credentials are read on use, so listing tools works without an API key.
  const getClient = (): SevallaClient =>
    new SevallaClient({ ...loadSevallaConfig(env), ...clientOptions });

  return () => {
    const server = new McpServer(
      { name: SERVER_NAME, version: SERVER_VERSION },
      {
        instructions: INSTRUCTIONS,
        cacheHints: {
          "server/discover": STATIC_LIST,
          "tools/list": STATIC_LIST,
          "prompts/list": STATIC_LIST,
          "resources/list": STATIC_LIST,
          "resources/templates/list": STATIC_LIST,
          "resources/read": ACCOUNT_DATA,
        },
      }
    );
    registerTools(server, toolsets, getClient);
    registerResources(server, toolsets.groups, getClient);
    registerPrompts(server, toolNames, getClient);
    return server;
  };
}
