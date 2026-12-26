/** Catalogues: locations, sizes and versions used when creating things. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import { items, num, obj, str, uuid } from "./schemas.js";

const size = obj({ id: str, name: str, cpu_limit: num, memory_limit: num });

export const resourceTools: ToolDefinition[] = [
  {
    name: "sevalla.resources.clusters",
    title: "List clusters",
    description:
      "List data center locations. Needed to create applications and databases.",
    kind: "read",
    route: "GET /resources/clusters",
    output: items(
      obj({
        id: str,
        name: str,
        display_name: str,
        location: str,
        provider: str,
      })
    ),
  },
  {
    name: "sevalla.resources.database-resource-types",
    title: "List database sizes",
    description: "List database sizes with CPU, memory and storage.",
    kind: "read",
    route: "GET /resources/database-resource-types",
    output: items(size),
  },
  {
    name: "sevalla.resources.database-versions",
    title: "List database versions",
    description: "List engine versions available on a cluster.",
    kind: "read",
    route: "GET /resources/database-versions",
    query: {
      cluster_id: uuid("Cluster"),
      type: z
        .enum(["postgresql", "mariadb", "mysql", "redis", "valkey"])
        .optional()
        .describe("Only this engine."),
    },
    output: items(obj({ type: str, versions: z.array(z.string()).nullish() })),
  },
  {
    name: "sevalla.resources.disk-resource-types",
    title: "List disk sizes",
    description: "List persistent disk sizes for processes.",
    kind: "read",
    route: "GET /resources/disk-resource-types",
    output: items(obj({ id: str, name: str, size_gib: num })),
  },
  {
    name: "sevalla.resources.process-resource-types",
    title: "List process sizes",
    description: "List instance sizes with CPU and memory.",
    kind: "read",
    route: "GET /resources/process-resource-types",
    output: items(size),
  },
];
