import { z } from "zod";
import { carsxeApiRequest } from "../utils/carsxeApi.js";
import { CarsXEMarketValueResponse } from "../types/carsxe.js";
import { formatMarketValueResponse } from "../formatters/carsxe.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { toMarketValueCard } from "../ui/cards.js";

export function registerGetMarketValueTool(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "get_market_value",
    {
      title: "Get Market Value",
      description:
        "Estimate a vehicle's market value from its VIN: retail values by condition (excellent, clean, average, rough) and trade-in values (clean, average, rough), plus MSRP, series, style, and publish date. Pass mileage, state and condition to adjust the estimate. Use for pricing a specific VIN; for title brands, salvage or insurance records use get_vehicle_history. Returns a Markdown report plus structuredContent (retail and trade-in bands) that render_market_value accepts. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        vin: z
          .string()
          .min(17)
          .max(17)
          .describe("17-character VIN of the vehicle to value."),
        state: z
          .string()
          .optional()
          .describe("US state abbreviation (for example CA)."),
        mileage: z
          .number()
          .optional()
          .describe("Current odometer mileage of the vehicle, used to adjust the estimate."),
        condition: z
          .enum(["excellent", "clean", "average", "rough"])
          .optional()
          .describe("Overall condition used to adjust the estimate: excellent, clean, average, or rough."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ vin, state, mileage, condition }) => {
      const params: Record<string, string> = { vin };
      if (state) params.state = state;
      if (mileage !== undefined) params.mileage = String(mileage);
      if (condition) params.condition = condition;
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

      const data = await carsxeApiRequest<CarsXEMarketValueResponse>(
        "v2/marketvalue",
        params,
        apiKey,
      );
      if (!data) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "❌ Failed to retrieve market value. Please check the VIN and try again.",
            },
          ],
        };
      }
      const structuredContent = toMarketValueCard(data);
      return {
        structuredContent,
        content: [
          {
            type: "text",
            text: formatMarketValueResponse(data),
          },
        ],
      };
    },
  );
}
