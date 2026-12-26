/** Application processes: scaling, cron runs, commands and persistent disks. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import {
  applicationId as id,
  done,
  jobStartPolicy,
  num,
  obj,
  page,
  paging,
  port,
  probeShape,
  processId as process_id,
  scalingStrategy,
  str,
} from "./schemas.js";

const process = obj({
  id: str,
  key: str,
  type: str,
  display_name: str,
  entrypoint: str,
  port: num,
  resource_type_id: str,
  resource_type_name: str,
  cpu_limit: num,
  memory_limit: num,
  schedule: str,
  internal_hostname: str,
  created_at: str,
});

const disk = obj({
  resource_type_id: str,
  resource_type_name: str,
  size_gib: num,
  mount_path: str,
});

const settings = {
  entrypoint: z.string().max(1024).optional().describe("Start command."),
  port: port.optional().describe("Port the process listens on."),
  schedule: z
    .string()
    .max(100)
    .optional()
    .describe("Cron expression, for cron processes."),
  time_zone: z
    .string()
    .max(100)
    .optional()
    .describe("IANA time zone of the schedule."),
  concurrency_policy: z
    .enum(["Forbid", "Replace"])
    .optional()
    .describe("What a cron run does while the previous one is still running."),
  active_deadline_seconds: z
    .int()
    .min(0)
    .optional()
    .describe("Maximum run time of a job."),
  job_start_policy: jobStartPolicy.optional(),
  liveness_probe: z
    .object(probeShape)
    .optional()
    .describe("Restart the instance when this check fails."),
  readiness_probe: z
    .object(probeShape)
    .optional()
    .describe("Send traffic only when this check passes."),
};

const resourceType = z
  .string()
  .min(1)
  .describe("Instance size ID from sevalla.resources.process-resource-types.");
const displayName = z.string().min(1).max(255).describe("Process name.");

export const processTools: ToolDefinition[] = [
  {
    name: "sevalla.processes.list",
    title: "List processes",
    description: "List an application's processes with size, scaling and port.",
    kind: "read",
    route: "GET /applications/{id}/processes",
    path: { id },
    query: paging,
    output: page(process),
  },
  {
    name: "sevalla.processes.get",
    title: "Get process",
    description: "Get one process with its probes and disk.",
    kind: "read",
    route: "GET /applications/{id}/processes/{process_id}",
    path: { id, process_id },
    output: process,
  },
  {
    name: "sevalla.processes.create",
    title: "Create process",
    description:
      "Add a web, worker, cron or job process. Each instance is billed. Deploy the application to start it.",
    kind: "create",
    route: "POST /applications/{id}/processes",
    path: { id },
    body: {
      display_name: displayName,
      type: z.enum(["web", "worker", "cron", "job"]).describe("Process type."),
      resource_type_id: resourceType,
      scaling_strategy: scalingStrategy,
      ...settings,
    },
    output: process,
  },
  {
    name: "sevalla.processes.update",
    title: "Update process",
    description:
      "Change size, scaling, command or probes, overwriting the given fields. This affects cost. Deploy the application to apply it.",
    kind: "replace",
    route: "PATCH /applications/{id}/processes/{process_id}",
    path: { id, process_id },
    body: {
      display_name: displayName.optional(),
      resource_type_id: resourceType.optional(),
      scaling_strategy: scalingStrategy.optional(),
      is_ingress_enabled: z
        .boolean()
        .optional()
        .describe("Route public traffic to the process."),
      ingress_protocol: z
        .enum(["http", "grpc"])
        .optional()
        .describe("Public protocol."),
      ...settings,
    },
    output: process,
  },
  {
    name: "sevalla.processes.delete",
    title: "Delete process",
    description: "Permanently delete a process and its disk. Irreversible.",
    kind: "delete",
    route: "DELETE /applications/{id}/processes/{process_id}",
    path: { id, process_id },
    output: done,
  },
  {
    name: "sevalla.processes.trigger-cron",
    title: "Run cron job now",
    description:
      "Start a run of a cron process immediately. Follow it with sevalla.processes.runs.",
    kind: "action",
    route: "POST /applications/{id}/processes/{process_id}/trigger",
    path: { id, process_id },
    output: done,
  },
  {
    name: "sevalla.processes.runs",
    title: "List cron runs",
    description:
      "List runs of a cron process with status, exit code and times.",
    kind: "read",
    route: "GET /applications/{id}/processes/{process_id}/runs",
    path: { id, process_id },
    query: paging,
    output: page(
      obj({
        id: str,
        job_name: str,
        trigger: str,
        status: str,
        reason: str,
        exit_code: num,
        started_at: str,
        finished_at: str,
      })
    ),
  },
  {
    name: "sevalla.processes.exec",
    title: "Run command in container",
    description:
      "Run one command inside a running container, without a shell. This acts on the live production container and can change or delete data. A read-only API key is limited to inspection commands, whose output can include secrets.",
    kind: "action",
    route: "POST /applications/{id}/processes/{process_id}/exec",
    path: { id, process_id },
    body: {
      command: z
        .array(z.string())
        .min(1)
        .max(100)
        .describe(
          'Program and arguments, e.g. ["ls","-la","/app"]. No pipes or redirects.'
        ),
      timeout: z
        .int()
        .min(1)
        .max(60)
        .optional()
        .describe("Seconds, 1-60. Default 15."),
    },
    output: obj({ stdout: str, stderr: str, exit_code: num }),
  },
  {
    name: "sevalla.processes.disk.set",
    title: "Attach or resize disk",
    description:
      "Attach a persistent disk to a process, or change its size or mount path. The disk is billed.",
    kind: "replace",
    route: "PUT /applications/{id}/processes/{process_id}/disk",
    path: { id, process_id },
    body: {
      resource_type_id: z
        .string()
        .min(1)
        .describe("Disk size ID from sevalla.resources.disk-resource-types."),
      mount_path: z.string().describe("Directory to mount the disk at."),
    },
    output: disk,
  },
  {
    name: "sevalla.processes.disk.delete",
    title: "Detach disk",
    description:
      "Detach a process's disk. This permanently deletes the data on it.",
    kind: "delete",
    route: "DELETE /applications/{id}/processes/{process_id}/disk",
    path: { id, process_id },
    output: done,
  },
];
