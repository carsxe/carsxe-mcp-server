import { z } from "zod";
import { carsxeApiDelete, carsxeApiPost, carsxeApiRequest } from "../utils/carsxeApi.js";
import { missingKey } from "../utils/missingKey.js";
import type {
  CarsXEWatchlistDashboardResponse,
  CarsXEWatchlistEventsResponse,
  CarsXEWatchlistListResponse,
  CarsXEWatchlistTestResponse,
  CarsXEWatchlistUnregisterResponse,
} from "../types/carsxe.js";
import {
  formatWatchlistDashboardResponse,
  formatWatchlistEventsResponse,
  formatWatchlistListResponse,
  formatWatchlistRegisterResponse,
  formatWatchlistTestResponse,
  formatWatchlistUnregisterResponse,
} from "../formatters/carsxe.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

const vinSchema = z
  .string()
  .regex(/^[A-HJ-NPR-Za-hj-npr-z0-9]{17}$/)
  .describe("17-character VIN (for example 1HGCV1F34LA000001).");

const pageSchema = {
  limit: z
    .number()
    .int()
    .min(1)
    .max(250)
    .optional()
    .describe("Maximum number of results per page, 1 to 250; defaults to 100."),
  cursor: z
    .string()
    .optional()
    .describe("Cursor from the previous page of this tool. Omit for the first page."),
};

function pageParams(limit?: number, cursor?: string): Record<string, string> {
  const params: Record<string, string> = {};
  if (limit !== undefined) params.limit = String(limit);
  if (cursor) params.cursor = cursor;
  return params;
}

export function registerWatchlistTools(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "list_watchlist_vins",
    {
      title: "List Watchlist VINs",
      description:
        "List the VINs this account monitors with VIN Watchlist: vehicle, subscribed events, value alert settings, webhook URL, metadata, and webhook health. Results are paged; pass the returned cursor for the next page. For fleet totals use get_watchlist_dashboard; for past alerts use list_watchlist_events. Requires credit billing. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        ...pageSchema,
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ limit, cursor }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiRequest<CarsXEWatchlistListResponse>(
        "v1/watchlist",
        pageParams(limit, cursor),
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to list watchlist VINs. Please try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatWatchlistListResponse(data),
          },
        ],
      };
    },
  );

  server.registerTool(
    "register_watchlist_vins",
    {
      title: "Register Watchlist VINs",
      description:
        "Start monitoring 1 to 25 VINs and send a webhook on new recalls, recall remedies, or market value changes. A VIN that is already registered is updated with the new settings. Returns each registration with the secret that signs its webhooks; changing the webhook URL creates a new secret. Creates ongoing monitoring: scheduled value_shift checks are billed as Market Value usage until the VIN is removed with unregister_watchlist_vins. Use send_watchlist_test_event to verify the webhook. Requires credit billing. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        vins: z
          .array(vinSchema)
          .min(1)
          .max(25)
          .describe("17-character VINs to monitor, 1 to 25."),
        events: z
          .array(z.enum(["recall_new", "recall_remedy_available", "value_shift"]))
          .min(1)
          .max(3)
          .describe("Events to be alerted about: recall_new, recall_remedy_available, and/or value_shift."),
        webhook_url: z
          .string()
          .url()
          .max(2048)
          .describe("Public HTTPS URL that receives the events."),
        metadata: z
          .record(z.string(), z.unknown())
          .optional()
          .describe("Your own JSON object, sent back with every event (for example a fleet ID)."),
        value_alert: z
          .object({
            interval_days: z
              .number()
              .int()
              .min(1)
              .max(30)
              .optional()
              .describe("Days between value checks, 1 to 30; defaults to 1."),
            threshold_percent: z
              .number()
              .min(0.01)
              .max(100)
              .optional()
              .describe("Value change in percent that triggers an alert, 0.01 to 100; defaults to 5."),
            comparison_days: z
              .number()
              .int()
              .min(1)
              .max(90)
              .optional()
              .describe("Days to look back when comparing values, 1 to 90 and at least interval_days; defaults to 30."),
          })
          .optional()
          .describe("Value alert settings. Only valid with the value_shift event."),
      },
      annotations: {
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ vins, events, webhook_url, metadata, value_alert }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiPost<CarsXEWatchlistListResponse>(
        "v1/watchlist/register",
        { vins, events, webhook_url, metadata, value_alert },
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to register watchlist VINs. Please check the VINs and webhook URL and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatWatchlistRegisterResponse(data),
          },
        ],
      };
    },
  );

  server.registerTool(
    "unregister_watchlist_vins",
    {
      title: "Unregister Watchlist VINs",
      description:
        "Stop monitoring 1 to 25 VINs. Deletes their registrations and cancels their pending webhooks; this cannot be undone, only registered again. VINs that are not on the watchlist are ignored. Returns how many were removed. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        vins: z
          .array(vinSchema)
          .min(1)
          .max(25)
          .describe("17-character VINs to stop monitoring, 1 to 25."),
      },
      annotations: {
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
      },
    },
    async ({ vins }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiDelete<CarsXEWatchlistUnregisterResponse>(
        "v1/watchlist/unregister",
        { vins },
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to unregister watchlist VINs. Please check the VINs and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatWatchlistUnregisterResponse(data),
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_watchlist_dashboard",
    {
      title: "Get Watchlist Dashboard",
      description:
        "Summarize the VINs this account monitors with VIN Watchlist: number of VINs, model-level recall exposure by severity and remedy status, value alerts in the last 30 days, and webhook health. For the VINs themselves use list_watchlist_vins. Requires credit billing. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async () => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiRequest<CarsXEWatchlistDashboardResponse>(
        "v1/watchlist/dashboard",
        {},
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to retrieve watchlist dashboard. Please try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatWatchlistDashboardResponse(data),
          },
        ],
      };
    },
  );

  server.registerTool(
    "send_watchlist_test_event",
    {
      title: "Send Watchlist Test Event",
      description:
        "Queue a signed test event to the webhook of a VIN that is already on the watchlist, to verify the integration. Limited to one test event per minute. Returns the event ID; check its delivery with list_watchlist_events. Requires credit billing. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        vin: vinSchema,
      },
      annotations: {
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ vin }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiPost<CarsXEWatchlistTestResponse>(
        "v1/watchlist/test",
        { vin },
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to send watchlist test event. Please check the VIN and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatWatchlistTestResponse(data),
          },
        ],
      };
    },
  );

  server.registerTool(
    "list_watchlist_events",
    {
      title: "List Watchlist Events",
      description:
        "List VIN Watchlist events, newest first: event type, VIN, recall or value details, and webhook delivery status with attempts and HTTP status. Use to see recent alerts or debug webhook delivery. Results are paged; pass the returned cursor for the next page. Requires credit billing. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        ...pageSchema,
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ limit, cursor }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiRequest<CarsXEWatchlistEventsResponse>(
        "v1/watchlist/events",
        pageParams(limit, cursor),
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to list watchlist events. Please try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatWatchlistEventsResponse(data),
          },
        ],
      };
    },
  );
}
