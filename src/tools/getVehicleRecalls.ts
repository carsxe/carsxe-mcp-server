import { z } from "zod";
import { carsxeApiRequest } from "../utils/carsxeApi.js";
import { CarsXERecallsResponse } from "../types/carsxe.js";
import { formatRecallsResponse } from "../formatters/carsxe.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { toRecallsCard } from "../ui/cards.js";

export function registerGetVehicleRecallsTool(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "get_vehicle_recalls",
    {
      title: "Get Vehicle Recalls",
      description:
        "List safety recalls for one VIN: NHTSA campaign ID, issue date, component, description, do-not-drive flag, and remedy and parts availability. Use for a known VIN; with only year, make and model use get_recalls_by_ymm, and for many VINs use submit_recalls_batch. Returns a Markdown report plus structuredContent (hasRecalls, recallCount, recalls[]) that render_recalls accepts. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        vin: z
          .string()
          .min(17)
          .max(17)
          .describe("17-character VIN of the vehicle to check."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ vin }) => {
      const apiKey = getApiKey();
      if (!apiKey) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "❌ API key not provided. Please ensure X-API-Key header is set.",
            },
          ],
        };
      }

      const data = await carsxeApiRequest<CarsXERecallsResponse>(
        "v1/recalls",
        {
          vin,
        },
        apiKey,
      );
      if (!data) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "❌ Failed to retrieve recall information. Please check the VIN and try again.",
            },
          ],
        };
      }
      const structuredContent = toRecallsCard(data);
      return {
        structuredContent,
        content: [
          {
            type: "text",
            text: formatRecallsResponse(data),
          },
        ],
      };
    },
  );
}
