/** Schemas shared by the tool files. */
import { z } from "zod";

// Inputs

export const uuid = (what: string): z.ZodUUID =>
  z.uuid().describe(`${what} ID (UUID).`);

export const applicationId = uuid("Application");
export const siteId = uuid("Static site");
export const databaseId = uuid("Database");
export const processId = uuid("Process");
export const domainId = uuid("Domain");
export const deploymentId = uuid("Deployment");
export const loadBalancerId = uuid("Load balancer");
export const bucketId = uuid("Object storage bucket");
export const pipelineId = uuid("Pipeline");
export const projectId = uuid("Project");
export const webhookId = uuid("Webhook");

export const paging = {
  limit: z
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe("Items per page, 1-100. Default 25."),
  offset: z
    .int()
    .min(0)
    .max(10_000)
    .optional()
    .describe("Items to skip. Default 0."),
};

export const search = z
  .string()
  .min(1)
  .max(100)
  .optional()
  .describe("Case-insensitive name search.");

export const projectFilter = z
  .uuid()
  .optional()
  .describe("Only items in this project (UUID).");

export const dateTime = (what: string): z.ZodISODateTime =>
  z.iso
    .datetime({ offset: true })
    .describe(`${what}, ISO 8601, e.g. 2026-02-22T14:30:00Z.`);

/** Optional field the API also accepts `null` for, keeping its description. */
export const orNull = <T extends z.ZodType>(
  schema: T
): z.ZodOptional<z.ZodNullable<T>> =>
  schema
    .nullable()
    .optional()
    .describe(schema.description ?? "");

type Output = z.ZodType<Record<string, unknown>>;

// Outputs. Only fields worth relying on are typed, and extra fields pass through.

export const str = z.string().nullish();
export const num = z.number().nullish();
export const bool = z.boolean().nullish();

export const obj = z.looseObject;

/** A response with no body, or only a message. */
export const done = obj({ success: bool, message: str });

/** A top-level array, wrapped as `items`. */
export const items = (item: z.ZodType): Output =>
  obj({ items: z.array(item).nullish() });

/** An offset-paginated list. */
export const page = (item: z.ZodType): Output =>
  obj({ data: z.array(item).nullish(), total: num, offset: num, limit: num });

/** `{ data: [...] }` without paging fields. */
export const dataList = (item: z.ZodType): Output =>
  obj({ data: z.array(item).nullish() });

export const toggled = obj({ is_turned_on: bool });
export const entity = obj({
  id: str,
  name: str,
  display_name: str,
  status: str,
});

// Shapes used by both applications and static sites

export const repositoryQuery = {
  ref: z
    .string()
    .optional()
    .describe("Branch, tag or commit. Default: the default branch."),
};

export const repository = obj({
  source: str,
  git_type: str,
  repo_url: str,
  default_branch: str,
});
export const repositoryTree = obj({
  ref: str,
  entries: z.array(obj({ path: str, type: str, size: num })).nullish(),
});
export const repositoryFile = obj({
  path: str,
  content: str,
  size: num,
  is_binary: bool,
  truncated: bool,
});
export const repositoryMatches = obj({
  matches: z.array(obj({ path: str, line: num, preview: str })).nullish(),
});

export const domain = obj({
  id: str,
  name: str,
  status: str,
  type: str,
  is_enabled: bool,
  is_primary: bool,
  is_wildcard: bool,
});

export const logEntries = items(
  obj({ id: str, message: str, severity: str, service: str, timestamp: str })
);

export const buildMetrics = obj({
  deployment_id: str,
  from: str,
  to: str,
  out_of_memory: bool,
});

export const logQuery = {
  from: dateTime("Start of the range. Default: 1 hour before `to`").optional(),
  to: dateTime("End of the range. Default: now").optional(),
  search: z
    .string()
    .min(1)
    .max(500)
    .optional()
    .describe("Case-insensitive text the message must contain."),
  filters: z
    .string()
    .optional()
    .describe(
      'JSON array of filters, all of which must match, e.g. [{"key":"severity","operator":"IS_IN","values":["ERROR","WARN"]}]. Keys: severity, message, id, tags.<name>, attributes.<name>. Operators: EQUALS, DOES_NOT_EQUAL, CONTAINS, DOES_NOT_CONTAIN, STARTS_WITH, DOES_NOT_START_WITH, ENDS_WITH, DOES_NOT_END_WITH, GREATER_THAN_OR_EQUALS, LESS_THAN_OR_EQUALS, IS_IN, IS_NOT_IN.'
    ),
  order: z
    .enum(["asc", "desc"])
    .optional()
    .describe("Sort by time. Default asc."),
  limit: z
    .int()
    .min(1)
    .max(5000)
    .optional()
    .describe("Maximum entries, 1-5000. Default 1000. The newest are kept."),
};

export const repositoryPathQuery = {
  path: z
    .string()
    .optional()
    .describe("Directory relative to the repository root. Default: root."),
  recursive: z
    .boolean()
    .optional()
    .describe(
      "Return the whole tree under `path`. Large trees may be truncated."
    ),
};

export const filePath = z
  .string()
  .min(1)
  .describe("File path relative to the repository root.");

export const codeQuery = z
  .string()
  .min(1)
  .describe(
    "Text to find in file contents. GitHub and Bitbucket match it as one phrase."
  );

const probeInt = (
  min: number,
  what: string
): z.ZodOptional<z.ZodNullable<z.ZodInt>> =>
  z.int().min(min).nullable().optional().describe(what);

/** Health check settings. The preview-environment API also accepts a TCP check. */
export const probeShape = {
  httpGet: z
    .object({
      path: z
        .string()
        .regex(/^[\w\-.~!$&'()*+,;=:@%/?[\]]*$/)
        .nullable()
        .optional()
        .describe("Request path."),
      port: z.int().min(1).max(65_535).nullable().optional().describe("Port."),
      host: z
        .string()
        .max(253)
        .nullable()
        .optional()
        .describe("Host header or address."),
      scheme: z
        .enum(["HTTP", "HTTPS"])
        .nullable()
        .optional()
        .describe("Protocol."),
      httpHeaders: z
        .array(
          z.object({
            name: z
              .string()
              .regex(/^[\w!#$%&'*+\-.^`|~]+$/)
              .describe("Header name."),
            value: z
              .string()
              .regex(/^[\t\x20-\x7e]*$/)
              .describe("Value."),
          })
        )
        .nullable()
        .optional()
        .describe("Extra request headers."),
    })
    .nullable()
    .optional()
    .describe("HTTP check."),
  initialDelaySeconds: probeInt(0, "Wait before the first check."),
  periodSeconds: probeInt(1, "Seconds between checks."),
  timeoutSeconds: probeInt(1, "Seconds before a check times out."),
  successThreshold: probeInt(1, "Successes needed to pass."),
  failureThreshold: probeInt(1, "Failures needed to fail."),
};

const instances = z.int().min(0).max(50);
const percent = z.int().min(1).max(100).nullable().optional();
const interval = z.int().min(1).max(60_000).nullable().optional();
const increment = z.int().min(1).max(5).nullable().optional();

export const scalingStrategy = z
  .discriminatedUnion("type", [
    z.object({
      type: z.literal("manual").describe("Fixed instance count."),
      config: z
        .object({ instanceCount: instances.describe("Instances to run.") })
        .describe("Manual scaling settings."),
    }),
    z.object({
      type: z.literal("horizontal").describe("Autoscaling."),
      config: z
        .object({
          minInstanceCount: instances.describe("Fewest instances."),
          maxInstanceCount: instances.describe("Most instances."),
          targetCpuPercent: percent.describe("CPU use to scale at."),
          targetMemoryPercent: percent.describe("Memory use to scale at."),
          scaleUpIntervalSeconds: interval.describe("Delay between scale-ups."),
          scaleUpIncrement: increment.describe("Instances added at once."),
          scaleDownIntervalSeconds: interval.describe(
            "Delay between scale-downs."
          ),
          scaleDownIncrement: increment.describe("Instances removed at once."),
        })
        .describe("Autoscaling settings."),
    }),
  ])
  .describe("How many instances run. Each instance is billed.");

export const port = z.int().min(1).max(65_535);

export const jobStartPolicy = z
  .enum(["beforeDeployment", "afterSuccessDeployment", "afterFailedDeployment"])
  .describe("When a job process runs, relative to a deployment.");
