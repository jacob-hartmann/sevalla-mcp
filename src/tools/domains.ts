/** Custom and system domains of applications and static sites. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import {
  applicationId,
  domain,
  domainId as domain_id,
  done,
  page,
  paging,
  siteId,
} from "./schemas.js";

/** Applications and static sites expose the same domain operations. */
const domainBody = {
  domain_name: z
    .string()
    .min(1)
    .describe("Domain to add, e.g. www.example.com."),
  is_wildcard: z.boolean().optional().describe("Also serve all subdomains."),
  custom_ssl_cert: z
    .string()
    .optional()
    .describe("PEM certificate, to use your own."),
  custom_ssl_key: z
    .string()
    .optional()
    .describe("PEM private key for that certificate. Secret."),
};

const rename = {
  name: z.string().min(1).describe("New subdomain of the system domain."),
};

export const domainTools: ToolDefinition[] = [
  {
    name: "sevalla.applications.domains.list",
    title: "List application domains",
    description:
      "List an application's domains with verification status and DNS records.",
    kind: "read",
    route: "GET /applications/{id}/domains",
    path: { id: applicationId },
    query: paging,
    output: page(domain),
  },
  {
    name: "sevalla.applications.domains.get",
    title: "Get application domain",
    description:
      "Get one domain, including the DNS records to create and any errors.",
    kind: "read",
    route: "GET /applications/{id}/domains/{domain_id}",
    path: { id: applicationId, domain_id },
    output: domain,
  },
  {
    name: "sevalla.applications.domains.add",
    title: "Add application domain",
    description:
      "Add a custom domain to an application. Create the returned DNS records, then call sevalla.applications.domains.refresh-status.",
    kind: "create",
    route: "POST /applications/{id}/domains",
    path: { id: applicationId },
    body: domainBody,
    output: domain,
  },
  {
    name: "sevalla.applications.domains.update",
    title: "Rename system domain",
    description:
      "Change the Sevalla-provided domain of an application. The old address stops working.",
    kind: "replace",
    route: "PATCH /applications/{id}/domains/{domain_id}",
    path: { id: applicationId, domain_id },
    body: rename,
    output: domain,
  },
  {
    name: "sevalla.applications.domains.delete",
    title: "Delete application domain",
    description: "Remove a domain. The application stops answering on it.",
    kind: "delete",
    route: "DELETE /applications/{id}/domains/{domain_id}",
    path: { id: applicationId, domain_id },
    output: done,
  },
  {
    name: "sevalla.applications.domains.refresh-status",
    title: "Check domain status",
    description:
      "Re-check DNS and certificate status of a domain. Asynchronous.",
    kind: "ensure",
    route: "POST /applications/{id}/domains/{domain_id}/refresh-status",
    path: { id: applicationId, domain_id },
    output: done,
  },
  {
    name: "sevalla.applications.domains.set-primary",
    title: "Set primary domain",
    description: "Make a verified domain the primary one of an application.",
    kind: "replace",
    route: "POST /applications/{id}/domains/{domain_id}/set-primary",
    path: { id: applicationId, domain_id },
    output: done,
  },
  {
    name: "sevalla.applications.domains.toggle",
    title: "Toggle system domain",
    description:
      "Enable or disable the Sevalla-provided domain. Disabling it cuts traffic to that address.",
    kind: "action",
    route: "POST /applications/{id}/domains/{domain_id}/toggle",
    path: { id: applicationId, domain_id },
    output: done,
  },
  {
    name: "sevalla.static-sites.domains.list",
    title: "List static site domains",
    description:
      "List a static site's domains with verification status and DNS records.",
    kind: "read",
    route: "GET /static-sites/{id}/domains",
    path: { id: siteId },
    query: paging,
    output: page(domain),
  },
  {
    name: "sevalla.static-sites.domains.get",
    title: "Get static site domain",
    description:
      "Get one domain, including the DNS records to create and any errors.",
    kind: "read",
    route: "GET /static-sites/{id}/domains/{domain_id}",
    path: { id: siteId, domain_id },
    output: domain,
  },
  {
    name: "sevalla.static-sites.domains.add",
    title: "Add static site domain",
    description:
      "Add a custom domain to a static site. Create the returned DNS records, then call sevalla.static-sites.domains.refresh-status.",
    kind: "create",
    route: "POST /static-sites/{id}/domains",
    path: { id: siteId },
    body: domainBody,
    output: domain,
  },
  {
    name: "sevalla.static-sites.domains.update",
    title: "Rename static system domain",
    description:
      "Change the Sevalla-provided domain of a static site. The old address stops working.",
    kind: "replace",
    route: "PATCH /static-sites/{id}/domains/{domain_id}",
    path: { id: siteId, domain_id },
    body: rename,
    output: domain,
  },
  {
    name: "sevalla.static-sites.domains.delete",
    title: "Delete static site domain",
    description: "Remove a domain. The site stops answering on it.",
    kind: "delete",
    route: "DELETE /static-sites/{id}/domains/{domain_id}",
    path: { id: siteId, domain_id },
    output: done,
  },
  {
    name: "sevalla.static-sites.domains.refresh-status",
    title: "Check static domain status",
    description:
      "Re-check DNS and certificate status of a domain. Asynchronous.",
    kind: "ensure",
    route: "POST /static-sites/{id}/domains/{domain_id}/refresh-status",
    path: { id: siteId, domain_id },
    output: done,
  },
  {
    name: "sevalla.static-sites.domains.set-primary",
    title: "Set primary static domain",
    description: "Make a verified domain the primary one of a static site.",
    kind: "replace",
    route: "POST /static-sites/{id}/domains/{domain_id}/set-primary",
    path: { id: siteId, domain_id },
    output: done,
  },
  {
    name: "sevalla.static-sites.domains.toggle",
    title: "Toggle static system domain",
    description:
      "Enable or disable the Sevalla-provided domain. Disabling it cuts traffic to that address.",
    kind: "action",
    route: "POST /static-sites/{id}/domains/{domain_id}/toggle",
    path: { id: siteId, domain_id },
    output: done,
  },
];
