/**
 * Tool groups, the SEVALLA_TOOLSETS and SEVALLA_READ_ONLY filters, and the one
 * place tools are registered.
 */
import type { McpServer } from "@modelcontextprotocol/server";
import type { SevallaClient } from "../sevalla/client.js";
import { accountTools } from "./account.js";
import { apiKeyTools } from "./api-keys.js";
import { applicationTools } from "./applications.js";
import { databaseBackupTools } from "./database-backups.js";
import { databaseTools } from "./databases.js";
import { registerDefinition, type ToolDefinition } from "./define.js";
import { deploymentTools } from "./deployments.js";
import { dockerRegistryTools } from "./docker-registries.js";
import { domainTools } from "./domains.js";
import { envVarTools } from "./env-vars.js";
import { loadBalancerTools } from "./load-balancers.js";
import { logMetricTools } from "./logs-metrics.js";
import { networkingTools } from "./networking.js";
import { objectStorageTools } from "./object-storage.js";
import { pipelineTools } from "./pipelines.js";
import { processTools } from "./processes.js";
import { projectTools } from "./projects.js";
import { resourceTools } from "./resources.js";
import { staticSiteTools } from "./static-sites.js";
import { usageTools } from "./usage.js";
import { webhookTools } from "./webhooks.js";

/** Group name (as used in SEVALLA_TOOLSETS) to tools, in tools/list order. */
export const TOOL_GROUPS: Readonly<Record<string, readonly ToolDefinition[]>> =
  {
    account: accountTools,
    applications: applicationTools,
    deployments: deploymentTools,
    processes: processTools,
    "env-vars": envVarTools,
    domains: domainTools,
    networking: networkingTools,
    "logs-metrics": logMetricTools,
    databases: databaseTools,
    "database-backups": databaseBackupTools,
    "static-sites": staticSiteTools,
    pipelines: pipelineTools,
    "load-balancers": loadBalancerTools,
    "object-storage": objectStorageTools,
    projects: projectTools,
    "docker-registries": dockerRegistryTools,
    webhooks: webhookTools,
    "api-keys": apiKeyTools,
    usage: usageTools,
    resources: resourceTools,
  };

export interface ToolsetConfig {
  groups: ReadonlySet<string>;
  readOnly: boolean;
}

export function loadToolsetConfig(
  env: NodeJS.ProcessEnv = process.env
): ToolsetConfig {
  const valid = Object.keys(TOOL_GROUPS);
  const requested = (env["SEVALLA_TOOLSETS"] ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
  const unknown = requested.filter((name) => !valid.includes(name));
  if (unknown.length > 0) {
    throw new Error(
      `Unknown SEVALLA_TOOLSETS group: ${unknown.join(", ")}. Valid groups: ${valid.join(", ")}.`
    );
  }
  return {
    groups: new Set(requested.length > 0 ? requested : valid),
    readOnly: env["SEVALLA_READ_ONLY"]?.trim().toLowerCase() === "true",
  };
}

export function selectTools({
  groups,
  readOnly,
}: ToolsetConfig): ToolDefinition[] {
  return Object.entries(TOOL_GROUPS)
    .filter(([group]) => groups.has(group))
    .flatMap(([, tools]) => tools)
    .filter((tool) => !readOnly || tool.kind === "read");
}

export function registerTools(
  server: McpServer,
  config: ToolsetConfig,
  getClient: () => SevallaClient
): void {
  for (const definition of selectTools(config)) {
    registerDefinition(server, definition, getClient);
  }
}
