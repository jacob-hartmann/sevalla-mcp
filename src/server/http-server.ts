/**
 * Stateless Streamable HTTP transport behind Express, with host and origin
 * checks, security headers, rate limiting and no-store caching.
 *
 * The endpoint itself has no authentication: every caller acts with the
 * server's API key, so keep it on loopback or behind your own authentication.
 */
import type { Server } from "node:http";
import {
  hostHeaderValidation,
  toNodeHandler,
} from "@modelcontextprotocol/node";
import {
  createMcpHandler,
  localhostAllowedOrigins,
  type McpServer,
  validateOriginHeader,
} from "@modelcontextprotocol/server";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import type { HttpServerConfig } from "./config.js";
import { isCorsAllowedPath } from "./cors.js";

const RATE_LIMIT_MAX = 100;
const RATE_LIMIT_WINDOW_MS = 60_000;
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

const jsonRpcError = (message: string, code: number): object => ({
  jsonrpc: "2.0",
  error: { code, message },
  id: null,
});

export interface RunningHttpServer {
  server: Server;
  close: () => Promise<void>;
}

export async function startHttpServer(
  factory: () => McpServer,
  { host, port }: HttpServerConfig
): Promise<RunningHttpServer> {
  const app = express();
  const handler = createMcpHandler(factory, {
    onerror: (error) => {
      console.error(`[sevalla-mcp] ${error.message}`);
    },
  });
  const mcp = toNodeHandler(handler);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'none'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    })
  );

  if (!LOOPBACK_HOSTS.has(host)) {
    console.error(
      `[sevalla-mcp] WARNING: bound to ${host} without client authentication. Anyone who can reach it can use your Sevalla API key.`
    );
  }

  // DNS rebinding protection for loopback binds.
  if (LOOPBACK_HOSTS.has(host)) {
    const validHost = hostHeaderValidation(["localhost", "127.0.0.1", "[::1]"]);
    app.use((req, res, next) => {
      if (validHost(req, res)) next();
    });
  }

  app.use(
    "/mcp",
    rateLimit({
      windowMs: RATE_LIMIT_WINDOW_MS,
      limit: RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: "Too many requests, please try again later" },
    })
  );

  app.use((req, res, next) => {
    const { origin } = req.headers;
    if (!origin) {
      next();
      return;
    }
    if (
      !isCorsAllowedPath(req.path) ||
      !validateOriginHeader(origin, localhostAllowedOrigins()).ok
    ) {
      res.status(403).json({ error: "Cross-origin requests not allowed" });
      return;
    }
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Accept, Mcp-Protocol-Version, Mcp-Method, Mcp-Name"
    );
    res.setHeader("Access-Control-Max-Age", "86400");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use("/mcp", (_req, res, next) => {
    res.setHeader(
      "Cache-Control",
      "no-store, no-cache, must-revalidate, private"
    );
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    next();
  });

  app.use(express.json({ limit: "1mb" }));

  app.all("/mcp", async (req, res) => {
    await mcp(req, res, req.body as unknown);
  });

  app.use(
    (
      error: Error & { status?: number },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      console.error(`[sevalla-mcp] ${error.message}`);
      if (res.headersSent) {
        next(error);
        return;
      }
      // body-parser marks bad or oversized bodies with a 4xx status.
      const status = error.status ?? 500;
      res
        .status(status)
        .json(
          status === 400
            ? jsonRpcError("Parse error", -32_700)
            : status < 500
              ? jsonRpcError("Invalid request", -32_600)
              : jsonRpcError("Internal server error", -32_603)
        );
    }
  );

  const server = await new Promise<Server>((resolve, reject) => {
    const listening = app.listen(port, host, (error) => {
      if (error) reject(error);
      else resolve(listening);
    });
  });
  console.error(`[sevalla-mcp] MCP endpoint: http://${host}:${port}/mcp`);

  return {
    server,
    close: async () => {
      await handler.close();
      await new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
        server.closeAllConnections();
      });
    },
  };
}
