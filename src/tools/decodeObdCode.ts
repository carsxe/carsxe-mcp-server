import { z } from "zod";
import { CarsXEObdCodeResponse } from "../types/carsxe.js";
import { formatObdCodeResponse } from "../formatters/carsxe.js";
import { carsxeApiRequest } from "../utils/carsxeApi.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerDecodeObdCodeTool(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "decode_obd_code",
    {
      title: "Decode OBD Code",
      description:
        "Explain an OBD-II diagnostic trouble code (DTC) such as P0115: returns the code and a diagnosis. Takes only the code, so the result is not specific to one vehicle; use the VIN tools for vehicle data. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        code: z.string().describe("OBD-II diagnostic trouble code to decode, for example P0115."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ code }) => {
      if (!code) {
        return {
          content: [
            {
              type: "text",
              text: "❌ OBD code lookup failed. Code is required.",
            },
          ],
        };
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

      const data = (await carsxeApiRequest<CarsXEObdCodeResponse>(
        "obdcodesdecoder",
        { code },
        apiKey,
      )) as CarsXEObdCodeResponse;
      if (!data || !data.success) {
        return {
          content: [
            {
              type: "text",
              text: `❌ OBD code lookup failed.`,
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatObdCodeResponse(data),
          },
        ],
      };
    },
  );
}
