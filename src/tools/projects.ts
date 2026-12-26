/** Projects group applications, databases, pipelines and buckets. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import {
  done,
  obj,
  page,
  paging,
  projectId as id,
  search,
  str,
  uuid,
} from "./schemas.js";

const project = obj({
  id: str,
  name: str,
  display_name: str,
  created_at: str,
  services: z.array(obj({ id: str, display_name: str, type: str })).nullish(),
});

const displayName = z.string().min(1).max(64).describe("Project name.");
const serviceType = z
  .enum(["app", "database", "pipeline", "object-storage"])
  .describe("Kind of service.");

export const projectTools: ToolDefinition[] = [
  {
    name: "sevalla.projects.list",
    title: "List projects",
    description: "List projects.",
    kind: "read",
    route: "GET /projects",
    query: { ...paging, search },
    output: page(project),
  },
  {
    name: "sevalla.projects.get",
    title: "Get project",
    description: "Get a project and the services in it.",
    kind: "read",
    route: "GET /projects/{id}",
    path: { id },
    output: project,
  },
  {
    name: "sevalla.projects.create",
    title: "Create project",
    description: "Create an empty project.",
    kind: "create",
    route: "POST /projects",
    body: { display_name: displayName },
    output: project,
  },
  {
    name: "sevalla.projects.update",
    title: "Rename project",
    description: "Change a project's name.",
    kind: "replace",
    route: "PATCH /projects/{id}",
    path: { id },
    body: { display_name: displayName },
    output: project,
  },
  {
    name: "sevalla.projects.delete",
    title: "Delete project",
    description:
      "Permanently delete a project. Its services stay, but API key permissions scoped to it are removed.",
    kind: "delete",
    route: "DELETE /projects/{id}",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.projects.services.add",
    title: "Add service to project",
    description:
      "Move an application, database, pipeline or bucket into a project.",
    kind: "replace",
    route: "POST /projects/{id}/services",
    path: { id },
    body: { service_id: uuid("Service"), service_type: serviceType },
    output: done,
  },
  {
    name: "sevalla.projects.services.remove",
    title: "Remove service from project",
    description: "Take a service out of a project. The service is not deleted.",
    kind: "delete",
    route: "DELETE /projects/{id}/services/{service_id}",
    path: { id, service_id: uuid("Service") },
    query: { service_type: serviceType },
    output: done,
  },
];
