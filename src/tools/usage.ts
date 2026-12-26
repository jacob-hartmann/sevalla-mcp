/** Usage, costs and spending alerts. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import {
  dateTime,
  done,
  num,
  obj,
  page,
  paging,
  projectFilter,
  str,
  uuid,
} from "./schemas.js";

const usageLine = obj({
  type: str,
  total_usage: num,
  unit_price: num,
  cost: num,
});
const report = obj({
  period_start: str,
  period_end: str,
  total_cost: num,
  usage_by_type: z.array(usageLine).nullish(),
});

const scope = {
  project_id: projectFilter,
  service_ids: z
    .string()
    .optional()
    .describe("Comma-separated service IDs to count, at most 100."),
  types: z
    .string()
    .optional()
    .describe(
      "Comma-separated types: appCompute, appStorage, appBuild, appBandwidth, staticSiteBuild, staticSiteBandwidth, db, objectStorage, loadBalancerRequests."
    ),
};

const include = z
  .string()
  .optional()
  .describe('Extra breakdowns: "days", "services" or "days,services".');

const alert = obj({
  id: str,
  project_id: str,
  limit_usd: num,
  emails: z.array(z.string()).nullish(),
  triggers: z.array(obj({ percentage: num, last_fired_at: str })).nullish(),
});

const id = uuid("Usage alert");
const limit_usd = z
  .number()
  .min(0.01)
  .describe("Monthly budget in US dollars.");
const emails = z.array(z.email()).min(1).describe("Who is emailed.");
const triggers = z
  .array(
    z.object({
      percentage: z.int().min(1).max(100).describe("Percent of the budget."),
    })
  )
  .min(1)
  .max(10)
  .describe("When to alert.");

export const usageTools: ToolDefinition[] = [
  {
    name: "sevalla.usage.periods",
    title: "List billing periods",
    description: "List recent billing periods with estimated cost by type.",
    kind: "read",
    route: "GET /usage/periods",
    query: {
      limit: z
        .int()
        .min(1)
        .max(24)
        .optional()
        .describe("Periods to return. Default 12."),
      ...scope,
    },
    output: obj({ data: z.array(report).nullish() }),
  },
  {
    name: "sevalla.usage.summary",
    title: "Get usage summary",
    description:
      "Get estimated usage and cost of a billing period. Without dates it is the current one.",
    kind: "read",
    route: "GET /usage/summary",
    query: {
      period_start: dateTime("Period start, sent with period_end").optional(),
      period_end: dateTime("Period end, sent with period_start").optional(),
      ...scope,
      include,
    },
    output: report,
  },
  {
    name: "sevalla.usage.range",
    title: "Get usage for dates",
    description: "Get estimated usage and cost for a range of whole UTC days.",
    kind: "read",
    route: "GET /usage/range",
    query: {
      start_date: z.iso.date().describe("First day, YYYY-MM-DD."),
      end_date: z.iso.date().describe("Last day, YYYY-MM-DD."),
      ...scope,
      include,
    },
    output: report,
  },
  {
    name: "sevalla.usage-alerts.list",
    title: "List usage alerts",
    description: "List spending alerts.",
    kind: "read",
    route: "GET /usage-alerts",
    query: { ...paging, project_id: projectFilter },
    output: page(alert),
  },
  {
    name: "sevalla.usage-alerts.get",
    title: "Get usage alert",
    description: "Get one spending alert and when its triggers last fired.",
    kind: "read",
    route: "GET /usage-alerts/{id}",
    path: { id },
    output: alert,
  },
  {
    name: "sevalla.usage-alerts.create",
    title: "Create usage alert",
    description:
      "Email people when spending passes a share of a budget. One per company and one per project.",
    kind: "create",
    route: "POST /usage-alerts",
    body: {
      project_id: uuid("Project")
        .optional()
        .describe("Project to watch. Default: the company."),
      limit_usd,
      emails,
      triggers,
    },
    output: alert,
  },
  {
    name: "sevalla.usage-alerts.update",
    title: "Update usage alert",
    description: "Overwrite the budget, recipients or triggers of an alert.",
    kind: "replace",
    route: "PATCH /usage-alerts/{id}",
    path: { id },
    body: {
      limit_usd: limit_usd.optional(),
      emails: emails.optional(),
      triggers: triggers.optional(),
    },
    output: alert,
  },
  {
    name: "sevalla.usage-alerts.delete",
    title: "Delete usage alert",
    description: "Delete a spending alert.",
    kind: "delete",
    route: "DELETE /usage-alerts/{id}",
    path: { id },
    output: done,
  },
];
