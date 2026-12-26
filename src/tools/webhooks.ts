/** Webhooks and their deliveries. */
import { z } from "zod";
import type { ToolDefinition } from "./define.js";
import {
  bool,
  done,
  num,
  obj,
  orNull,
  page,
  paging,
  str,
  uuid,
  webhookId as id,
} from "./schemas.js";

const webhook = obj({
  id: str,
  endpoint: str,
  description: str,
  is_enabled: bool,
  allowed_events: z.array(z.string()).nullish(),
  secret: str,
  old_secret: str,
  old_secret_expired_at: str,
  created_at: str,
});

const delivery = obj({
  id: str,
  event_id: str,
  event_type: str,
  status: str,
  response_status: num,
  response_time_ms: num,
  payload: str,
  response: str,
  sent_at: str,
});

const events = z
  .array(
    z.enum([
      "APP_CREATE",
      "APP_UPDATE",
      "APP_DELETE",
      "APP_DEPLOY",
      "DATABASE_CREATE",
      "DATABASE_UPDATE",
      "DATABASE_DELETE",
      "STATIC_SITE_CREATE",
      "STATIC_SITE_UPDATE",
      "STATIC_SITE_DELETE",
      "STATIC_SITE_DEPLOY",
    ])
  )
  .min(1)
  .describe("Events to send.");
const endpoint = z.url().describe("URL that receives the events.");
const description = z.string().max(255).describe("Note about the webhook.");
const secretNote = "The result includes the signing secret.";

export const webhookTools: ToolDefinition[] = [
  {
    name: "sevalla.webhooks.list",
    title: "List webhooks",
    description: `List webhooks. ${secretNote}`,
    kind: "read",
    route: "GET /webhooks",
    query: paging,
    output: page(webhook),
  },
  {
    name: "sevalla.webhooks.get",
    title: "Get webhook",
    description: `Get one webhook. ${secretNote}`,
    kind: "read",
    route: "GET /webhooks/{id}",
    path: { id },
    output: webhook,
  },
  {
    name: "sevalla.webhooks.create",
    title: "Create webhook",
    description: `Send company events to a URL (at most 10 webhooks). ${secretNote}`,
    kind: "create",
    route: "POST /webhooks",
    body: {
      allowed_events: events,
      endpoint,
      description: description.optional(),
    },
    output: webhook,
  },
  {
    name: "sevalla.webhooks.update",
    title: "Update webhook",
    description: "Overwrite a webhook's events, URL or description.",
    kind: "replace",
    route: "PATCH /webhooks/{id}",
    path: { id },
    body: {
      allowed_events: events.optional(),
      endpoint: endpoint.optional(),
      description: orNull(description),
    },
    output: webhook,
  },
  {
    name: "sevalla.webhooks.delete",
    title: "Delete webhook",
    description: "Delete a webhook. Events are no longer sent.",
    kind: "delete",
    route: "DELETE /webhooks/{id}",
    path: { id },
    output: done,
  },
  {
    name: "sevalla.webhooks.toggle",
    title: "Toggle webhook",
    description: "Enable or disable a webhook.",
    kind: "action",
    route: "POST /webhooks/{id}/toggle",
    path: { id },
    output: webhook,
  },
  {
    name: "sevalla.webhooks.roll-secret",
    title: "Roll webhook secret",
    description:
      "Replace the signing secret and return the new one. The old one stops at once unless expire_in_hours is set.",
    kind: "action",
    route: "POST /webhooks/{id}/roll-secret",
    path: { id },
    body: {
      expire_in_hours: z
        .int()
        .min(0)
        .max(24)
        .optional()
        .describe("Hours the old secret stays valid. Default 0."),
    },
    output: webhook,
  },
  {
    name: "sevalla.webhooks.event-deliveries.list",
    title: "List webhook deliveries",
    description: "List attempts to deliver events, to debug a webhook.",
    kind: "read",
    route: "GET /webhooks/{id}/deliveries",
    path: { id },
    query: paging,
    output: page(delivery),
  },
  {
    name: "sevalla.webhooks.event-deliveries.get",
    title: "Get webhook delivery",
    description: "Get one delivery with payload and response.",
    kind: "read",
    route: "GET /webhooks/{id}/deliveries/{delivery_id}",
    path: { id, delivery_id: uuid("Delivery") },
    output: delivery,
  },
];
