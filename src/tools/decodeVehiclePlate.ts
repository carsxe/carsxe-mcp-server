import { z } from "zod";
import { carsxeApiRequest } from "../utils/carsxeApi.js";
import { CarsXEPlateDecoderResponse } from "../types/carsxe.js";
import { formatPlateDecoderResponse } from "../formatters/carsxe.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerDecodeVehiclePlateTool(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "decode_license_plate",
    {
      title: "Decode License Plate",
      description:
        "Resolve a license plate to its vehicle: returns the VIN plus year, make, model, trim, style, body, color, engine, fuel, drive type, transmission, and assembly. Use when you have a plate and its state but no VIN, then pass the returned VIN to get_vehicle_specs, get_vehicle_history or get_vehicle_recalls. If the plate is only visible in a photo, run read_license_plate_from_image first. A failed lookup returns a ❌ text message asking you to check the plate and state. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        plate: z.string().min(1).describe("License plate number exactly as shown on the plate."),
        state: z
          .string()
          .min(2)
          .max(2)
          .describe("Two-letter state abbreviation of the plate's issuing state (for example CA)."),
        country: z
          .string()
          .min(2)
          .max(2)
          .default("US")
          .describe("Two-letter country code of the plate; defaults to US."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ plate, state, country }) => {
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

      const data = await carsxeApiRequest<CarsXEPlateDecoderResponse>(
        "v2/platedecoder",
        { plate, state, country },
        apiKey,
      );
      if (!data || !data.success) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to decode license plate. Please check the plate and state.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatPlateDecoderResponse(data),
          },
        ],
      };
    },
  );
}
