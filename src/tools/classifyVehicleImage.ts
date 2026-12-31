import { z } from "zod";
import { carsxeApiPost } from "../utils/carsxeApi.js";
import { missingKey } from "../utils/missingKey.js";
import type { CarsXEDimensionsResponse } from "../types/carsxe.js";
import { formatDimensionsResponse } from "../formatters/carsxe.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerClassifyVehicleImageTool(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "classify_vehicle_from_image",
    {
      title: "Classify Vehicle from Image",
      description:
        "Get a vehicle's measurements, parking category, and weight class from a photo that shows exactly one readable US license plate: the plate is read, decoded to a VIN, and matched to its specifications. Takes a direct image URL, not a file upload. If you already have the VIN or plate use get_vehicle_dimensions; to only read the plate use read_license_plate_from_image. Costs 9 credits by default; managed or enterprise pricing can differ. A photo without a usable plate is not charged. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        imageUrl: z
          .string()
          .url()
          .describe("Direct public URL of an image showing exactly one US license plate."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ imageUrl }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiPost<CarsXEDimensionsResponse>(
        "v1/vehicle/classify",
        { upload_url: imageUrl },
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to classify vehicle. Please check the image URL and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatDimensionsResponse(data, "❌ Failed to classify vehicle."),
          },
        ],
      };
    },
  );
}
