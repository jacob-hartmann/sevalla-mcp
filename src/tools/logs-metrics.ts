/**
 * Runtime logs and metrics. Applications and static sites expose the same
 * traffic metrics, so those are declared once and built for both.
 */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import {
  applicationId,
  databaseId,
  dateTime,
  items,
  logEntries,
  logQuery,
  num,
  obj,
  processId as process_id,
  siteId,
  str,
} from "./schemas.js";

const range = {
  from: dateTime("Start of the range"),
  to: dateTime("End of the range"),
};

const intervalSeconds = z
  .int()
  .min(1)
  .describe("Seconds per data point, e.g. 60.");

const filters = z
  .string()
  .optional()
  .describe(
    'JSON array of filters, e.g. [{"key":"attributes.clientRequestPath","operator":"EQUALS","value":"/api"}]. Keys: attributes.<name>, tags.<name>, id, message, severity.'
  );

const trafficQuery = {
  ...range,
  interval_in_seconds: intervalSeconds.optional(),
  filters,
};

const topQuery = {
  ...trafficQuery,
  limit: z
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe("Rows to return, 1-100. Default 10."),
};

const series = items(obj({ time: str, value: num }));

interface Metric {
  id: string;
  title: string;
  description: string;
  query: Record<string, z.ZodType>;
  output: ToolDefinition["output"];
}

const trafficMetrics: Metric[] = [
  {
    id: "requests-per-minute",
    title: "Requests per minute",
    description: "Get requests per minute over time.",
    query: trafficQuery,
    output: series,
  },
  {
    id: "response-time",
    title: "Response time",
    description: "Get response time over time, optionally as a percentile.",
    query: {
      ...trafficQuery,
      percent: z
        .int()
        .min(1)
        .max(99)
        .optional()
        .describe("Percentile, e.g. 95."),
    },
    output: series,
  },
  {
    id: "response-time-avg",
    title: "Average response time",
    description: "Get one average response time for the range.",
    query: trafficQuery,
    output: obj({ average_response_time_ms: num }),
  },
  {
    id: "status-codes",
    title: "Status codes over time",
    description: "Get request counts per HTTP status code over time.",
    query: trafficQuery,
    output: items(
      obj({ time: str, value: z.record(z.string(), z.unknown()).nullish() })
    ),
  },
  {
    id: "top-status-codes",
    title: "Top status codes",
    description: "Get the most frequent HTTP status codes.",
    query: topQuery,
    output: items(obj({ status: str, total: num })),
  },
  {
    id: "top-countries",
    title: "Top countries",
    description: "Get the countries sending the most requests.",
    query: topQuery,
    output: items(obj({ country: str, total: num, response_time: num })),
  },
  {
    id: "slowest-requests",
    title: "Slowest requests",
    description: "Get the request paths with the highest response times.",
    query: topQuery,
    output: items(
      obj({
        client_request_method: str,
        client_request_path: str,
        average_response_time_ms: num,
        count_of_requests: num,
      })
    ),
  },
  {
    id: "top-pages",
    title: "Top pages",
    description: "Get the most requested paths.",
    query: topQuery,
    output: items(obj({ page: str, total: num })),
  },
];

function traffic(
  group: "applications" | "static-sites",
  what: string,
  id: z.ZodType
): ToolDefinition[] {
  return trafficMetrics.map((metric) => ({
    name: `sevalla.${group}.metrics.${metric.id}`,
    title: `${what}: ${metric.title.toLowerCase()}`,
    description: `${metric.description} Covers one ${what.toLowerCase()}.`,
    kind: "read",
    route: `GET /${group}/{id}/metrics/${metric.id}`,
    path: { id },
    query: metric.query,
    output: metric.output,
  }));
}

const usageSeries = [
  ["cpu-usage", "CPU usage", "CPU used, in cores"],
  ["cpu-limit", "CPU limit", "CPU limit, in cores"],
  ["memory-usage", "Memory usage", "memory used, in bytes"],
  ["memory-limit", "Memory limit", "memory limit, in bytes"],
] as const;

const processSeries = [
  ...usageSeries,
  ["instance-count", "Instance count", "the number of running instances"],
] as const;

const databaseSeries = [
  ...usageSeries,
  ["storage-usage", "Storage usage", "storage used, in bytes"],
  ["storage-limit", "Storage limit", "storage limit, in bytes"],
] as const;

export const logMetricTools: ToolDefinition[] = [
  {
    name: "sevalla.applications.logs.runtime",
    title: "Get runtime logs",
    description:
      "Get log lines written by an application's processes. Defaults to the last hour. Logs can contain sensitive data.",
    kind: "read",
    route: "GET /applications/{id}/runtime-logs",
    path: { id: applicationId },
    query: logQuery,
    output: logEntries,
  },
  {
    name: "sevalla.applications.logs.access",
    title: "Get access logs",
    description:
      "Get HTTP requests served by an application. Defaults to the last hour.",
    kind: "read",
    route: "GET /applications/{id}/access-logs",
    path: { id: applicationId },
    query: logQuery,
    output: logEntries,
  },
  {
    name: "sevalla.static-sites.logs.access",
    title: "Get static site access logs",
    description:
      "Get HTTP requests served by a static site. Defaults to the last hour.",
    kind: "read",
    route: "GET /static-sites/{id}/access-logs",
    path: { id: siteId },
    query: logQuery,
    output: logEntries,
  },
  ...traffic("applications", "Application", applicationId),
  ...traffic("static-sites", "Static site", siteId),
  ...processSeries.map(([metric, title, what]): ToolDefinition => {
    return {
      name: `sevalla.processes.metrics.${metric}`,
      title: `Process: ${title.toLowerCase()}`,
      description: `Get ${what}, over time for one application process.`,
      kind: "read",
      route: `GET /applications/{id}/processes/{process_id}/metrics/${metric}`,
      path: { id: applicationId, process_id },
      query: { ...range, interval_in_seconds: intervalSeconds },
      output: series,
    };
  }),
  {
    name: "sevalla.processes.metrics.exit-codes",
    title: "Process: exit codes",
    description:
      "Get when and why instances of a process exited, to debug crashes.",
    kind: "read",
    route: "GET /applications/{id}/processes/{process_id}/metrics/exit-codes",
    path: { id: applicationId, process_id },
    query: range,
    output: items(obj({ time: str, value: str, description: str })),
  },
  ...databaseSeries.map(([metric, title, what]): ToolDefinition => {
    return {
      name: `sevalla.databases.metrics.${metric}`,
      title: `Database: ${title.toLowerCase()}`,
      description: `Get ${what}, over time for one database.`,
      kind: "read",
      route: `GET /databases/{id}/metrics/${metric}`,
      path: { id: databaseId },
      query: { ...range, interval_in_seconds: intervalSeconds },
      output: series,
    };
  }),
  {
    name: "sevalla.databases.metrics.used-storage",
    title: "Database: used storage now",
    description: "Get the storage a database uses right now, in bytes.",
    kind: "read",
    route: "GET /databases/{id}/metrics/used-storage",
    path: { id: databaseId },
    output: obj({ value: num }),
  },
  {
    name: "sevalla.databases.metrics.all-storage",
    title: "Database: allocated storage",
    description: "Get the storage allocated to a database, in bytes.",
    kind: "read",
    route: "GET /databases/{id}/metrics/all-storage",
    path: { id: databaseId },
    output: obj({ value: num }),
  },
];
