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
        "Resolve a license plate to its vehicle: returns the VIN plus year, make, model, trim, style, body, color, engine, fuel, drive type, transmission, and assembly. Use when you have a plate but no VIN, then pass the returned VIN to get_vehicle_specs, get_vehicle_history or get_vehicle_recalls. If the plate is only visible in a photo, run read_license_plate_from_image first. A failed lookup returns a ❌ text message asking you to check the plate and state. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        plate: z.string().min(1).describe("License plate number exactly as shown on the plate."),
        state: z
          .string()
          .min(2)
          .max(3)
          .optional()
          .describe(
            "State or province code of the plate (for example CA, ON or NSW). Always pass it for US plates when known. Required for Australia and Canada.",
          ),
        country: z
          .string()
          .min(2)
          .max(2)
          .default("US")
          .describe("Two-letter country code of the plate; defaults to US."),
        district: z
          .string()
          .min(1)
          .optional()
          .describe(
            "District of the registration. Required for Pakistan plates from Khyber-Pakhtunkhwa.",
          ),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ plate, state, country, district }) => {
      const params: Record<string, string> = { plate, country };
      if (state) params.state = state;
      if (district) params.district = district;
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
        params,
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
