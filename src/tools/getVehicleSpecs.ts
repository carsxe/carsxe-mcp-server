import { z } from "zod";
import { carsxeApiRequest } from "../utils/carsxeApi.js";
import { CarsXESpecsResponse } from "../types/carsxe.js";
import { formatVehicleSpecsResponse } from "../formatters/carsxe.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { toVehicleCard } from "../ui/cards.js";

export function registerGetVehicleSpecsTool(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "get_vehicle_specs",
    {
      title: "Get Vehicle Specs",
      description:
        "Look up factory specifications for a vehicle from its 17-character VIN: year, make, model and trim, engine and drivetrain, fuel economy, dimensions, standard equipment, colors, and warranties. Use when you already have the VIN; with only a plate use decode_license_plate, for an international VIN use decode_international_vin, and with no VIN use get_year_make_model. Returns a Markdown report plus structuredContent (vin, year, make, model, trim, engine, drivetrain, MPG, MSRP and more) that render_vehicle_card accepts. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        vin: z
          .string()
          .min(17)
          .max(17)
          .describe("17-character VIN of the vehicle (for example WBAFR7C57CC811956)."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ vin }) => {
      const apiKey = getApiKey();
      console.log(
        "apiKey getVehicleSpecs",
        apiKey ? `***${apiKey.slice(-4)}` : "null",
      );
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

      const specsData = await carsxeApiRequest<CarsXESpecsResponse>(
        "specs",
        {
          vin,
        },
        apiKey,
      );
      if (!specsData || !specsData.success) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "❌ Failed to retrieve vehicle specifications. Please check the VIN and try again.",
            },
          ],
        };
      }
      const structuredContent = toVehicleCard(specsData);
      return {
        structuredContent,
        content: [
          {
            type: "text",
            text: formatVehicleSpecsResponse(specsData),
          },
        ],
      };
    },
  );
}
