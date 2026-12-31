import { z } from "zod";
import { carsxeApiRequest } from "../utils/carsxeApi.js";
import { missingKey } from "../utils/missingKey.js";
import type { CarsXEDimensionsResponse } from "../types/carsxe.js";
import { formatDimensionsResponse } from "../formatters/carsxe.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

/** Returns the only lookup that was used, or null when none, several, or an incomplete one was. */
function lookupParams(
  lookups: Record<string, string | undefined>[],
): Record<string, string> | null {
  const used = lookups.filter((lookup) => Object.values(lookup).some(Boolean));
  if (used.length !== 1 || !Object.values(used[0]).every(Boolean)) return null;
  return used[0] as Record<string, string>;
}

export function registerGetVehicleDimensionsTool(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "get_vehicle_dimensions",
    {
      title: "Get Vehicle Dimensions",
      description:
        "Get a vehicle's measurements and size class: length, width, height, wheelbase, weights, cargo volume, parking category, weight class, fuel economy and range, EV charging, towing, and payload. Identify the vehicle in exactly one way: vin, or US plate and state, or year, make, model, and trim. If a trim matches several styles it returns a ❌ message listing the full trims to retry with. For a plate photo use classify_vehicle_from_image; for full factory specs use get_vehicle_specs. Costs 2 credits for a VIN or 7 credits for a plate by default; managed or enterprise pricing can differ. A year, make, model, and trim lookup is billed as a Year Make Model call. Only successful lookups are charged. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        vin: z
          .string()
          .min(17)
          .max(17)
          .optional()
          .describe("17-character VIN of the vehicle. Do not combine with other fields."),
        plate: z
          .string()
          .min(1)
          .optional()
          .describe("US license plate number. Requires state."),
        state: z
          .string()
          .min(2)
          .max(2)
          .optional()
          .describe("Two-letter US state abbreviation of the plate (for example CA)."),
        year: z
          .string()
          .optional()
          .describe("Four-digit model year (for example 2024). Requires make, model, and trim."),
        make: z.string().optional().describe("Vehicle make (for example Toyota)."),
        model: z.string().optional().describe("Vehicle model (for example Tacoma)."),
        trim: z.string().optional().describe("Vehicle trim (for example SR5)."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ vin, plate, state, year, make, model, trim }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const params = lookupParams([
        { vin },
        { plate, state },
        { year, make, model, trim },
      ]);
      if (!params) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Provide exactly one of: vin; plate and state; or year, make, model, and trim.",
            },
          ],
        };
      }

      const data = await carsxeApiRequest<CarsXEDimensionsResponse>(
        "v1/vehicle/dimensions",
        params,
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to retrieve vehicle dimensions. Please check the vehicle details and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatDimensionsResponse(data),
          },
        ],
      };
    },
  );
}
