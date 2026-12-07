import { z } from "zod";
import { CarsXEVinOcrResponse } from "../types/carsxe.js";
import { formatVinOcrResponse } from "../formatters/carsxe.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildCarsxeUrl } from "../utils/carsxeApi.js";
import * as dotenv from "dotenv";
// import * as path from "path";
// import { fileURLToPath } from "url";

// const __filename = fileURLToPath(import.meta.url);
// const __dirname = path.dirname(__filename);

// dotenv.config({ path: path.join(__dirname, "../../.env") });

export function registerVinOcrTool(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "extract_vin_from_image",
    {
      title: "Extract VIN from Image",
      description:
        "Read a VIN from a photo or scan using OCR: returns the VIN, confidence percentage, bounding box, and candidate readings. Takes a direct image URL, not a file upload. Check the result, then pass the VIN to get_vehicle_specs or another VIN tool. For license plates in a photo use read_license_plate_from_image. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        imageUrl: z
          .string()
          .url()
          .describe("Direct URL of an image (photo or scan) showing the vehicle's VIN."),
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
              text: "❌ VIN OCR failed. Image URL is required.",
            },
          ],
        };
      }
      // POST request with body as imageUrl
      const apiKey = getApiKey();
      console.log("apiKey vinOcr", apiKey ? `***${apiKey.slice(-4)}` : "null");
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

      const url = buildCarsxeUrl("vinocr", apiKey);
      let data: CarsXEVinOcrResponse | null = null;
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
              text: `❌ VIN OCR failed. ${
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
              text: `❌ VIN OCR failed. ${data?.message || "Unknown error."}`,
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatVinOcrResponse(data),
          },
        ],
      };
    },
  );
}
