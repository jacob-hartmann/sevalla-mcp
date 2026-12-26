/** Application deployments, their logs and metrics, and generated Dockerfiles. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import {
  applicationId as id,
  buildMetrics,
  deploymentId as deployment_id,
  done,
  logEntries,
  logQuery,
  num,
  obj,
  page,
  paging,
  str,
  uuid,
} from "./schemas.js";

const deployment = obj({
  id: str,
  app_id: str,
  status: str,
  type: str,
  branch: str,
  commit_sha: str,
  commit_message: str,
  docker_image_url: str,
  started_at: str,
  finished_at: str,
  created_at: str,
});

const dockerfile = obj({
  id: str,
  version: num,
  source: str,
  dockerfile: str,
  dockerignore: str,
  language: str,
  created_at: str,
});

export const deploymentTools: ToolDefinition[] = [
  {
    name: "sevalla.deployments.list",
    title: "List deployments",
    description:
      "List an application's deployments, newest first, with status and commit.",
    kind: "read",
    route: "GET /applications/{id}/deployments",
    path: { id },
    query: paging,
    output: page(deployment),
  },
  {
    name: "sevalla.deployments.get",
    title: "Get deployment",
    description:
      "Get one deployment. Poll it to follow a deployment to success or failure.",
    kind: "read",
    route: "GET /applications/{id}/deployments/{deployment_id}",
    path: { id, deployment_id },
    output: deployment,
  },
  {
    name: "sevalla.deployments.start",
    title: "Start deployment",
    description:
      "Deploy an application, replacing the running version. Build time is billed. Returns at once: poll sevalla.deployments.get.",
    kind: "action",
    route: "POST /applications/{id}/deployments",
    path: { id },
    body: {
      branch: z
        .string()
        .optional()
        .describe("Branch to deploy. Default: the default branch."),
      commit_sha: z
        .string()
        .regex(/^[0-9a-f]{40}([0-9a-f]{24})?$/)
        .optional()
        .describe("Full commit SHA to deploy."),
      docker_image: z
        .string()
        .max(512)
        .optional()
        .describe("Image to deploy, for image apps."),
      is_restart: z
        .boolean()
        .optional()
        .describe("Restart the processes without building. Default false."),
      skip_build_cache: z
        .boolean()
        .optional()
        .describe("Build from scratch. Default false."),
    },
    output: deployment,
  },
  {
    name: "sevalla.deployments.cancel",
    title: "Cancel deployment",
    description: "Cancel a deployment that is still running.",
    kind: "replace",
    route: "POST /applications/{id}/deployments/{deployment_id}/cancel",
    path: { id, deployment_id },
    output: done,
  },
  {
    name: "sevalla.deployments.rollback",
    title: "Roll back deployment",
    description:
      "Redeploy the latest successful deployment of a different commit, replacing the running version. Fails if there is none.",
    kind: "action",
    route: "POST /applications/{id}/deployments/rollback",
    path: { id },
    output: deployment,
  },
  {
    name: "sevalla.applications.logs.deployment",
    title: "Get deployment logs",
    description:
      "Get build and rollout log lines of one deployment. Use it when one fails.",
    kind: "read",
    route: "GET /applications/{id}/deployments/{deployment_id}/logs",
    path: { id, deployment_id },
    query: logQuery,
    output: logEntries,
  },
  {
    name: "sevalla.deployments.build-metrics",
    title: "Get build metrics",
    description:
      "Get CPU, memory and network use of a build, and whether it ran out of memory.",
    kind: "read",
    route: "GET /applications/{id}/deployments/{deployment_id}/metrics",
    path: { id, deployment_id },
    output: buildMetrics,
  },
  {
    name: "sevalla.applications.dockerfiles.list",
    title: "List generated Dockerfiles",
    description:
      "List the Dockerfiles Sevalla generated or used for an application's builds.",
    kind: "read",
    route: "GET /applications/{id}/dockerfiles",
    path: { id },
    query: paging,
    output: page(dockerfile),
  },
  {
    name: "sevalla.applications.dockerfiles.get",
    title: "Get generated Dockerfile",
    description:
      "Get one Dockerfile version with the facts detected from the repository.",
    kind: "read",
    route: "GET /applications/{id}/dockerfiles/{dockerfile_id}",
    path: { id, dockerfile_id: uuid("Dockerfile") },
    output: dockerfile,
  },
];
