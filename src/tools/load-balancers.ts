/** Load balancers: destinations, health and domains. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import {
  bool,
  dataList,
  domain,
  domainId as domain_id,
  done,
  loadBalancerId as id,
  num,
  obj,
  page,
  paging,
  str,
  uuid,
} from "./schemas.js";

const balancer = obj({
  id: str,
  display_name: str,
  name: str,
  type: str,
  project_id: str,
  failover: obj({ enabled: bool }).nullish(),
  created_at: str,
});

const destination = obj({
  id: str,
  service_id: str,
  service_type: str,
  is_enabled: bool,
  is_backup: bool,
  weight: num,
  url: str,
});

const destination_id = uuid("Destination");
const displayName = z.string().min(3).max(64).describe("Name.");
const type = z
  .enum(["DEFAULT", "GEO"])
  .describe("GEO routes by visitor location.");

const destinationSettings = {
  weight: z
    .int()
    .min(0)
    .max(100)
    .optional()
    .describe("Share of traffic, 0-100."),
  url: z.url().optional().describe("Address, for external destinations."),
  latitude: z
    .number()
    .min(-90)
    .max(90)
    .optional()
    .describe("Latitude, for GEO."),
  longitude: z
    .number()
    .min(-180)
    .max(180)
    .optional()
    .describe("Longitude, for GEO."),
  is_backup: z
    .boolean()
    .optional()
    .describe("Only used when others are unhealthy."),
};

const failover = z
  .object({
    enabled: z.boolean().describe("Apply the rules."),
    rules: z
      .array(
        z.object({
          id: z
            .string()
            .min(1)
            .max(64)
            .optional()
            .describe("Rule ID. Send it back to keep it."),
          mode: z
            .enum(["OBSERVE", "ENFORCE"])
            .describe("OBSERVE records without changing traffic."),
          metric: z
            .enum(["STATUS_SHARE", "SLOW_SHARE"])
            .describe("What is measured."),
          match: z
            .array(z.string().regex(/^(?:[1-5]xx|unreachable|[1-5]\d\d)$/))
            .min(1)
            .max(20)
            .nullable()
            .optional()
            .describe(
              'For STATUS_SHARE: codes, classes like "5xx", or "unreachable".'
            ),
          slower_than_ms: z
            .literal([250, 500, 1000, 2000, 3000, 5000, 10_000, 30_000])
            .nullable()
            .optional()
            .describe("For SLOW_SHARE: latency threshold."),
          above_pct: z
            .number()
            .min(1)
            .max(100)
            .describe("Trips at this percentage of requests."),
          window_s: z
            .literal([60, 300, 900, 3600])
            .describe("Window in seconds."),
        })
      )
      .max(10)
      .describe("Health rules. Replaces the list."),
  })
  .describe("Failover settings. Replaces the stored object.");

export const loadBalancerTools: ToolDefinition[] = [
  {
    name: "sevalla.load-balancers.list",
    title: "List load balancers",
    description: "List load balancers.",
    kind: "read",
    route: "GET /load-balancers",
    query: paging,
    output: page(balancer),
  },
  {
    name: "sevalla.load-balancers.get",
    title: "Get load balancer",
    description: "Get one load balancer with its failover rules.",
    kind: "read",
    route: "GET /load-balancers/{id}",
    path: { id },
    output: balancer,
  },
  {
    name: "sevalla.load-balancers.create",
    title: "Create load balancer",
    description:
      "Create a load balancer. Its requests are billed. Add destinations next.",
    kind: "create",
    route: "POST /load-balancers",
    body: {
      display_name: displayName,
      type: type.optional(),
      project_id: uuid("Project").optional(),
    },
    output: balancer,
  },
  {
    name: "sevalla.load-balancers.update",
    title: "Update load balancer",
    description:
      "Change name, type, project or failover rules. Affects live traffic.",
    kind: "replace",
    route: "PATCH /load-balancers/{id}",
    path: { id },
    body: {
      display_name: displayName.optional(),
      type: type.optional(),
      project_id: uuid("Project")
        .nullable()
        .optional()
        .describe("Project, or null for none."),
      failover: failover.optional(),
    },
    output: balancer,
  },
  {
    name: "sevalla.load-balancers.delete",
    title: "Delete load balancer",
    description:
      "Permanently delete a load balancer. Its domains stop working.",
    kind: "delete",
    route: "DELETE /load-balancers/{id}",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.load-balancers.health",
    title: "Get destination health",
    description: "Get the current health of each destination.",
    kind: "read",
    route: "GET /load-balancers/{id}/health",
    path: { id },
    output: dataList(
      obj({ destination_id: str, status: str, since: str, reason: str })
    ),
  },
  {
    name: "sevalla.load-balancers.health-events",
    title: "List health events",
    description:
      "List past health changes of destinations, to explain failovers.",
    kind: "read",
    route: "GET /load-balancers/{id}/health-events",
    path: { id },
    query: { ...paging, destination_id: destination_id.optional() },
    output: page(
      obj({ id: str, type: str, reason: str, rule: str, occurred_at: str })
    ),
  },
  {
    name: "sevalla.load-balancers.destinations.list",
    title: "List destinations",
    description: "List the services a load balancer sends traffic to.",
    kind: "read",
    route: "GET /load-balancers/{id}/destinations",
    path: { id },
    query: paging,
    output: page(destination),
  },
  {
    name: "sevalla.load-balancers.destinations.get",
    title: "Get destination",
    description: "Get one destination.",
    kind: "read",
    route: "GET /load-balancers/{id}/destinations/{destination_id}",
    path: { id, destination_id },
    output: destination,
  },
  {
    name: "sevalla.load-balancers.destinations.add",
    title: "Add destination",
    description: "Send a share of traffic to a service or external URL.",
    kind: "create",
    route: "POST /load-balancers/{id}/destinations",
    path: { id },
    body: {
      service_type: z
        .enum([
          "APP",
          "STATIC_SITE",
          "OBJECT_STORAGE",
          "EXTERNAL",
          "LOAD_BALANCER",
        ])
        .describe("Kind of destination."),
      service_id: z
        .string()
        .min(1)
        .optional()
        .describe("Service ID, unless EXTERNAL."),
      ...destinationSettings,
    },
    output: destination,
  },
  {
    name: "sevalla.load-balancers.destinations.update",
    title: "Update destination",
    description:
      "Change weight, URL, location or backup role. Affects live traffic.",
    kind: "replace",
    route: "PATCH /load-balancers/{id}/destinations/{destination_id}",
    path: { id, destination_id },
    body: destinationSettings,
    output: destination,
  },
  {
    name: "sevalla.load-balancers.destinations.remove",
    title: "Remove destination",
    description: "Stop sending traffic to a destination.",
    kind: "delete",
    route: "DELETE /load-balancers/{id}/destinations/{destination_id}",
    path: { id, destination_id },
    output: done,
  },
  {
    name: "sevalla.load-balancers.destinations.toggle",
    title: "Toggle destination",
    description: "Enable or disable a destination. Affects live traffic.",
    kind: "action",
    route: "POST /load-balancers/{id}/destinations/{destination_id}/toggle",
    path: { id, destination_id },
    output: done,
  },
  {
    name: "sevalla.load-balancers.domains.list",
    title: "List load balancer domains",
    description:
      "List a load balancer's domains with verification status and DNS records.",
    kind: "read",
    route: "GET /load-balancers/{id}/domains",
    path: { id },
    query: paging,
    output: page(domain),
  },
  {
    name: "sevalla.load-balancers.domains.get",
    title: "Get load balancer domain",
    description:
      "Get one domain, including the DNS records to create and any errors.",
    kind: "read",
    route: "GET /load-balancers/{id}/domains/{domain_id}",
    path: { id, domain_id },
    output: domain,
  },
  {
    name: "sevalla.load-balancers.domains.add",
    title: "Add load balancer domain",
    description:
      "Add a custom domain. Create the returned DNS records, then call sevalla.load-balancers.domains.refresh-status.",
    kind: "create",
    route: "POST /load-balancers/{id}/domains",
    path: { id },
    body: {
      domain_name: z.string().min(1).describe("Domain to add."),
      is_wildcard: z
        .boolean()
        .optional()
        .describe("Also serve all subdomains."),
      custom_ssl_cert: z
        .string()
        .optional()
        .describe("PEM certificate, to use your own."),
      custom_ssl_key: z
        .string()
        .optional()
        .describe("PEM private key. Secret."),
    },
    output: domain,
  },
  {
    name: "sevalla.load-balancers.domains.update",
    title: "Rename balancer system domain",
    description:
      "Change the Sevalla-provided domain. The old address stops working.",
    kind: "replace",
    route: "PATCH /load-balancers/{id}/domains/{domain_id}",
    path: { id, domain_id },
    body: { name: z.string().min(1).describe("New subdomain.") },
    output: domain,
  },
  {
    name: "sevalla.load-balancers.domains.delete",
    title: "Delete load balancer domain",
    description: "Remove a domain from a load balancer.",
    kind: "delete",
    route: "DELETE /load-balancers/{id}/domains/{domain_id}",
    path: { id, domain_id },
    output: done,
  },
  {
    name: "sevalla.load-balancers.domains.refresh-status",
    title: "Check balancer domain status",
    description:
      "Re-check DNS and certificate status of a domain. Asynchronous.",
    kind: "ensure",
    route: "POST /load-balancers/{id}/domains/{domain_id}/refresh-status",
    path: { id, domain_id },
    output: done,
  },
  {
    name: "sevalla.load-balancers.domains.set-primary",
    title: "Set primary balancer domain",
    description: "Make a verified domain the primary one.",
    kind: "replace",
    route: "POST /load-balancers/{id}/domains/{domain_id}/set-primary",
    path: { id, domain_id },
    output: done,
  },
  {
    name: "sevalla.load-balancers.domains.toggle",
    title: "Toggle balancer system domain",
    description: "Enable or disable the Sevalla-provided domain.",
    kind: "action",
    route: "POST /load-balancers/{id}/domains/{domain_id}/toggle",
    path: { id, domain_id },
    output: done,
  },
];
