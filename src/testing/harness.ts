/** In-process MCP client against the real server, with a fake Sevalla behind it. */
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createServerFactory } from "../create-server.js";
import type { SevallaClientOptions } from "../sevalla/client.js";

export interface SeenRequest {
  method: string;
  path: string;
  query: Record<string, string>;
  headers: Record<string, string>;
  body: unknown;
}

export interface Reply {
  status?: number;
  body?: unknown;
  text?: string;
  headers?: Record<string, string>;
}

export function fakeVendor(
  reply: (request: SeenRequest) => Reply = () => ({ body: {} })
): {
  fetch: typeof fetch;
  seen: SeenRequest[];
} {
  const seen: SeenRequest[] = [];
  const fake = (input: URL, init: RequestInit): Promise<Response> => {
    const request: SeenRequest = {
      method: init.method ?? "GET",
      path: input.pathname.replace(/^\/v3/, ""),
      query: Object.fromEntries(input.searchParams),
      headers: init.headers as Record<string, string>,
      body:
        typeof init.body === "string"
          ? (JSON.parse(init.body) as unknown)
          : undefined,
    };
    seen.push(request);
    const { status = 200, body, text, headers } = reply(request);
    const payload = text ?? (body === undefined ? null : JSON.stringify(body));
    return Promise.resolve(
      new Response(payload, { status, headers: headers ?? {} })
    );
  };
  return { fetch: fake as typeof fetch, seen };
}

export async function connect(
  options: {
    env?: NodeJS.ProcessEnv;
    clientOptions?: Partial<SevallaClientOptions>;
    era?: "auto" | "legacy";
  } = {}
): Promise<{ client: Client; close: () => Promise<void> }> {
  const factory = createServerFactory({
    env: { SEVALLA_API_KEY: "test-key", ...options.env },
    ...(options.clientOptions ? { clientOptions: options.clientOptions } : {}),
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const handle = serveStdio(factory, { transport: serverSide });
  const client = new Client(
    { name: "test", version: "1.0.0" },
    { versionNegotiation: { mode: options.era ?? "auto" } }
  );
  await client.connect(clientSide);
  return {
    client,
    close: async () => {
      await client.close();
      await handle.close();
    },
  };
}
