/** API keys, their permissions and roles. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import { bool, done, items, obj, page, paging, str, uuid } from "./schemas.js";

const apiKey = obj({
  id: str,
  name: str,
  is_enabled: bool,
  source: str,
  masked_token: str,
  capabilities: z.array(obj({ permission: str, resource_id: str })).nullish(),
  roles: z.array(obj({ id: str, name: str })).nullish(),
  last_used_at: str,
  expired_at: str,
  created_at: str,
});

const id = uuid("API key");
const name = z.string().min(1).max(255).describe("Name.");
const access = {
  role_ids: z
    .array(z.uuid())
    .optional()
    .describe("Role IDs from sevalla.api-keys.roles."),
  capabilities: z
    .array(
      z.object({
        permission: z
          .string()
          .min(1)
          .describe("Permission from sevalla.api-keys.permissions."),
        resource_id: z.string().optional().describe("Limit to one resource."),
      })
    )
    .optional()
    .describe("Individual permissions."),
};

export const apiKeyTools: ToolDefinition[] = [
  {
    name: "sevalla.api-keys.list",
    title: "List API keys",
    description: "List API keys, masked, with last use and expiry.",
    kind: "read",
    route: "GET /api-keys",
    query: paging,
    output: page(apiKey),
  },
  {
    name: "sevalla.api-keys.get",
    title: "Get API key",
    description: "Get one API key with its roles and permissions.",
    kind: "read",
    route: "GET /api-keys/{id}",
    path: { id },
    output: apiKey,
  },
  {
    name: "sevalla.api-keys.me",
    title: "Get current API key",
    description:
      "Show the key this server uses and its permissions. Use it to explain a 403.",
    kind: "read",
    route: "GET /api-keys/me",
    output: apiKey,
  },
  {
    name: "sevalla.api-keys.create",
    title: "Create API key",
    description:
      "Create an API key. Give role_ids or capabilities. The token is a secret and is shown only in this result.",
    kind: "create",
    route: "POST /api-keys",
    body: {
      name,
      ...access,
      expired_at: z.iso
        .datetime({ offset: true })
        .optional()
        .describe("Expiry time."),
    },
    output: obj({ id: str, name: str, token: str }),
  },
  {
    name: "sevalla.api-keys.update",
    title: "Update API key",
    description:
      "Rename a key or replace its roles and permissions. A key cannot change itself.",
    kind: "replace",
    route: "PATCH /api-keys/{id}",
    path: { id },
    body: { name: name.optional(), ...access },
    output: apiKey,
  },
  {
    name: "sevalla.api-keys.delete",
    title: "Delete API key",
    description:
      "Permanently revoke an API key. Anything using it loses access.",
    kind: "delete",
    route: "DELETE /api-keys/{id}",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.api-keys.toggle",
    title: "Toggle API key",
    description: "Enable or disable an API key. A disabled key is rejected.",
    kind: "action",
    route: "POST /api-keys/{id}/toggle",
    path: { id },
    output: obj({ message: str, is_enabled: bool }),
  },
  {
    name: "sevalla.api-keys.rotate",
    title: "Rotate API key",
    description:
      "Issue a new token, shown only in this result. The old one stops at once unless old_token_ttl_hours is set.",
    kind: "action",
    route: "POST /api-keys/{id}/rotate",
    path: { id },
    body: {
      old_token_ttl_hours: z
        .int()
        .min(0)
        .max(168)
        .optional()
        .describe("Hours the old token stays valid. Default 0."),
    },
    output: obj({ token: str, name: str }),
  },
  {
    name: "sevalla.api-keys.permissions",
    title: "List API key permissions",
    description: "List permissions that can be granted to API keys.",
    kind: "read",
    route: "GET /resources/rbac/api-key-permissions",
    output: items(
      obj({ id: str, name: str, resource: str, action: str, description: str })
    ),
  },
  {
    name: "sevalla.api-keys.roles",
    title: "List API key roles",
    description: "List predefined sets of permissions for API keys.",
    kind: "read",
    route: "GET /resources/rbac/api-key-roles",
    output: items(obj({ id: str, name: str, description: str })),
  },
];
