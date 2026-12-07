import { z } from "zod";
import { carsxeApiRequest } from "../utils/carsxeApi.js";
import { CarsXEHistoryResponse } from "../types/carsxe.js";
import { formatHistoryResponse } from "../formatters/carsxe.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerGetVehicleHistoryTool(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "get_vehicle_history",
    {
      title: "Get Vehicle History",
      description: "Get a vehicle history report for a VIN: brand records, current title information, historic titles, insurance records, and junk and salvage records. Use when checking a used vehicle's past; for open safety recalls use get_vehicle_recalls, for lien or theft events use check_lien_and_theft, and for value use get_market_value. Returns a Markdown report. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        vin: z
          .string()
          .min(17)
          .max(17)
          .describe("17-character VIN of the vehicle."),
        format: z
          .string()
          .optional()
          .describe("Upstream response format: json (default) or xml."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ vin, format }) => {
      const params: Record<string, string> = { vin };
      if (format) params.format = format;
      const apiKey = getApiKey();
      if (!apiKey) {
        return {
          content: [
            {
              type: "text",
              text: "❌ API key not provided. Please ensure X-API-Key header is set.",
            },
          ],
        };
      }

      const data = await carsxeApiRequest<CarsXEHistoryResponse>(
        "history",
        params,
        apiKey,
      );
      if (!data || !data.success) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to retrieve vehicle history. Please check the VIN and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatHistoryResponse(data),
          },
        ],
      };
    },
  );
}
