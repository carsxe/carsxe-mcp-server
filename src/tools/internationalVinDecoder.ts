import { z } from "zod";
import { carsxeApiRequest } from "../utils/carsxeApi.js";
import { CarsXEInternationalVinDecoderResponse } from "../types/carsxe.js";
import { formatInternationalVinDecoderResponse } from "../formatters/carsxe.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerInternationalVinDecoderTool(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "decode_international_vin",
    {
      title: "Decode International VIN",
      description: "Decode an international (non-US) 17-character VIN: make, model, year, body, series, fuel type, gears, emission standard, manufacturer and plant country, seats, doors and axles, brakes, suspension, wheel size, and key dimensions in millimetres. Use for non-US VINs; for US VINs use get_vehicle_specs, which also returns equipment, colors and warranties. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        vin: z
          .string()
          .min(17)
          .max(17)
          .describe("17-character international VIN to decode."),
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
          content: [
            {
              type: "text",
              text: "❌ API key not provided. Please ensure X-API-Key header is set.",
            },
          ],
        };
      }

      const data =
        await carsxeApiRequest<CarsXEInternationalVinDecoderResponse>(
          "v1/international-vin-decoder",
          { vin },
          apiKey,
        );
      if (!data || !data.success) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to decode international VIN. Please check the VIN and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatInternationalVinDecoderResponse(data),
          },
        ],
      };
    },
  );
}
