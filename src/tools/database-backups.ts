/** Database backups: built-in snapshots, backup targets and external dump files. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import {
  bool,
  databaseId as id,
  done,
  items,
  num,
  obj,
  orNull,
  str,
  uuid,
} from "./schemas.js";

const backup = obj({
  id: str,
  name: str,
  display_name: str,
  type: str,
  created_at: str,
  expires_at: str,
});

const externalBackup = obj({
  id: str,
  display_name: str,
  type: str,
  format: str,
  size_bytes: num,
  engine_version: str,
  target_id: str,
  created_at: str,
  expires_at: str,
});

const target = obj({
  id: str,
  display_name: str,
  schedule: str,
  is_enabled: bool,
  retention_days: num,
  manual_retention_days: num,
  prefix: str,
  object_storage_id: str,
  bucket_name: str,
  endpoint: str,
  region: str,
});

const backup_id = z
  .string()
  .min(1)
  .describe("Backup name, the `name` field of sevalla.databases.backups.list.");
const external_backup_id = z
  .string()
  .min(1)
  .describe("The `id` from sevalla.databases.external-backups.list.");
const target_id = uuid("Backup target");
const restoreBody = {
  target_database_id: uuid("Target database")
    .optional()
    .describe(
      "Restore into this database instead. Same type and cluster required."
    ),
};
const displayName = z.string().min(1).max(200).describe("Name.");

const targetSettings = {
  schedule: z
    .string()
    .regex(/^\S+ \S+ \S+ \S+ \S+$/)
    .optional()
    .describe(
      '5-field cron in UTC, e.g. "15 3 * * *". At most every 30 minutes. Default daily.'
    ),
  is_enabled: z.boolean().optional().describe("Run scheduled backups."),
  retention_days: z
    .int()
    .min(1)
    .max(365)
    .optional()
    .describe("Days to keep automatic backups."),
  manual_retention_days: z
    .int()
    .min(0)
    .max(365)
    .optional()
    .describe("Days to keep manual backups."),
  object_storage_id: uuid("Sevalla object storage bucket")
    .optional()
    .describe(
      "Sevalla bucket to use. Give this or the external S3 fields, not both."
    ),
  bucket_name: z
    .string()
    .min(1)
    .max(255)
    .optional()
    .describe("External S3 bucket."),
  endpoint: z.url().optional().describe("External S3 endpoint URL."),
  region: z.string().min(1).max(64).optional().describe("External S3 region."),
  access_key: z
    .string()
    .min(1)
    .optional()
    .describe("External S3 access key. Secret."),
  secret_key: z
    .string()
    .min(1)
    .optional()
    .describe("External S3 secret key. Secret."),
};

const prefix = z
  .string()
  .min(1)
  .max(512)
  .describe("Object key prefix for dump files.");

export const databaseBackupTools: ToolDefinition[] = [
  {
    name: "sevalla.databases.backups.list",
    title: "List database backups",
    description: "List a database's built-in backups.",
    kind: "read",
    route: "GET /databases/{id}/backups",
    path: { id },
    query: {
      type: z
        .enum(["daily", "manual"])
        .optional()
        .describe("Only this backup type."),
    },
    output: items(backup),
  },
  {
    name: "sevalla.databases.backups.create",
    title: "Create database backup",
    description:
      "Take a manual backup (at most 5, kept 14 days). Asynchronous: check sevalla.databases.backups.list.",
    kind: "create",
    route: "POST /databases/{id}/backups",
    path: { id },
    body: { display_name: displayName },
    output: done,
  },
  {
    name: "sevalla.databases.backups.delete",
    title: "Delete database backup",
    description: "Permanently delete a built-in backup.",
    kind: "delete",
    route: "DELETE /databases/{id}/backups/{backup_id}",
    path: { id, backup_id },
    output: done,
  },
  {
    name: "sevalla.databases.backups.restore",
    title: "Restore database backup",
    description:
      "Restore a backup. Without target_database_id it overwrites the current data of this database. Asynchronous.",
    kind: "action",
    route: "POST /databases/{id}/backups/{backup_id}/restore",
    path: { id, backup_id },
    body: restoreBody,
    output: done,
  },
  {
    name: "sevalla.databases.backup-targets.list",
    title: "List backup targets",
    description:
      "List the S3-compatible buckets that receive a database's external backups.",
    kind: "read",
    route: "GET /databases/{id}/backup-targets",
    path: { id },
    output: items(target),
  },
  {
    name: "sevalla.databases.backup-targets.create",
    title: "Add backup target",
    description:
      "Send scheduled dumps of a database to an S3-compatible bucket (at most 5). Storage is billed.",
    kind: "create",
    route: "POST /databases/{id}/backup-targets",
    path: { id },
    body: {
      display_name: displayName,
      ...targetSettings,
      prefix: prefix.optional(),
    },
    output: target,
  },
  {
    name: "sevalla.databases.backup-targets.update",
    title: "Update backup target",
    description:
      "Overwrite settings of a backup target. Shorter retention can remove older backups.",
    kind: "replace",
    route: "PUT /databases/{id}/backup-targets/{target_id}",
    path: { id, target_id },
    body: {
      display_name: displayName.optional(),
      ...targetSettings,
      prefix: orNull(prefix),
    },
    output: target,
  },
  {
    name: "sevalla.databases.backup-targets.delete",
    title: "Remove backup target",
    description: "Remove a backup target and stop its scheduled backups.",
    kind: "delete",
    route: "DELETE /databases/{id}/backup-targets/{target_id}",
    path: { id, target_id },
    output: done,
  },
  {
    name: "sevalla.databases.external-backups.list",
    title: "List external backups",
    description: "List dump files stored in a database's backup targets.",
    kind: "read",
    route: "GET /databases/{id}/external-backups",
    path: { id },
    query: {
      type: z
        .enum(["automatic", "manual"])
        .optional()
        .describe("Only this type."),
    },
    output: items(externalBackup),
  },
  {
    name: "sevalla.databases.external-backups.create",
    title: "Create external backup",
    description:
      "Dump a database to a backup target (at most 5 manual per target). Asynchronous: check sevalla.databases.external-backups.list.",
    kind: "create",
    route: "POST /databases/{id}/external-backups",
    path: { id },
    body: {
      display_name: displayName,
      target_id: target_id
        .optional()
        .describe("Required when there are several targets."),
    },
    output: done,
  },
  {
    name: "sevalla.databases.external-backups.delete",
    title: "Delete external backup",
    description: "Permanently delete a dump file from its bucket.",
    kind: "delete",
    route: "DELETE /databases/{id}/external-backups/{backup_id}",
    path: { id, backup_id: external_backup_id },
    output: done,
  },
  {
    name: "sevalla.databases.external-backups.restore",
    title: "Restore external backup",
    description:
      "Load a dump file into a database, replacing its data. Without target_database_id that is this database. Asynchronous.",
    kind: "action",
    route: "POST /databases/{id}/external-backups/{backup_id}/restore",
    path: { id, backup_id: external_backup_id },
    body: restoreBody,
    output: done,
  },
  {
    name: "sevalla.databases.external-backups.download-url",
    title: "Get backup download URL",
    description:
      "Get a link to download a dump file, valid for about 2 minutes. The link is a secret that gives access to the data.",
    kind: "read",
    route: "GET /databases/{id}/external-backups/{backup_id}/download-url",
    path: { id, backup_id: external_backup_id },
    output: obj({ url: str, expires_at: str }),
  },
];
