import { z } from "zod";
import { carsxeApiRequest } from "../utils/carsxeApi.js";
import type { CarsXEYmmOptionsResponse } from "../types/carsxe.js";
import { formatYmmOptionsResponse } from "../formatters/carsxe.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerGetYmmOptionsTool(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "get_ymm_options",
    {
      title: "Get Year Make Model Options",
      description:
        "List valid year, make, model, trim, or variant values, for building cascading pickers or for finding the exact spelling before calling get_year_make_model or get_recalls_by_ymm. No filters returns years; add year to get makes, make to get models, then model to get trims or variants. Set dimension to force one list; trim filters by substring. Returns Markdown lists. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        dimension: z
          .enum(["years", "makes", "models", "trims", "variants"])
          .optional()
          .describe("Force which list to return: years, makes, models, trims, or variants. When omitted, the list is inferred from the filters you pass."),
        year: z.string().optional().describe("Model year filter (for example 2021); returns makes when used alone."),
        make: z
          .string()
          .optional()
          .describe("Make filter (for example Toyota); required to list models."),
        model: z
          .string()
          .optional()
          .describe("Model filter (for example Camry); required to list trims and used for variants."),
        trim: z
          .string()
          .optional()
          .describe("Substring filter applied to trim or variant names."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ dimension, year, make, model, trim }) => {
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

      const params: Record<string, string> = {};
      if (dimension) params.dimension = dimension;
      if (year) params.year = year;
      if (make) params.make = make;
      if (model) params.model = model;
      if (trim) params.trim = trim;

      const data = await carsxeApiRequest<CarsXEYmmOptionsResponse>(
        "v1/ymm-options",
        params,
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to retrieve YMM options. Please check the filters and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatYmmOptionsResponse(data),
          },
        ],
      };
    },
  );
}
