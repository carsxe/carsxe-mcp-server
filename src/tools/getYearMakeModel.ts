import { z } from "zod";
import { CarsXEYearMakeModelResponse } from "../types/carsxe.js";
import { formatYearMakeModelResponse } from "../formatters/carsxe.js";
import { carsxeApiRequest } from "../utils/carsxeApi.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerGetYearMakeModelTool(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "get_year_make_model",
    {
      title: "Look Up Year Make Model",
      description:
        "Look up catalog specifications for a year, make and model (optional trim) when no VIN is available: base MSRP and invoice, seating, truck/electric/plug-in-hybrid flags, exterior and interior colors, and standard and optional features. Describes the model line, not one specific car; use get_vehicle_specs when you have a VIN. If you are unsure of the exact make, model or trim spelling, call get_ymm_options first. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        year: z
          .string()
          .describe("Four-digit model year (for example 2023)."),
        make: z.string().describe("Vehicle make (for example Toyota)."),
        model: z.string().describe("Vehicle model (for example Camry)."),
        trim: z
          .string()
          .optional()
          .describe("Optional trim level to narrow the lookup (for example XLE)."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ year, make, model, trim }) => {
      const params: Record<string, string> = { year, make, model };
      if (trim) params.trim = trim;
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

      const data = (await carsxeApiRequest<CarsXEYearMakeModelResponse>(
        "v1/ymm",
        params,
        apiKey,
      )) as CarsXEYearMakeModelResponse;
      if (!data || !data.success) {
        return {
          content: [
            {
              type: "text",
              text: `❌ Year/Make/Model lookup failed. ${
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
            text: formatYearMakeModelResponse(data),
          },
        ],
      };
    },
  );
}
