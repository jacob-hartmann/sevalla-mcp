/** Object storage buckets, CDN domain, CORS policies and objects. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import {
  bool,
  bucketId as id,
  dataList,
  done,
  num,
  obj,
  page,
  paging,
  str,
  uuid,
} from "./schemas.js";

const bucket = obj({
  id: str,
  name: str,
  display_name: str,
  location: str,
  jurisdiction: str,
  status: str,
  bucket_name: str,
  domain: str,
  endpoint: str,
  access_key: str,
  secret_key: str,
  created_at: str,
});

const displayName = z.string().min(2).max(64).describe("Name.");
const originList = z.array(z.string().min(1).max(250)).max(100);

const corsBody = {
  methods: z
    .array(z.enum(["GET", "PUT", "POST", "DELETE", "HEAD"]))
    .min(1)
    .describe("Allowed methods."),
  origins: originList
    .min(1)
    .describe('Allowed origins, e.g. "https://example.com".'),
  headers: originList.optional().describe("Allowed request headers."),
};

const cors_policy_id = z.string().min(1).describe("CORS policy ID.");

export const objectStorageTools: ToolDefinition[] = [
  {
    name: "sevalla.object-storage.list",
    title: "List buckets",
    description: "List object storage buckets.",
    kind: "read",
    route: "GET /object-storage",
    query: paging,
    output: page(bucket),
  },
  {
    name: "sevalla.object-storage.get",
    title: "Get bucket",
    description:
      "Get one bucket with its S3 endpoint and access keys. The keys are secrets.",
    kind: "read",
    route: "GET /object-storage/{id}",
    path: { id },
    output: bucket,
  },
  {
    name: "sevalla.object-storage.create",
    title: "Create bucket",
    description:
      "Create an S3-compatible bucket. Storage is billed. Returns secret access keys.",
    kind: "create",
    route: "POST /object-storage",
    body: {
      display_name: displayName,
      location: z
        .enum(["apac", "eeur", "enam", "oc", "weur", "wnam"])
        .optional()
        .describe("Region hint."),
      jurisdiction: z
        .enum(["default", "eu", "fedramp"])
        .optional()
        .describe("Where data must stay. Cannot be changed."),
      public_access: z
        .boolean()
        .optional()
        .describe("Make objects publicly readable."),
      project_id: uuid("Project").optional(),
    },
    output: bucket,
  },
  {
    name: "sevalla.object-storage.update",
    title: "Update bucket",
    description: "Rename a bucket or move it to another project.",
    kind: "replace",
    route: "PATCH /object-storage/{id}",
    path: { id },
    body: {
      display_name: displayName.optional(),
      project_id: uuid("Project")
        .nullable()
        .optional()
        .describe("Project, or null for none."),
    },
    output: bucket,
  },
  {
    name: "sevalla.object-storage.delete",
    title: "Delete bucket",
    description:
      "Permanently delete a bucket and every object in it. Irreversible and asynchronous.",
    kind: "delete",
    route: "DELETE /object-storage/{id}",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.object-storage.cdn.enable",
    title: "Enable bucket CDN domain",
    description: "Serve the bucket's objects publicly on a CDN domain.",
    kind: "ensure",
    route: "POST /object-storage/{id}/domain",
    path: { id },
    output: obj({ id: str, domain: str }),
  },
  {
    name: "sevalla.object-storage.cdn.disable",
    title: "Disable bucket CDN domain",
    description: "Remove the CDN domain. Public links to it stop working.",
    kind: "delete",
    route: "DELETE /object-storage/{id}/domain",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.object-storage.cdn.purge-cache",
    title: "Purge bucket CDN cache",
    description: "Clear the CDN cache of a bucket.",
    kind: "replace",
    route: "POST /object-storage/{id}/cache/purge",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.object-storage.cors-policies.list",
    title: "List CORS policies",
    description: "List a bucket's CORS policies.",
    kind: "read",
    route: "GET /object-storage/{id}/cors-policies",
    path: { id },
    output: dataList(
      obj({
        id: str,
        methods: z.array(z.string()).nullish(),
        origins: z.array(z.string()).nullish(),
      })
    ),
  },
  {
    name: "sevalla.object-storage.cors-policies.create",
    title: "Create CORS policy",
    description: "Allow browsers on other origins to use a bucket.",
    kind: "create",
    route: "POST /object-storage/{id}/cors-policies",
    path: { id },
    body: corsBody,
    output: done,
  },
  {
    name: "sevalla.object-storage.cors-policies.update",
    title: "Update CORS policy",
    description: "Replace a CORS policy.",
    kind: "replace",
    route: "PATCH /object-storage/{id}/cors-policies/{cors_policy_id}",
    path: { id, cors_policy_id },
    body: corsBody,
    output: done,
  },
  {
    name: "sevalla.object-storage.cors-policies.delete",
    title: "Delete CORS policy",
    description: "Delete a CORS policy. Browsers relying on it are blocked.",
    kind: "delete",
    route: "DELETE /object-storage/{id}/cors-policies/{cors_policy_id}",
    path: { id, cors_policy_id },
    output: done,
  },
  {
    name: "sevalla.object-storage.objects.list",
    title: "List objects",
    description:
      "List objects in a bucket. Pass the returned cursor to get the next page.",
    kind: "read",
    route: "GET /object-storage/{id}/objects",
    path: { id },
    query: {
      prefix: z.string().optional().describe("Only keys starting with this."),
      delimiter: z
        .string()
        .optional()
        .describe('Group keys into folders, usually "/".'),
      cursor: z.string().optional().describe("Cursor from the previous page."),
      limit: z
        .int()
        .min(1)
        .max(200)
        .optional()
        .describe("Items per page, 1-200. Default 25."),
    },
    output: obj({
      data: z
        .array(
          obj({
            key: str,
            type: str,
            size: num,
            content_type: str,
            updated_at: str,
          })
        )
        .nullish(),
      cursor: str,
    }),
  },
  {
    name: "sevalla.object-storage.objects.delete",
    title: "Delete objects",
    description: "Permanently delete up to 1000 objects by key.",
    kind: "delete",
    route: "DELETE /object-storage/{id}/objects",
    path: { id },
    body: {
      keys: z.array(z.string()).min(1).max(1000).describe("Object keys."),
    },
    output: done,
  },
  {
    name: "sevalla.object-storage.rotate-credentials",
    title: "Rotate bucket credentials",
    description:
      "Issue new S3 access keys, returned only now. The old keys stop working at once unless old_keys_ttl_hours is set.",
    kind: "action",
    route: "POST /object-storage/{id}/rotate-credentials",
    path: { id },
    body: {
      old_keys_ttl_hours: z
        .int()
        .min(0)
        .max(168)
        .optional()
        .describe("Hours the old keys stay valid. Default 0."),
    },
    output: obj({
      access_key: str,
      secret_key: str,
      old_keys_expired_at: str,
      id: str,
      success: bool,
    }),
  },
];
