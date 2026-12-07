import { z } from "zod";
import { carsxeApiRequest } from "../utils/carsxeApi.js";
import { CarsXEImagesResponse } from "../types/carsxe.js";
import { formatImagesResponse } from "../formatters/carsxe.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerGetVehicleImagesTool(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "get_vehicle_images",
    {
      title: "Get Vehicle Images",
      description: "Search for photos of a vehicle model by make and model, optionally filtered by year, trim, color, angle, photo type, size, transparent background, and usage license. Returns up to five images as links (full image, thumbnail, source page) with type, dimensions, size and publish date, and notes how many more matched. Shows what a model looks like; it does not identify a specific car, so use get_vehicle_specs or decode_license_plate for that. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        make: z.string().describe("Vehicle make (for example Toyota)."),
        model: z.string().describe("Vehicle model (for example Camry)."),
        year: z.string().optional().describe("Model year (for example 2020)."),
        trim: z.string().optional().describe("Trim level (for example XLE)."),
        color: z.string().optional().describe("Vehicle color (for example red)."),
        transparent: z
          .boolean()
          .optional()
          .describe("Set true to request images with a transparent background."),
        angle: z
          .string()
          .optional()
          .describe("Camera angle: front, side, or back."),
        photoType: z
          .string()
          .optional()
          .describe("Photo type: interior, exterior, or engine."),
        size: z
          .string()
          .optional()
          .describe("Image size: Small, Medium, Large, Wallpaper, or All."),
        license: z
          .string()
          .optional()
          .describe("Usage license filter: Public, Share, ShareCommercially, Modify, or ModifyCommercially."),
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
    async (params) => {
      // Convert all params to string for the API
      const stringParams: Record<string, string> = {};
      for (const [key, value] of Object.entries(params)) {
        if (typeof value === "boolean") {
          stringParams[key] = value ? "true" : "false";
        } else if (value !== undefined) {
          stringParams[key] = String(value);
        }
      }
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

      const data = await carsxeApiRequest<CarsXEImagesResponse>(
        "images",
        stringParams,
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to retrieve images. Please check your parameters and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatImagesResponse(data),
          },
        ],
      };
    },
  );
}
