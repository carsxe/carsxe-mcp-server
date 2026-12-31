import { z } from "zod";
import { carsxeApiPost, carsxeApiRequest } from "../utils/carsxeApi.js";
import { missingKey } from "../utils/missingKey.js";
import type {
  CarsXERecallCampaignResponse,
  CarsXERecallCampaignsBulkResponse,
} from "../types/carsxe.js";
import {
  formatRecallCampaignResponse,
  formatRecallCampaignsBulkResponse,
} from "../formatters/carsxe.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerRecallCampaignTools(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "get_recall_campaign",
    {
      title: "Get Recall Campaign",
      description:
        "Look up a manufacturer recall or service campaign code (for example Volkswagen 37M2) and get the campaign behind it: class, description, NHTSA campaign number, component, affected models and model years, and match confidence. Use when you have a code from a dealer or a service record; for the recalls of a specific vehicle use get_vehicle_recalls, and for several codes of one make use get_recall_campaigns_bulk. Costs 5 credits by default; managed or enterprise pricing can differ. A code that is not found is not charged. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        make: z
          .string()
          .min(1)
          .max(120)
          .describe("Vehicle manufacturer (for example Volkswagen)."),
        code: z
          .string()
          .min(1)
          .max(64)
          .describe("Manufacturer campaign code (for example 37M2)."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ make, code }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiRequest<CarsXERecallCampaignResponse>(
        "v1/recalls-campaigns",
        { make, code },
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to retrieve recall campaign. Please check the make and code and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatRecallCampaignResponse(data),
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_recall_campaigns_bulk",
    {
      title: "Get Recall Campaigns in Bulk",
      description:
        "Look up 1 to 100 manufacturer campaign codes of one make in a single call. Returns each matched campaign with its class, description, NHTSA campaign number, component, models and model years, then lists the codes with no match. Results come back immediately; there is no batch to poll. For one code use get_recall_campaign; to check VINs for recalls in bulk use submit_recalls_batch. Costs 5 credits per matched code by default; managed or enterprise pricing can differ. Repeated and unmatched codes are not charged. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        make: z
          .string()
          .min(1)
          .max(120)
          .describe("Vehicle manufacturer that all codes belong to (for example Volkswagen)."),
        codes: z
          .array(z.string().min(1).max(64))
          .min(1)
          .max(100)
          .describe("Manufacturer campaign codes, 1 to 100 (for example 24TT and 37M2)."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ make, codes }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiPost<CarsXERecallCampaignsBulkResponse>(
        "v1/recalls-campaigns/bulk",
        { make, codes },
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to retrieve recall campaigns. Please check the make and codes and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatRecallCampaignsBulkResponse(data),
          },
        ],
      };
    },
  );
}
