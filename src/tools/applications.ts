/** Applications: lifecycle, settings, maintenance mode, deploy hook and repository. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import {
  applicationId as id,
  bool,
  codeQuery,
  done,
  filePath,
  num,
  obj,
  page,
  paging,
  projectFilter,
  repository,
  repositoryFile,
  repositoryMatches,
  repositoryPathQuery,
  repositoryQuery,
  repositoryTree,
  search,
  str,
  uuid,
} from "./schemas.js";

const application = obj({
  id: str,
  name: str,
  display_name: str,
  status: str,
  type: str,
  source: str,
  is_suspended: bool,
  cluster_id: str,
  project_id: str,
  repo_url: str,
  default_branch: str,
  docker_image: str,
  build_type: str,
  auto_deploy: bool,
  hibernation_enabled: bool,
  hibernate_after_seconds: num,
  created_at: str,
  updated_at: str,
});

const source = z
  .enum(["privateGit", "publicGit", "dockerImage"])
  .describe("Where the code comes from.");
const gitType = z.enum(["github", "bitbucket", "gitlab"]).describe("Git host.");

const displayName = z
  .string()
  .min(2)
  .max(64)
  .describe("Name shown in the dashboard.");

const hook = obj({ url: str });

export const applicationTools: ToolDefinition[] = [
  {
    name: "sevalla.applications.list",
    title: "List applications",
    description:
      "List applications with their status. Use it to find application IDs.",
    kind: "read",
    route: "GET /applications",
    query: {
      ...paging,
      status: z
        .enum([
          "deploymentInProgress",
          "deploymentFailed",
          "deploymentSuccess",
          "deleting",
          "appDeletionFailed",
          "deploymentCancelled",
        ])
        .optional()
        .describe("Only applications in this state."),
      source: z
        .enum(["privateGit", "publicGit", "dockerImage", "app"])
        .optional()
        .describe("Only applications with this source."),
      project_id: projectFilter,
      search,
    },
    output: page(application),
  },
  {
    name: "sevalla.applications.get",
    title: "Get application",
    description:
      "Get one application with its build, source, CDN and suspension settings.",
    kind: "read",
    route: "GET /applications/{id}",
    path: { id },
    output: application,
  },
  {
    name: "sevalla.applications.create",
    title: "Create application",
    description:
      "Create an application from a Git repository or Docker image. Its processes are billed once running. It does not deploy: call sevalla.deployments.start next.",
    kind: "create",
    route: "POST /applications",
    body: {
      display_name: displayName,
      cluster_id: uuid("Cluster").describe(
        "Cluster ID from sevalla.resources.clusters."
      ),
      source,
      project_id: uuid("Project").optional(),
      git_type: gitType.optional(),
      repo_url: z
        .string()
        .optional()
        .describe("Repository URL, for Git sources."),
      default_branch: z
        .string()
        .optional()
        .describe("Branch to deploy, for Git sources."),
      docker_image: z
        .string()
        .max(512)
        .optional()
        .describe("Image reference, for dockerImage."),
      docker_registry_credential_id: uuid("Docker registry credential")
        .optional()
        .describe(
          "Credential ID from sevalla.docker-registries.list, for private images."
        ),
    },
    output: application,
  },
  {
    name: "sevalla.applications.update",
    title: "Update application",
    description:
      "Change application settings, overwriting the given fields. Build and source changes apply on the next deployment.",
    kind: "replace",
    route: "PATCH /applications/{id}",
    path: { id },
    body: {
      display_name: z
        .string()
        .min(1)
        .max(64)
        .optional()
        .describe("Name shown in the dashboard."),
      auto_deploy: z
        .boolean()
        .optional()
        .describe("Deploy on every push to the default branch."),
      default_branch: z
        .string()
        .min(1)
        .optional()
        .describe("Branch to deploy."),
      hibernation_enabled: z.boolean().optional().describe("Sleep when idle."),
      hibernate_after_seconds: z
        .int()
        .min(1)
        .max(604_800)
        .optional()
        .describe("Idle seconds before hibernating."),
      build_type: z
        .enum(["ingot", "dockerfile", "railpack", "pack", "nixpacks"])
        .optional()
        .describe("Builder. nixpacks is retired."),
      build_path: z.string().optional().describe("Directory to build from."),
      dockerfile_path: z
        .string()
        .optional()
        .describe("Dockerfile path, for dockerfile builds."),
      docker_context: z
        .string()
        .optional()
        .describe("Docker build context directory."),
      build_cache_enabled: z
        .boolean()
        .optional()
        .describe("Reuse the build cache."),
      git_lfs_enabled: z.boolean().optional().describe("Fetch Git LFS files."),
      docker_registry_credential_id: uuid(
        "Docker registry credential"
      ).optional(),
      pack_builder: z
        .enum(["heroku/builder:22", "heroku/builder:24"])
        .optional()
        .describe("Buildpack builder image, for pack builds."),
      nixpacks_version: z
        .enum(["1.29", "1.39", "1.41"])
        .optional()
        .describe("Nixpacks version, for nixpacks builds."),
      buildpacks: z
        .array(
          z.object({
            order: z.int().min(0).max(20).describe("Run order."),
            source: z
              .string()
              .max(500)
              .regex(/^[a-zA-Z0-9][-a-zA-Z0-9._/:@+=?&%~]*$/)
              .describe("Buildpack name or URL."),
          })
        )
        .optional()
        .describe("Buildpacks for pack builds. Replaces the list."),
      allow_deploy_paths: z
        .array(z.string())
        .optional()
        .describe("Only changes to these paths trigger auto-deploy."),
      ignore_deploy_paths: z
        .array(z.string())
        .optional()
        .describe("Changes to these paths do not trigger auto-deploy."),
      source: source.optional(),
      git_type: gitType.optional(),
      repo_url: z.string().optional().describe("Repository URL."),
      docker_image: z.string().max(512).optional().describe("Image reference."),
    },
    output: application,
  },
  {
    name: "sevalla.applications.delete",
    title: "Delete application",
    description:
      "Permanently delete an application with its processes, domains and deployments. Irreversible, and refused while a deployment is running.",
    kind: "delete",
    route: "DELETE /applications/{id}",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.applications.activate",
    title: "Activate application",
    description:
      "Resume a suspended application. Runs asynchronously and billing for its processes resumes.",
    kind: "ensure",
    route: "POST /applications/{id}/activate",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.applications.suspend",
    title: "Suspend application",
    description:
      "Stop all processes of an application, taking it offline until activated. Runs asynchronously.",
    kind: "replace",
    route: "POST /applications/{id}/suspend",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.applications.clone",
    title: "Clone application",
    description:
      "Create a new application with the settings of an existing one. It is billed.",
    kind: "create",
    route: "POST /applications/{id}/clone",
    path: { id },
    body: {
      display_name: displayName,
      cluster_id: uuid("Cluster")
        .optional()
        .describe("Target cluster. Default: same cluster."),
    },
    output: application,
  },
  {
    name: "sevalla.applications.maintenance-mode.get",
    title: "Get maintenance mode",
    description:
      "Check whether an application is showing its maintenance page.",
    kind: "read",
    route: "GET /applications/{id}/maintenance-mode",
    path: { id },
    output: obj({ is_enabled: bool, page_url: str }),
  },
  {
    name: "sevalla.applications.maintenance-mode.update",
    title: "Set maintenance mode",
    description:
      "Turn the maintenance page on or off. While on, visitors do not reach the application.",
    kind: "replace",
    route: "PUT /applications/{id}/maintenance-mode",
    path: { id },
    body: {
      is_enabled: z.boolean().describe("true to show the maintenance page."),
      page_url: z
        .string()
        .max(2048)
        .nullable()
        .optional()
        .describe("Custom page URL."),
    },
    output: obj({ is_enabled: bool, page_url: str }),
  },
  {
    name: "sevalla.applications.deployment-hook.get",
    title: "Get deployment hook",
    description:
      "Get the deploy hook URL. The URL is a secret: anyone with it can deploy.",
    kind: "read",
    route: "GET /applications/{id}/deployment-hook",
    path: { id },
    output: hook,
  },
  {
    name: "sevalla.applications.deployment-hook.enable",
    title: "Enable deployment hook",
    description:
      "Create a deploy hook URL. The URL is a secret: anyone with it can deploy.",
    kind: "ensure",
    route: "POST /applications/{id}/deployment-hook",
    path: { id },
    output: hook,
  },
  {
    name: "sevalla.applications.deployment-hook.regenerate",
    title: "Regenerate deployment hook",
    description: "Replace the deploy hook URL. The old URL stops working.",
    kind: "action",
    route: "PUT /applications/{id}/deployment-hook",
    path: { id },
    output: hook,
  },
  {
    name: "sevalla.applications.deployment-hook.disable",
    title: "Disable deployment hook",
    description:
      "Delete the deploy hook. Callers of the old URL can no longer deploy.",
    kind: "delete",
    route: "DELETE /applications/{id}/deployment-hook",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.applications.repository.get",
    title: "Get application repository",
    description:
      "Get the connected repository, default branch and deployed commit.",
    kind: "read",
    route: "GET /applications/{id}/repository",
    path: { id },
    output: repository,
  },
  {
    name: "sevalla.applications.repository.tree",
    title: "List repository files",
    description:
      "List files in the application's repository. Without ref it reads the deployed commit.",
    kind: "read",
    route: "GET /applications/{id}/repository/tree",
    path: { id },
    query: { ...repositoryQuery, ...repositoryPathQuery },
    output: repositoryTree,
  },
  {
    name: "sevalla.applications.repository.read-file",
    title: "Read repository file",
    description:
      "Read one file from the application's repository. Large files are truncated.",
    kind: "read",
    route: "GET /applications/{id}/repository/contents",
    path: { id },
    query: { path: filePath, ...repositoryQuery },
    output: repositoryFile,
  },
  {
    name: "sevalla.applications.repository.search",
    title: "Search repository code",
    description: "Search file contents in the application's repository.",
    kind: "read",
    route: "GET /applications/{id}/repository/search",
    path: { id },
    query: { query: codeQuery },
    output: repositoryMatches,
  },
];

export { application };
