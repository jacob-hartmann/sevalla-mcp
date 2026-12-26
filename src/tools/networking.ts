/** Edge settings, IP restrictions, egress IPs, TCP proxies and private connections. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import {
  applicationId,
  bool,
  databaseId,
  done,
  items,
  obj,
  page,
  paging,
  num,
  port,
  processId,
  str,
  toggled,
  uuid,
} from "./schemas.js";

const ipRestriction = obj({
  type: str,
  is_enabled: bool,
  ip_list: z.array(z.string()).nullish(),
});

const ipBody = {
  type: z
    .enum(["allow", "deny"])
    .describe("Allow only the listed addresses, or block them."),
  is_enabled: z.boolean().describe("Whether the restriction is enforced."),
  ip_list: z
    .array(z.string().max(45))
    .max(500)
    .describe("IP addresses or CIDR ranges. Replaces the list."),
};

const proxy = obj({
  id: str,
  process_id: str,
  port: num,
  external_port: num,
  hostname: str,
  status: str,
});

const portBody = {
  process_id: processId,
  port: port.describe("Port the process listens on."),
};

const connection = obj({
  id: str,
  source_id: str,
  source_type: str,
  target_id: str,
  target_type: str,
  target_name: str,
});

const connectionBody = {
  target_id: uuid("Target application or database"),
  target_type: z
    .enum(["app", "database"])
    .describe("What target_id refers to."),
};

const connection_id = uuid("Connection");

export const networkingTools: ToolDefinition[] = [
  {
    name: "sevalla.networking.toggle-cdn",
    title: "Toggle CDN",
    description:
      "Turn the CDN of an application on or off. The result says which it is now.",
    kind: "action",
    route: "POST /applications/{id}/cdn/toggle",
    path: { id: applicationId },
    output: toggled,
  },
  {
    name: "sevalla.networking.toggle-edge-cache",
    title: "Toggle edge cache",
    description:
      "Turn edge caching of an application on or off. The result says which it is now.",
    kind: "action",
    route: "POST /applications/{id}/edge-cache/toggle",
    path: { id: applicationId },
    output: toggled,
  },
  {
    name: "sevalla.networking.purge-cache",
    title: "Purge application cache",
    description:
      "Clear an application's edge cache. Requests go to the origin until it refills.",
    kind: "replace",
    route: "POST /applications/{id}/purge-cache",
    path: { id: applicationId },
    output: done,
  },
  {
    name: "sevalla.networking.egress-ips",
    title: "Get egress IPs",
    description:
      "Get the outbound IP addresses of an application, for allow lists.",
    kind: "read",
    route: "GET /applications/{id}/egress-ips",
    path: { id: applicationId },
    output: obj({ egress_ips: z.array(z.string()).nullish() }),
  },
  {
    name: "sevalla.applications.ip-restriction.get",
    title: "Get application IP rules",
    description: "Get the IP allow or deny list of an application.",
    kind: "read",
    route: "GET /applications/{id}/ip-restriction",
    path: { id: applicationId },
    output: ipRestriction,
  },
  {
    name: "sevalla.applications.ip-restriction.update",
    title: "Set application IP rules",
    description:
      "Replace the IP allow or deny list of an application. A wrong list can lock out all visitors.",
    kind: "replace",
    route: "PUT /applications/{id}/ip-restriction",
    path: { id: applicationId },
    body: ipBody,
    output: ipRestriction,
  },
  {
    name: "sevalla.databases.ip-restriction.get",
    title: "Get database IP rules",
    description:
      "Get the IP allow or deny list of a database's external connection.",
    kind: "read",
    route: "GET /databases/{id}/ip-restriction",
    path: { id: databaseId },
    output: ipRestriction,
  },
  {
    name: "sevalla.databases.ip-restriction.update",
    title: "Set database IP rules",
    description:
      "Replace the IP allow or deny list of a database. A wrong list can lock out clients.",
    kind: "replace",
    route: "PUT /databases/{id}/ip-restriction",
    path: { id: databaseId },
    body: ipBody,
    output: ipRestriction,
  },
  {
    name: "sevalla.networking.tcp-proxies.list",
    title: "List TCP proxies",
    description: "List public TCP endpoints of an application's processes.",
    kind: "read",
    route: "GET /applications/{id}/tcp-proxies",
    path: { id: applicationId },
    query: paging,
    output: page(proxy),
  },
  {
    name: "sevalla.networking.tcp-proxies.create",
    title: "Create TCP proxy",
    description: "Expose a process port to the public internet over TCP.",
    kind: "create",
    route: "POST /applications/{id}/tcp-proxies",
    path: { id: applicationId },
    body: portBody,
    output: proxy,
  },
  {
    name: "sevalla.networking.tcp-proxies.delete",
    title: "Delete TCP proxy",
    description: "Remove a public TCP endpoint. Clients using it lose access.",
    kind: "delete",
    route: "DELETE /applications/{id}/tcp-proxies/{tcp_proxy_id}",
    path: { id: applicationId, tcp_proxy_id: uuid("TCP proxy") },
    output: done,
  },
  {
    name: "sevalla.networking.private-ports.list",
    title: "List private ports",
    description:
      "List ports of an application that are reachable over the private network.",
    kind: "read",
    route: "GET /applications/{id}/private-ports",
    path: { id: applicationId },
    query: paging,
    output: page(proxy),
  },
  {
    name: "sevalla.networking.private-ports.create",
    title: "Create private port",
    description: "Open a process port to the private network.",
    kind: "create",
    route: "POST /applications/{id}/private-ports",
    path: { id: applicationId },
    body: portBody,
    output: proxy,
  },
  {
    name: "sevalla.networking.private-ports.delete",
    title: "Delete private port",
    description: "Close a private port. Services using it lose access.",
    kind: "delete",
    route: "DELETE /applications/{id}/private-ports/{private_port_id}",
    path: { id: applicationId, private_port_id: uuid("Private port") },
    output: done,
  },
  {
    name: "sevalla.applications.internal-connections.list",
    title: "List application connections",
    description: "List private network connections of an application.",
    kind: "read",
    route: "GET /applications/{id}/internal-connections",
    path: { id: applicationId },
    output: items(connection),
  },
  {
    name: "sevalla.networking.create-internal-connection",
    title: "Connect application privately",
    description:
      "Let an application reach another application or a database over the private network.",
    kind: "create",
    route: "POST /applications/{id}/internal-connections",
    path: { id: applicationId },
    body: connectionBody,
    output: obj({ id: str }),
  },
  {
    name: "sevalla.applications.internal-connections.delete",
    title: "Delete application connection",
    description:
      "Remove a private connection. The application can no longer reach the target.",
    kind: "delete",
    route: "DELETE /applications/{id}/internal-connections/{connection_id}",
    path: { id: applicationId, connection_id },
    output: done,
  },
  {
    name: "sevalla.databases.internal-connections.list",
    title: "List database connections",
    description: "List private network connections of a database.",
    kind: "read",
    route: "GET /databases/{id}/internal-connections",
    path: { id: databaseId },
    output: items(connection),
  },
  {
    name: "sevalla.databases.internal-connections.create",
    title: "Connect database privately",
    description:
      "Connect a database to an application over the private network.",
    kind: "create",
    route: "POST /databases/{id}/internal-connections",
    path: { id: databaseId },
    body: connectionBody,
    output: obj({ id: str }),
  },
  {
    name: "sevalla.databases.internal-connections.delete",
    title: "Delete database connection",
    description:
      "Remove a private connection. The application can no longer reach the database.",
    kind: "delete",
    route: "DELETE /databases/{id}/internal-connections/{connection_id}",
    path: { id: databaseId, connection_id },
    output: done,
  },
];
