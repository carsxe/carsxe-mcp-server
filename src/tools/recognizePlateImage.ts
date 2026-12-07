import { z } from "zod";
import { CarsXEPlateRecognitionResponse } from "../types/carsxe.js";
import { formatPlateRecognitionResponse } from "../formatters/carsxe.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildCarsxeUrl } from "../utils/carsxeApi.js";
import * as dotenv from "dotenv";
// import * as path from "path";
// import { fileURLToPath } from "url";

// const __filename = fileURLToPath(import.meta.url);
// const __dirname = path.dirname(__filename);

// dotenv.config({ path: path.join(__dirname, "../../.env") });

export function registerRecognizePlateImageTool(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "read_license_plate_from_image",
    {
      title: "Read License Plate from Image",
      description:
        "Detect and read license plate(s) in a vehicle photo using image recognition: returns each plate's best reading with confidence, region, vehicle type, bounding box, and other candidate readings, plus processing time. Takes a direct image URL, not a file upload. To turn a plate into a vehicle, pass the plate and its state to decode_license_plate; for a VIN label use extract_vin_from_image. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        imageUrl: z
          .string()
          .url()
          .describe("Direct URL of an image showing the vehicle's license plate."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ imageUrl }) => {
      if (!imageUrl) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Plate recognition failed. Image URL is required.",
            },
          ],
        };
      }
      // POST request with body as imageUrl
      const apiKey = getApiKey();
      console.log(
        "apiKey recognizePlateImage",
        apiKey ? `***${apiKey.slice(-4)}` : "null",
      );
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

      const url = buildCarsxeUrl("platerecognition", apiKey);
      let data: CarsXEPlateRecognitionResponse | null = null;
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "text/plain" },
          body: imageUrl,
        });
        if (!response.ok)
          throw new Error(`HTTP error! status: ${response.status}`);
        data = await response.json();
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `❌ Plate recognition failed. ${
                error instanceof Error
                  ? error.message
                  : String(error) || "Unknown error."
              }`,
            },
          ],
        };
      }
      if (!data || !data.success) {
        return {
          content: [
            {
              type: "text",
              text: `❌ Plate recognition failed. ${
                data?.message || "Unknown error."
              }`,
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatPlateRecognitionResponse(data),
          },
        ],
      };
    },
  );
}
