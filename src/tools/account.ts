/** The company behind the API key: validation, users and connected Git hosts. */
import type { ToolDefinition } from "./define.js";
import { dataList, items, obj, str } from "./schemas.js";

export const accountTools: ToolDefinition[] = [
  {
    name: "sevalla.validate",
    title: "Validate API key",
    description:
      "Check that the configured API key works and see its company and expiry.",
    kind: "read",
    route: "GET /api-keys/validate",
    output: obj({ name: str, company_id: str, status: str, expires_at: str }),
  },
  {
    name: "sevalla.company.users",
    title: "List company users",
    description: "List the people in the company.",
    kind: "read",
    route: "GET /users",
    output: dataList(obj({ id: str, email: str, full_name: str })),
  },
  {
    name: "sevalla.git.providers",
    title: "List Git providers",
    description: "List Git hosts with the links to connect or manage them.",
    kind: "read",
    route: "GET /git/providers",
    output: items(
      obj({
        provider: str,
        display_name: str,
        connect_url: str,
        settings_url: str,
      })
    ),
  },
];
