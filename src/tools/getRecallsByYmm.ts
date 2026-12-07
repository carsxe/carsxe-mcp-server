import { z } from "zod";
import { carsxeApiRequest } from "../utils/carsxeApi.js";
import type { CarsXERecallsYmmResponse } from "../types/carsxe.js";
import { formatRecallsYmmResponse } from "../formatters/carsxe.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerGetRecallsByYmmTool(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "get_recalls_by_ymm",
    {
      title: "Get Recalls by Year Make Model",
      description:
        "List safety recalls for a model year, make and model without a VIN: NHTSA campaign, manufacturer, component, summary, consequence, remedy, and park-it or park-outside flags. Results cover the model, not one specific vehicle; for a particular car use get_vehicle_recalls with its VIN, and for bulk checks use submit_recalls_batch. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        year: z
          .string()
          .describe("Four-digit model year, 1900 or later (for example 2019)."),
        make: z.string().describe("Vehicle make (for example Toyota)."),
        model: z.string().describe("Vehicle model (for example Camry)."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ year, make, model }) => {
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

      const data = await carsxeApiRequest<CarsXERecallsYmmResponse>(
        "v1/recalls-ymm",
        { year, make, model },
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to retrieve YMM recall information. Please check the year, make, and model and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatRecallsYmmResponse(data),
          },
        ],
      };
    },
  );
}
