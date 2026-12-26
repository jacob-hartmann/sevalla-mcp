/** Static sites: settings, deployments, edge options and repository. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import {
  bool,
  buildMetrics,
  codeQuery,
  deploymentId as deployment_id,
  done,
  filePath,
  logEntries,
  logQuery,
  obj,
  orNull,
  page,
  paging,
  repository,
  repositoryFile,
  repositoryMatches,
  repositoryPathQuery,
  repositoryQuery,
  repositoryTree,
  siteId as id,
  str,
  toggled,
  uuid,
} from "./schemas.js";

const site = obj({
  id: str,
  name: str,
  display_name: str,
  status: str,
  source: str,
  repo_url: str,
  default_branch: str,
  hostname: str,
  auto_deploy: bool,
  is_preview_enabled: bool,
  build_command: str,
  published_directory: str,
  node_version: str,
  project_id: str,
  created_at: str,
  updated_at: str,
});

const deployment = obj({
  id: str,
  static_site_id: str,
  status: str,
  branch: str,
  commit_sha: str,
  commit_message: str,
  is_preview: bool,
  build_error: str,
  started_at: str,
  finished_at: str,
  created_at: str,
});

const source = z
  .enum(["privateGit", "publicGit"])
  .describe("Repository visibility.");
const gitType = z.enum(["github", "bitbucket", "gitlab"]).describe("Git host.");
const nodeVersion = z
  .enum(["16", "18", "20", "22", "lts", "latest"])
  .describe("Node.js version for the build.");

const buildSettings = {
  auto_deploy: z.boolean().optional().describe("Deploy on every push."),
  is_preview_enabled: z
    .boolean()
    .optional()
    .describe("Build preview deployments."),
  allow_deploy_paths: z
    .array(z.string())
    .optional()
    .describe("Only changes to these paths trigger auto-deploy."),
  ignore_deploy_paths: z
    .array(z.string())
    .optional()
    .describe("Changes to these paths do not trigger auto-deploy."),
};

const installCommand = z
  .string()
  .describe("Command that installs dependencies.");
const buildCommand = z.string().describe("Command that builds the site.");
const publishedDirectory = z
  .string()
  .describe("Directory with the built files.");
const rootDirectory = z.string().describe("Directory to build from.");

export const staticSiteTools: ToolDefinition[] = [
  {
    name: "sevalla.static-sites.list",
    title: "List static sites",
    description:
      "List static sites with their status. Use it to find site IDs.",
    kind: "read",
    route: "GET /static-sites",
    query: paging,
    output: page(site),
  },
  {
    name: "sevalla.static-sites.get",
    title: "Get static site",
    description: "Get one static site with its hostname and build settings.",
    kind: "read",
    route: "GET /static-sites/{id}",
    path: { id },
    output: site,
  },
  {
    name: "sevalla.static-sites.create",
    title: "Create static site",
    description:
      "Create a static site from a Git repository. Build time and bandwidth can be billed. Follow it with sevalla.static-sites.deployments.list.",
    kind: "create",
    route: "POST /static-sites",
    body: {
      display_name: z
        .string()
        .min(2)
        .max(64)
        .describe("Name shown in the dashboard."),
      repo_url: z.string().max(2048).describe("Repository URL."),
      default_branch: z.string().min(1).max(255).describe("Branch to deploy."),
      source: source.optional(),
      git_type: gitType.optional(),
      install_command: installCommand.max(1024).optional(),
      build_command: buildCommand.max(1024).optional(),
      published_directory: publishedDirectory.max(500).optional(),
      root_directory: rootDirectory.max(500).optional(),
      node_version: nodeVersion.optional(),
      index_file: z.string().max(255).optional().describe("Index file name."),
      error_file: z
        .string()
        .max(255)
        .optional()
        .describe("Error page file name."),
      project_id: uuid("Project").optional(),
      ...buildSettings,
    },
    output: site,
  },
  {
    name: "sevalla.static-sites.update",
    title: "Update static site",
    description:
      "Change static site settings, overwriting the given fields. Build changes apply on the next deployment.",
    kind: "replace",
    route: "PATCH /static-sites/{id}",
    path: { id },
    body: {
      display_name: z
        .string()
        .min(1)
        .max(64)
        .optional()
        .describe("Name shown in the dashboard."),
      default_branch: z
        .string()
        .min(1)
        .optional()
        .describe("Branch to deploy."),
      source: source.optional(),
      git_type: orNull(gitType),
      repo_url: z.string().min(1).optional().describe("Repository URL."),
      install_command: orNull(installCommand),
      build_command: orNull(buildCommand),
      published_directory: orNull(publishedDirectory),
      root_directory: orNull(rootDirectory),
      node_version: orNull(nodeVersion),
      index_file: z.string().min(1).optional().describe("Index file name."),
      error_file: z
        .string()
        .nullable()
        .optional()
        .describe("Error page file name."),
      git_lfs_enabled: z.boolean().optional().describe("Fetch Git LFS files."),
      ...buildSettings,
    },
    output: site,
  },
  {
    name: "sevalla.static-sites.delete",
    title: "Delete static site",
    description:
      "Permanently delete a static site with its domains and deployments. Irreversible.",
    kind: "delete",
    route: "DELETE /static-sites/{id}",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.static-sites.deploy",
    title: "Deploy static site",
    description:
      "Build and publish a static site, replacing the live version. With deployment_id it rolls back to that deployment. Asynchronous.",
    kind: "action",
    route: "POST /static-sites/{id}/deployments",
    path: { id },
    body: {
      branch: z
        .string()
        .optional()
        .describe("Branch to deploy. Default: the default branch."),
      deployment_id: uuid("Earlier deployment")
        .optional()
        .describe("Deployment to roll back to."),
    },
    output: deployment,
  },
  {
    name: "sevalla.static-sites.deployments.list",
    title: "List static site deployments",
    description: "List a static site's deployments with status and commit.",
    kind: "read",
    route: "GET /static-sites/{id}/deployments",
    path: { id },
    query: paging,
    output: page(deployment),
  },
  {
    name: "sevalla.static-sites.get-deployment",
    title: "Get static site deployment",
    description:
      "Get one deployment. Poll it to follow a build to success or failure.",
    kind: "read",
    route: "GET /static-sites/{id}/deployments/{deployment_id}",
    path: { id, deployment_id },
    output: deployment,
  },
  {
    name: "sevalla.static-sites.deployments.cancel",
    title: "Cancel static deployment",
    description: "Cancel a static site deployment that is still running.",
    kind: "replace",
    route: "POST /static-sites/{id}/deployments/{deployment_id}/cancel",
    path: { id, deployment_id },
    output: done,
  },
  {
    name: "sevalla.static-sites.deployments.logs",
    title: "Get static build logs",
    description:
      "Get build log lines of one static site deployment. Use it when a build fails.",
    kind: "read",
    route: "GET /static-sites/{id}/deployments/{deployment_id}/logs",
    path: { id, deployment_id },
    query: logQuery,
    output: logEntries,
  },
  {
    name: "sevalla.static-sites.deployments.build-metrics",
    title: "Get static build metrics",
    description:
      "Get CPU, memory and network use of a build, and whether it ran out of memory.",
    kind: "read",
    route: "GET /static-sites/{id}/deployments/{deployment_id}/metrics",
    path: { id, deployment_id },
    output: buildMetrics,
  },
  {
    name: "sevalla.static-sites.purge-cache",
    title: "Purge static site cache",
    description: "Clear a static site's edge cache.",
    kind: "replace",
    route: "POST /static-sites/{id}/purge-cache",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.static-sites.toggle-pretty-url",
    title: "Toggle pretty URLs",
    description:
      "Turn pretty URLs (paths without .html) on or off. The result says which it is now.",
    kind: "action",
    route: "POST /static-sites/{id}/pretty-url/toggle",
    path: { id },
    output: toggled,
  },
  {
    name: "sevalla.static-sites.repository.get",
    title: "Get static site repository",
    description:
      "Get the connected repository, default branch and deployed commit.",
    kind: "read",
    route: "GET /static-sites/{id}/repository",
    path: { id },
    output: repository,
  },
  {
    name: "sevalla.static-sites.repository.tree",
    title: "List static site files",
    description: "List files in the static site's repository.",
    kind: "read",
    route: "GET /static-sites/{id}/repository/tree",
    path: { id },
    query: { ...repositoryQuery, ...repositoryPathQuery },
    output: repositoryTree,
  },
  {
    name: "sevalla.static-sites.repository.read-file",
    title: "Read static site file",
    description:
      "Read one file from the static site's repository. Large files are truncated.",
    kind: "read",
    route: "GET /static-sites/{id}/repository/contents",
    path: { id },
    query: { path: filePath, ...repositoryQuery },
    output: repositoryFile,
  },
  {
    name: "sevalla.static-sites.repository.search",
    title: "Search static site code",
    description: "Search file contents in the static site's repository.",
    kind: "read",
    route: "GET /static-sites/{id}/repository/search",
    path: { id },
    query: { query: codeQuery },
    output: repositoryMatches,
  },
];
