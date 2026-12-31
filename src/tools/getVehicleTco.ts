import { z } from "zod";
import { carsxeApiRequest } from "../utils/carsxeApi.js";
import { missingKey } from "../utils/missingKey.js";
import type { CarsXETcoResponse } from "../types/carsxe.js";
import { formatTcoResponse } from "../formatters/carsxe.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerGetVehicleTcoTool(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "get_vehicle_tco",
    {
      title: "Get Vehicle Total Cost of Ownership",
      description:
        "Project the total cost of owning a vehicle in the US from its 17-character VIN, ZIP code, and yearly mileage: depreciation, fuel or energy, insurance, maintenance, and registration in constant US dollars, with monthly average, cost per mile and km, percentile against similar models, and an EV comparison when one exists. Use for budgeting or comparing running costs; for today's price only use get_market_value. Costs 25 credits per successful report by default; managed or enterprise pricing can differ. Available on request. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        vin: z
          .string()
          .min(17)
          .max(17)
          .describe("17-character VIN of the vehicle (for example 4T1BF1FK6HU280187)."),
        zip: z
          .string()
          .regex(/^[0-9]{5}$/)
          .describe("5-digit US ZIP code where the vehicle is kept (for example 20878)."),
        annual_miles: z
          .number()
          .int()
          .min(0)
          .max(1000000)
          .describe("Miles driven per year (for example 12000)."),
        years: z
          .number()
          .int()
          .min(1)
          .max(30)
          .optional()
          .describe("Number of years to project, 1 to 30; defaults to 5."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ vin, zip, annual_miles, years }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const params: Record<string, string> = {
        vin,
        zip,
        annual_miles: String(annual_miles),
      };
      if (years !== undefined) params.years = String(years);

      const data = await carsxeApiRequest<CarsXETcoResponse>(
        "v1/vehicle/tco",
        params,
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to retrieve total cost of ownership. Please check the VIN and ZIP and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatTcoResponse(data),
          },
        ],
      };
    },
  );
}
