/** Credentials for pulling private Docker images. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import { done, obj, page, paging, str, uuid } from "./schemas.js";

const credential = obj({
  id: str,
  name: str,
  registry: str,
  username: str,
  created_at: str,
});
const id = uuid("Docker registry credential");
const name = z.string().min(1).max(255).describe("Name.");
const registry = z
  .enum([
    "gcr",
    "ecr",
    "dockerHub",
    "github",
    "gitlab",
    "digitalOcean",
    "custom",
  ])
  .describe("Registry provider.");
const username = z
  .string()
  .regex(/^(?=.{1,39}$)[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?$/)
  .describe("Registry user name.");
const secret = z
  .string()
  .min(8)
  .max(128)
  .describe("Password or access token. Secret.");

export const dockerRegistryTools: ToolDefinition[] = [
  {
    name: "sevalla.docker-registries.list",
    title: "List registry credentials",
    description:
      "List stored Docker registry credentials. Secrets are not returned.",
    kind: "read",
    route: "GET /docker-registries",
    query: paging,
    output: page(credential),
  },
  {
    name: "sevalla.docker-registries.get",
    title: "Get registry credential",
    description:
      "Get one Docker registry credential. The secret is not returned.",
    kind: "read",
    route: "GET /docker-registries/{id}",
    path: { id },
    output: credential,
  },
  {
    name: "sevalla.docker-registries.create",
    title: "Create registry credential",
    description: "Store a login for pulling private images.",
    kind: "create",
    route: "POST /docker-registries",
    body: { name, registry: registry.optional(), username, secret },
    output: credential,
  },
  {
    name: "sevalla.docker-registries.update",
    title: "Update registry credential",
    description:
      "Overwrite a stored login. Applications using it pull with the new one.",
    kind: "replace",
    route: "PATCH /docker-registries/{id}",
    path: { id },
    body: {
      name: name.optional(),
      registry: registry.optional(),
      username: username.optional(),
      secret: secret.optional(),
    },
    output: credential,
  },
  {
    name: "sevalla.docker-registries.delete",
    title: "Delete registry credential",
    description: "Delete a stored login. Deployments that need it will fail.",
    kind: "delete",
    route: "DELETE /docker-registries/{id}",
    path: { id },
    output: done,
  },
];
