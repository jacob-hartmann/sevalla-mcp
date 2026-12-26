/**
 * Read-only resources for the account's main objects. Single objects that would
 * carry secrets (buckets, webhooks) are left to tools.
 */
import {
  type McpServer,
  ResourceNotFoundError,
  ResourceTemplate,
} from "@modelcontextprotocol/server";
import { type SevallaClient, SevallaClientError } from "../sevalla/client.js";
import { toStructured } from "../tools/define.js";

interface Collection {
  /** Tool group that must be enabled. */
  group: string;
  /** Path segment in both the URI and the API. */
  path: string;
  one: string;
  title: string;
  /** Whether `sevalla://{path}/{id}` is offered. */
  item: boolean;
}

export const COLLECTIONS: readonly Collection[] = [
  {
    group: "applications",
    path: "applications",
    one: "application",
    title: "Application",
    item: true,
  },
  {
    group: "databases",
    path: "databases",
    one: "database",
    title: "Database",
    item: true,
  },
  {
    group: "static-sites",
    path: "static-sites",
    one: "static-site",
    title: "Static site",
    item: true,
  },
  {
    group: "pipelines",
    path: "pipelines",
    one: "pipeline",
    title: "Pipeline",
    item: true,
  },
  {
    group: "projects",
    path: "projects",
    one: "project",
    title: "Project",
    item: true,
  },
  {
    group: "load-balancers",
    path: "load-balancers",
    one: "load-balancer",
    title: "Load balancer",
    item: true,
  },
  {
    group: "object-storage",
    path: "object-storage",
    one: "bucket",
    title: "Bucket",
    item: false,
  },
  {
    group: "account",
    path: "users",
    one: "user",
    title: "Company user",
    item: false,
  },
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Summary {
  id?: unknown;
  display_name?: unknown;
  name?: unknown;
}

/** IDs whose ID or name matches what was typed. Failures give no suggestions. */
export async function completeIds(
  getClient: () => SevallaClient,
  path: string,
  typed: string
): Promise<string[]> {
  try {
    const list = (await getClient().request({
      method: "GET",
      path: `/${path}`,
      query: { limit: 100 },
    })) as { data?: Summary[] };
    const needle = typed.toLowerCase();
    return (list.data ?? [])
      .filter((entry) =>
        [entry.id, entry.display_name, entry.name].some(
          (value) =>
            typeof value === "string" && value.toLowerCase().includes(needle)
        )
      )
      .flatMap((entry) => (typeof entry.id === "string" ? [entry.id] : []))
      .slice(0, 100);
  } catch {
    return [];
  }
}

async function read(
  getClient: () => SevallaClient,
  uri: URL,
  path: string
): Promise<{ contents: { uri: string; mimeType: string; text: string }[] }> {
  try {
    const data = await getClient().request({ method: "GET", path });
    return {
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(toStructured(data)),
        },
      ],
    };
  } catch (error) {
    if (error instanceof SevallaClientError && error.code === "NOT_FOUND") {
      throw new ResourceNotFoundError(uri.href);
    }
    throw error;
  }
}

export function registerResources(
  server: McpServer,
  groups: ReadonlySet<string>,
  getClient: () => SevallaClient
): void {
  for (const { group, path, one, title, item } of COLLECTIONS) {
    if (!groups.has(group)) continue;

    server.registerResource(
      path,
      `sevalla://${path}`,
      {
        title: `${title} list`,
        description: `Sevalla ${path.replaceAll("-", " ")} visible to the API key (first page).`,
        mimeType: "application/json",
      },
      (uri) => read(getClient, uri, `/${path}`)
    );

    if (!item) continue;
    server.registerResource(
      one,
      new ResourceTemplate(`sevalla://${path}/{id}`, {
        list: undefined,
        complete: { id: (typed) => completeIds(getClient, path, typed) },
      }),
      {
        title,
        description: `One Sevalla ${one.replaceAll("-", " ")} by ID.`,
        mimeType: "application/json",
      },
      (uri, variables) => {
        const id = String(variables["id"]);
        if (!UUID.test(id)) throw new ResourceNotFoundError(uri.href);
        return read(getClient, uri, `/${path}/${id}`);
      }
    );
  }
}
