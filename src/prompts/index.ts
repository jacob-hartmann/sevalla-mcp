/** Guided multi-step jobs. A prompt is offered only when all its tools are. */
import { completable, type McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { completeIds } from "../resources/index.js";
import type { SevallaClient } from "../sevalla/client.js";

type Args = Record<string, string | undefined>;

export interface Prompt {
  name: string;
  title: string;
  description: string;
  /** Argument name to description. All arguments are optional. */
  args: Record<string, string>;
  tools: readonly string[];
  text: (args: Args) => string;
}

/** Arguments completed with IDs from a list endpoint. */
const COMPLETIONS: Record<string, string> = {
  app_id: "applications",
  database_id: "databases",
};

const given = (label: string, value: string | undefined): string =>
  value ? `${label}: ${value}\n` : "";

export const PROMPTS: readonly Prompt[] = [
  {
    name: "deploy-application",
    title: "Deploy application",
    description:
      "Deploy an application and follow it until it succeeds or fails.",
    args: { app_id: "Application ID.", branch: "Git branch." },
    tools: [
      "sevalla.applications.list",
      "sevalla.deployments.start",
      "sevalla.deployments.get",
      "sevalla.applications.logs.deployment",
    ],
    text: ({ app_id, branch }) =>
      `Deploy an application on Sevalla.\n${given("Application ID", app_id)}${given("Branch", branch)}
1. If no application is given, list them with sevalla.applications.list and ask which.
2. Confirm the application and branch with me, then call sevalla.deployments.start.
3. Check sevalla.deployments.get until it finishes.
4. If it failed, read sevalla.applications.logs.deployment and explain why.`,
  },
  {
    name: "debug-application",
    title: "Debug application",
    description:
      "Find out why an application is failing or slow. Changes nothing.",
    args: { app_id: "Application ID.", symptom: "What is wrong." },
    tools: [
      "sevalla.applications.get",
      "sevalla.deployments.list",
      "sevalla.applications.logs.runtime",
      "sevalla.applications.metrics.top-status-codes",
      "sevalla.applications.metrics.slowest-requests",
      "sevalla.processes.list",
      "sevalla.processes.metrics.memory-usage",
      "sevalla.processes.metrics.exit-codes",
    ],
    text: ({ app_id, symptom }) =>
      `Investigate a Sevalla application without changing anything.\n${given("Application ID", app_id)}${given("Symptom", symptom)}
1. Check sevalla.applications.get and recent sevalla.deployments.list.
2. Read errors with sevalla.applications.logs.runtime.
3. Check sevalla.applications.metrics.top-status-codes and sevalla.applications.metrics.slowest-requests.
4. Use sevalla.processes.list, then sevalla.processes.metrics.memory-usage and sevalla.processes.metrics.exit-codes.
5. Report the likely cause and the fix you suggest.`,
  },
  {
    name: "create-database",
    title: "Create database",
    description: "Create a database and connect it to an application.",
    args: {
      type: "Engine: postgresql, mariadb, mysql, redis or valkey.",
      app_id: "Application to connect.",
    },
    tools: [
      "sevalla.resources.clusters",
      "sevalla.resources.database-versions",
      "sevalla.resources.database-resource-types",
      "sevalla.databases.create",
      "sevalla.databases.get",
      "sevalla.databases.internal-connections.create",
      "sevalla.applications.env-vars.create",
    ],
    text: ({ type, app_id }) =>
      `Create a database on Sevalla.\n${given("Engine", type)}${given("Application ID", app_id)}
1. Offer locations (sevalla.resources.clusters), versions (sevalla.resources.database-versions) and sizes (sevalla.resources.database-resource-types).
2. Confirm the choices and cost with me, then call sevalla.databases.create with a strong password.
3. Check sevalla.databases.get until status is ready.
4. If an application is given, connect it with sevalla.databases.internal-connections.create and set its connection variables with sevalla.applications.env-vars.create.`,
  },
  {
    name: "restore-database",
    title: "Restore database",
    description:
      "Restore a database backup without losing the current data by accident.",
    args: { database_id: "Database ID." },
    tools: [
      "sevalla.databases.list",
      "sevalla.databases.backups.list",
      "sevalla.databases.backups.create",
      "sevalla.databases.backups.restore",
      "sevalla.databases.get",
    ],
    text: ({ database_id }) =>
      `Restore a Sevalla database from a backup.\n${given("Database ID", database_id)}
1. If no database is given, use sevalla.databases.list.
2. Show backups with sevalla.databases.backups.list.
3. Restoring replaces data. Offer to take a backup first with sevalla.databases.backups.create, or to restore into another database.
4. After I confirm, call sevalla.databases.backups.restore and check sevalla.databases.get until it is ready.`,
  },
  {
    name: "setup-api-key",
    title: "Set up API key",
    description: "Configure the Sevalla API key and check it.",
    args: {},
    tools: ["sevalla.validate", "sevalla.api-keys.me"],
    text: () =>
      `Help me set up the Sevalla API key for this MCP server.
1. In https://app.sevalla.com open Settings, then API Keys, and create a key with only the permissions needed.
2. Set it as the SEVALLA_API_KEY environment variable in the MCP client configuration. Do not paste it into this chat.
3. Restart the server, then call sevalla.validate and sevalla.api-keys.me.`,
  },
];

export function registerPrompts(
  server: McpServer,
  toolNames: ReadonlySet<string>,
  getClient: () => SevallaClient
): void {
  for (const prompt of PROMPTS) {
    if (!prompt.tools.every((tool) => toolNames.has(tool))) continue;

    const argsSchema = Object.fromEntries(
      Object.entries(prompt.args).map(([name, description]) => {
        const path = COMPLETIONS[name];
        const schema = z.string().describe(description);
        return [
          name,
          path === undefined
            ? schema.optional()
            : completable(schema, (typed) =>
                completeIds(getClient, path, typed)
              ).optional(),
        ];
      })
    );

    server.registerPrompt(
      prompt.name,
      {
        title: prompt.title,
        description: prompt.description,
        argsSchema: z.object(argsSchema),
      },
      (args) => ({
        messages: [
          {
            role: "user",
            content: { type: "text", text: prompt.text(args) },
          },
        ],
      })
    );
  }
}
