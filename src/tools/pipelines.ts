/** Pipelines: stages, promotion and preview apps. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import {
  applicationId,
  done,
  items,
  jobStartPolicy,
  num,
  obj,
  page,
  paging,
  pipelineId as id,
  port,
  probeShape,
  projectFilter,
  scalingStrategy,
  search,
  str,
  uuid,
} from "./schemas.js";

const stage = obj({
  id: str,
  display_name: str,
  type: str,
  order: num,
  branch: str,
});

const pipeline = obj({
  id: str,
  display_name: str,
  type: str,
  project_id: str,
  stages: z.array(stage).nullish(),
  created_at: str,
});

const stage_id = uuid("Stage");
const displayName = z.string().min(1).max(255).describe("Name.");
const type = z.enum(["trunk", "branch"]).describe("Branching model.");

const probe = z.object({
  ...probeShape,
  tcpSocket: z
    .object({
      host: z.string().max(253).nullable().optional().describe("Address."),
      port: port.describe("Port."),
    })
    .nullable()
    .optional()
    .describe("TCP check."),
});

const previewProcess = z.object({
  display_name: displayName,
  type: z.enum(["web", "worker", "cron", "job"]).describe("Process type."),
  resource_type_id: z.string().describe("Instance size ID."),
  scaling_strategy: scalingStrategy,
  entrypoint: z.string().max(1024).optional().describe("Start command."),
  port: port.optional().describe("Listening port."),
  schedule: z.string().max(100).optional().describe("Cron expression."),
  job_start_policy: jobStartPolicy.optional(),
  liveness_probe: probe.optional().describe("Liveness check."),
  readiness_probe: probe.optional().describe("Readiness check."),
  disk: z
    .object({
      resource_type_id: z.string().min(1).describe("Disk size ID."),
      mount_path: z.string().describe("Mount directory."),
    })
    .optional()
    .describe("Persistent disk."),
  tcp_proxies: z
    .array(
      z.object({
        port: port.describe("Process port."),
        is_public: z
          .boolean()
          .optional()
          .describe("Expose publicly. Default false."),
      })
    )
    .optional()
    .describe("TCP endpoints."),
});

const previewApp = z
  .object({
    cluster_id: uuid("Cluster"),
    hibernation_enabled: z.boolean().optional().describe("Sleep when idle."),
    hibernate_after_seconds: z
      .int()
      .min(1)
      .max(604_800)
      .optional()
      .describe("Idle seconds."),
    build_type: z
      .enum(["ingot", "dockerfile", "railpack", "pack", "nixpacks"])
      .optional()
      .describe("Builder."),
    build_path: z.string().optional().describe("Directory to build from."),
    dockerfile_path: z.string().optional().describe("Dockerfile path."),
    docker_context: z.string().optional().describe("Docker build context."),
    processes: z
      .array(previewProcess)
      .min(1)
      .describe("Processes of each preview app."),
    environment_variables: z
      .array(
        z.object({
          key: z
            .string()
            .min(1)
            .max(255)
            .regex(/^[-._:a-zA-Z0-9]+$/)
            .describe("Name."),
          value: z.string().max(32_768).describe("Value."),
          is_runtime: z.boolean().optional().describe("Available at run time."),
          is_buildtime: z
            .boolean()
            .optional()
            .describe("Available during builds."),
          is_secret: z.boolean().optional().describe("Hide on later reads."),
        })
      )
      .optional()
      .describe("Variables of each preview app."),
  })
  .describe(
    "Settings every preview app is created from. Replaces the whole stored setup."
  );

const previewSettings = {
  repo_url: z.url().optional().describe("Git repository to connect."),
  auto_create_app: z
    .boolean()
    .optional()
    .describe("Create a preview app per pull request."),
  delete_stale_apps: z
    .boolean()
    .optional()
    .describe("Delete preview apps that go unused."),
  stale_app_days: z
    .int()
    .min(1)
    .max(365)
    .optional()
    .describe("Days before an app is stale."),
  preview_app: previewApp.optional(),
};

export const pipelineTools: ToolDefinition[] = [
  {
    name: "sevalla.pipelines.list",
    title: "List pipelines",
    description: "List deployment pipelines.",
    kind: "read",
    route: "GET /pipelines",
    query: {
      ...paging,
      type: type.optional(),
      project_id: projectFilter,
      search,
    },
    output: page(pipeline),
  },
  {
    name: "sevalla.pipelines.get",
    title: "Get pipeline",
    description: "Get a pipeline with its stages in order.",
    kind: "read",
    route: "GET /pipelines/{id}",
    path: { id },
    output: pipeline,
  },
  {
    name: "sevalla.pipelines.create",
    title: "Create pipeline",
    description: "Create a pipeline to promote builds through stages.",
    kind: "create",
    route: "POST /pipelines",
    body: {
      display_name: displayName,
      type,
      project_id: uuid("Project").optional(),
    },
    output: pipeline,
  },
  {
    name: "sevalla.pipelines.update",
    title: "Update pipeline",
    description:
      "Rename a pipeline, change its type or project, or reorder stages.",
    kind: "replace",
    route: "PATCH /pipelines/{id}",
    path: { id },
    body: {
      display_name: displayName.optional(),
      type: type.optional(),
      stage_order: z
        .array(
          z.object({
            stage_id,
            order: z.int().min(0).max(50).describe("New position."),
          })
        )
        .optional()
        .describe("New stage positions."),
      project_id: uuid("Project")
        .nullable()
        .optional()
        .describe("Project, or null for none."),
    },
    output: pipeline,
  },
  {
    name: "sevalla.pipelines.delete",
    title: "Delete pipeline",
    description:
      "Permanently delete a pipeline and its stages. Applications stay, but preview apps are deleted.",
    kind: "delete",
    route: "DELETE /pipelines/{id}",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.pipelines.promote",
    title: "Promote application",
    description:
      "Deploy the source application's latest successful build to target applications without rebuilding, replacing what they run.",
    kind: "action",
    route: "POST /pipelines/{id}/promote",
    path: { id },
    body: {
      source_app_id: applicationId.describe("Application to promote from."),
      target_app_ids: z
        .array(z.uuid())
        .min(1)
        .describe("Application IDs to deploy to."),
    },
    output: items(obj({ target_app_id: str, deployment_id: str })),
  },
  {
    name: "sevalla.pipelines.stages.create",
    title: "Add pipeline stage",
    description: "Insert a stage into a pipeline, shifting later stages.",
    kind: "create",
    route: "POST /pipelines/{id}/stages",
    path: { id },
    body: {
      display_name: displayName,
      insert_before: z
        .int()
        .min(0)
        .max(50)
        .describe("Position to insert at, from 0."),
      branch: z
        .string()
        .nullable()
        .optional()
        .describe("Branch, for branch pipelines."),
    },
    output: stage,
  },
  {
    name: "sevalla.pipelines.stages.delete",
    title: "Delete pipeline stage",
    description: "Delete a stage. Its applications are unlinked, not deleted.",
    kind: "delete",
    route: "DELETE /pipelines/{id}/stages/{stage_id}",
    path: { id, stage_id },
    output: done,
  },
  {
    name: "sevalla.pipelines.stages.add-application",
    title: "Add application to stage",
    description: "Put an application into a pipeline stage.",
    kind: "ensure",
    route: "POST /pipelines/{id}/stages/{stage_id}/apps",
    path: { id, stage_id },
    body: { app_id: applicationId },
    output: done,
  },
  {
    name: "sevalla.pipelines.stages.remove-application",
    title: "Remove application from stage",
    description:
      "Take an application out of a stage. The application is not deleted.",
    kind: "delete",
    route: "DELETE /pipelines/{id}/stages/{stage_id}/apps/{app_id}",
    path: { id, stage_id, app_id: applicationId },
    output: done,
  },
  {
    name: "sevalla.pipelines.enable-preview",
    title: "Enable preview apps",
    description:
      "Let a pipeline create temporary applications for pull requests. Preview apps are billed.",
    kind: "ensure",
    route: "POST /pipelines/{id}/preview/enable",
    path: { id },
    body: previewSettings,
    output: done,
  },
  {
    name: "sevalla.pipelines.disable-preview",
    title: "Disable preview apps",
    description: "Turn off preview apps for a pipeline.",
    kind: "replace",
    route: "POST /pipelines/{id}/preview/disable",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.pipelines.preview.update",
    title: "Update preview settings",
    description:
      "Change preview app settings. Omitted fields stay, but preview_app replaces the whole stored setup.",
    kind: "replace",
    route: "PUT /pipelines/{id}/preview",
    path: { id },
    body: previewSettings,
    output: done,
  },
  {
    name: "sevalla.pipelines.preview.create-app",
    title: "Create preview app",
    description: "Create a preview application for a branch. It is billed.",
    kind: "create",
    route: "POST /pipelines/{id}/preview/apps",
    path: { id },
    body: {
      branch: z.string().min(1).describe("Branch to deploy."),
      pull_request_number: z
        .int()
        .min(1)
        .optional()
        .describe("Pull request it belongs to."),
    },
    output: obj({ id: str, display_name: str }),
  },
];
