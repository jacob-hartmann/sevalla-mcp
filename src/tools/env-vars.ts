/** Environment variables: per application, per static site, and company-wide. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import {
  applicationId,
  bool,
  done,
  obj,
  page,
  paging,
  siteId,
  str,
  uuid,
} from "./schemas.js";

const envVar = obj({
  id: str,
  key: str,
  value: str,
  is_runtime: bool,
  is_buildtime: bool,
  is_secret: bool,
  is_production: bool,
  is_preview: bool,
  branch: str,
});

const env_var_id = uuid("Environment variable");

const key = z
  .string()
  .min(1)
  .max(255)
  .regex(/^[-._:a-zA-Z0-9]+$/)
  .describe("Variable name.");
const value = z.string().max(32_768).describe("Variable value.");

const flags = {
  is_runtime: z
    .boolean()
    .optional()
    .describe("Available to running processes. Default true."),
  is_buildtime: z
    .boolean()
    .optional()
    .describe("Available during builds. Default true."),
  is_secret: z
    .boolean()
    .optional()
    .describe("Hide the value from later reads. Default false."),
};

const siteScope = {
  is_production: z.boolean().optional().describe("Use in production builds."),
  is_preview: z.boolean().optional().describe("Use in preview builds."),
};

const readNote =
  "Values are returned, so treat the result as sensitive. Secret values read as null.";
const applyNote = "Deploy to apply it.";

export const envVarTools: ToolDefinition[] = [
  {
    name: "sevalla.applications.env-vars.list",
    title: "List environment variables",
    description: `List an application's environment variables. ${readNote}`,
    kind: "read",
    route: "GET /applications/{id}/env-vars",
    path: { id: applicationId },
    query: paging,
    output: page(envVar),
  },
  {
    name: "sevalla.applications.env-vars.create",
    title: "Create environment variable",
    description: `Add an environment variable to an application. ${applyNote}`,
    kind: "create",
    route: "POST /applications/{id}/env-vars",
    path: { id: applicationId },
    body: { key, value, ...flags },
    output: envVar,
  },
  {
    name: "sevalla.applications.env-vars.update",
    title: "Update environment variable",
    description: `Overwrite fields of an application's environment variable. ${applyNote}`,
    kind: "replace",
    route: "PUT /applications/{id}/env-vars/{env_var_id}",
    path: { id: applicationId, env_var_id },
    body: { key: key.optional(), value: value.optional(), ...flags },
    output: envVar,
  },
  {
    name: "sevalla.applications.env-vars.delete",
    title: "Delete environment variable",
    description:
      "Delete an application's environment variable. The value cannot be recovered.",
    kind: "delete",
    route: "DELETE /applications/{id}/env-vars/{env_var_id}",
    path: { id: applicationId, env_var_id },
    output: done,
  },
  {
    name: "sevalla.static-sites.env-vars.list",
    title: "List static site variables",
    description: `List a static site's build environment variables. ${readNote}`,
    kind: "read",
    route: "GET /static-sites/{id}/env-vars",
    path: { id: siteId },
    query: paging,
    output: page(envVar),
  },
  {
    name: "sevalla.static-sites.env-vars.create",
    title: "Create static site variable",
    description: `Add a build environment variable to a static site. ${applyNote}`,
    kind: "create",
    route: "POST /static-sites/{id}/env-vars",
    path: { id: siteId },
    body: {
      key,
      value,
      ...siteScope,
      branch: z
        .string()
        .optional()
        .describe("Only use it for this preview branch."),
    },
    output: envVar,
  },
  {
    name: "sevalla.static-sites.env-vars.update",
    title: "Update static site variable",
    description: `Overwrite fields of a static site's environment variable. ${applyNote}`,
    kind: "replace",
    route: "PUT /static-sites/{id}/env-vars/{env_var_id}",
    path: { id: siteId, env_var_id },
    body: {
      key: key.optional(),
      value: value.optional(),
      ...siteScope,
      branch: z
        .string()
        .nullable()
        .optional()
        .describe("Preview branch, or null for all."),
    },
    output: envVar,
  },
  {
    name: "sevalla.static-sites.env-vars.delete",
    title: "Delete static site variable",
    description:
      "Delete a static site's environment variable. The value cannot be recovered.",
    kind: "delete",
    route: "DELETE /static-sites/{id}/env-vars/{env_var_id}",
    path: { id: siteId, env_var_id },
    output: done,
  },
  {
    name: "sevalla.global-env-vars.list",
    title: "List global variables",
    description: `List company-wide environment variables shared by applications. ${readNote}`,
    kind: "read",
    route: "GET /applications/global-env-vars",
    query: paging,
    output: page(envVar),
  },
  {
    name: "sevalla.global-env-vars.create",
    title: "Create global variable",
    description: `Add an environment variable shared by all applications. ${applyNote}`,
    kind: "create",
    route: "POST /applications/global-env-vars",
    body: { key, value, ...flags },
    output: envVar,
  },
  {
    name: "sevalla.global-env-vars.update",
    title: "Update global variable",
    description: `Overwrite fields of a shared variable. It affects every application. ${applyNote}`,
    kind: "replace",
    route: "PUT /applications/global-env-vars/{id}",
    path: { id: env_var_id },
    body: { key: key.optional(), value: value.optional(), ...flags },
    output: envVar,
  },
  {
    name: "sevalla.global-env-vars.delete",
    title: "Delete global variable",
    description:
      "Delete a shared variable from every application. The value cannot be recovered.",
    kind: "delete",
    route: "DELETE /applications/global-env-vars/{id}",
    path: { id: env_var_id },
    output: done,
  },
];
