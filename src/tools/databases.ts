/** Databases: lifecycle, credentials, external access and TLS certificates. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import {
  bool,
  databaseId as id,
  done,
  num,
  obj,
  page,
  paging,
  projectFilter,
  search,
  str,
  uuid,
} from "./schemas.js";

const database = obj({
  id: str,
  name: str,
  display_name: str,
  type: str,
  version: str,
  status: str,
  is_suspended: bool,
  resource_type_name: str,
  db_name: str,
  db_user: str,
  internal_hostname: str,
  internal_port: str,
  external_hostname: str,
  external_port: str,
  tls_enabled: bool,
  tls_ca_certificate: str,
  storage_size: num,
  tls_ca_replacement: obj({ state: str, switch_impact: str }).nullish(),
});

const accountName = z.string().regex(/^[a-zA-Z0-9_\-+]+$/);
const password = z
  .string()
  .min(4)
  .max(100)
  .regex(/^[a-zA-Z0-9_?<>#@\-=+]+$/);
const resourceType = z
  .string()
  .describe(
    "Size ID from sevalla.resources.database-resource-types. Sets the price."
  );

/** Steps of replacing a database's CA certificate, in the order they are used. */
const caSteps = [
  [
    "create",
    "Start CA replacement",
    "Create a new CA next to the current one. Give clients the combined tls_ca_certificate before switching. May restart the database.",
  ],
  [
    "switch",
    "Switch to new CA",
    "Serve a certificate from the new CA. Clients that do not trust it can no longer connect. May restart the database.",
  ],
  [
    "switch-back",
    "Switch back to old CA",
    "Undo a switch and serve a certificate from the old CA again. May restart the database.",
  ],
  [
    "finish",
    "Finish CA replacement",
    "Remove the old CA for good. Switching back is then impossible.",
  ],
  [
    "cancel",
    "Cancel CA replacement",
    "Discard a new CA that was never switched to.",
  ],
] as const;

export const databaseTools: ToolDefinition[] = [
  {
    name: "sevalla.databases.list",
    title: "List databases",
    description:
      "List databases with type, version and status. Use it to find database IDs.",
    kind: "read",
    route: "GET /databases",
    query: {
      ...paging,
      status: z
        .enum([
          "creating",
          "ready",
          "updating",
          "passwordChange",
          "passwordChangeFailed",
          "deleting",
          "error",
          "dbDeletionFailed",
          "restoring",
          "restoringFailed",
          "updatingExternalConnection",
        ])
        .optional()
        .describe("Only databases in this state."),
      type: z
        .enum(["postgresql", "mariadb", "mysql", "mongodb", "redis", "valkey"])
        .optional()
        .describe("Only this database engine."),
      project_id: projectFilter,
      search,
    },
    output: page(database),
  },
  {
    name: "sevalla.databases.get",
    title: "Get database",
    description:
      "Get one database with connection hosts and ports, size and TLS state.",
    kind: "read",
    route: "GET /databases/{id}",
    path: { id },
    output: database,
  },
  {
    name: "sevalla.databases.create",
    title: "Create database",
    description:
      "Provision a managed database. It is billed. Runs asynchronously: poll sevalla.databases.get until status is ready.",
    kind: "create",
    route: "POST /databases",
    body: {
      display_name: z
        .string()
        .min(2)
        .max(64)
        .describe("Name shown in the dashboard."),
      type: z
        .enum(["postgresql", "mariadb", "mysql", "redis", "valkey"])
        .describe("Database engine."),
      version: z
        .string()
        .describe(
          "Engine version from sevalla.resources.database-versions for the cluster."
        ),
      cluster_id: uuid("Cluster").describe(
        "Cluster ID from sevalla.resources.clusters."
      ),
      resource_type_id: resourceType,
      db_name: accountName
        .min(2)
        .max(100)
        .describe("Database name inside the server."),
      db_password: password.describe("Password for the database user. Secret."),
      db_user: accountName
        .min(2)
        .max(32)
        .optional()
        .describe(
          'User name. Not "root" or "postgres". Default: the engine default.'
        ),
      project_id: uuid("Project").optional(),
      extensions: z
        .object({
          enable_vector: z.boolean().optional().describe("pgvector."),
          enable_postgis: z.boolean().optional().describe("PostGIS."),
          enable_cron: z.boolean().optional().describe("pg_cron."),
        })
        .optional()
        .describe("PostgreSQL extensions."),
    },
    output: database,
  },
  {
    name: "sevalla.databases.update",
    title: "Update database",
    description:
      "Rename, resize or move a database. Resizing changes the price and may restart it.",
    kind: "replace",
    route: "PATCH /databases/{id}",
    path: { id },
    body: {
      display_name: z
        .string()
        .min(2)
        .max(64)
        .optional()
        .describe("Name shown in the dashboard."),
      resource_type_id: resourceType.optional(),
      project_id: uuid("Project")
        .nullable()
        .optional()
        .describe("Project, or null for none."),
    },
    output: database,
  },
  {
    name: "sevalla.databases.delete",
    title: "Delete database",
    description:
      "Permanently delete a database and all its data. Irreversible.",
    kind: "delete",
    route: "DELETE /databases/{id}",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.databases.activate",
    title: "Activate database",
    description: "Resume a suspended database. Billing resumes.",
    kind: "ensure",
    route: "POST /databases/{id}/activate",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.databases.suspend",
    title: "Suspend database",
    description:
      "Stop a database. Applications cannot connect until it is activated.",
    kind: "replace",
    route: "POST /databases/{id}/suspend",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.databases.restart",
    title: "Restart database",
    description:
      "Restart a database, dropping connections. Data is kept. Asynchronous.",
    kind: "action",
    route: "POST /databases/{id}/restart",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.databases.reset-password",
    title: "Reset database password",
    description:
      "Set a new password for the database user. Clients using the old one stop working. Asynchronous.",
    kind: "action",
    route: "POST /databases/{id}/reset-password",
    path: { id },
    body: { new_password: password.describe("New password. Secret.") },
    output: done,
  },
  {
    name: "sevalla.databases.external-connection.toggle",
    title: "Toggle external access",
    description:
      "Turn public network access to a database on or off. Off disconnects outside clients. Asynchronous.",
    kind: "action",
    route: "POST /databases/{id}/external-connection/toggle",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.databases.tls.enable",
    title: "Enable database TLS",
    description:
      "Turn on TLS. It cannot be turned off. External Redis and Valkey clients must then use rediss://. Asynchronous.",
    kind: "replace",
    route: "POST /databases/{id}/tls/enable",
    path: { id },
    output: done,
  },
  ...caSteps.map(([step, title, description]): ToolDefinition => {
    return {
      name: `sevalla.databases.tls.ca-replacement.${step}`,
      title,
      description: `${description} Asynchronous: check tls_ca_replacement with sevalla.databases.get.`,
      kind: "action",
      route: `POST /databases/{id}/tls/ca-replacement/${step}`,
      path: { id },
      output: done,
    };
  }),
];
