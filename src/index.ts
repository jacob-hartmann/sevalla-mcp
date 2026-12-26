#!/usr/bin/env node
/**
 * Sevalla MCP server, for the Sevalla v3 API.
 *
 * stdio by default; set MCP_TRANSPORT=http for Streamable HTTP.
 * All logging goes to stderr so stdout carries only protocol messages.
 */
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import {
  createServerFactory,
  SERVER_NAME,
  SERVER_VERSION,
} from "./create-server.js";

async function main(): Promise<void> {
  const transport = process.env["MCP_TRANSPORT"] ?? "stdio";
  const factory = createServerFactory();
  console.error(`[${SERVER_NAME}] Starting v${SERVER_VERSION} (${transport})`);

  let close: () => Promise<void>;
  if (transport === "http") {
    const { getHttpServerConfig } = await import("./server/config.js");
    const { startHttpServer } = await import("./server/http-server.js");
    ({ close } = await startHttpServer(factory, getHttpServerConfig()));
  } else {
    const handle = serveStdio(factory, {
      onerror: (error) => {
        console.error(`[${SERVER_NAME}] ${error.message}`);
      },
    });
    close = () => handle.close();
  }

  const shutdown = (): void => {
    // Do not wait forever for open connections.
    setTimeout(() => process.exit(0), 5000).unref();
    void close();
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

main().catch((error: unknown) => {
  console.error(
    `[${SERVER_NAME}] Fatal:`,
    error instanceof Error ? error.message : error
  );
  process.exit(1);
});
