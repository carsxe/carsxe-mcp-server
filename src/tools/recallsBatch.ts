import { z } from "zod";
import {
  carsxeApiPost,
  carsxeApiRequest,
  carsxeApiRequestText,
} from "../utils/carsxeApi.js";
import type {
  CarsXERecallsBatchResultsResponse,
  CarsXERecallsBatchStatusResponse,
  CarsXERecallsBatchSubmitResponse,
} from "../types/carsxe.js";
import {
  formatRecallsBatchDownload,
  formatRecallsBatchResultsResponse,
  formatRecallsBatchStatusResponse,
  formatRecallsBatchSubmitResponse,
} from "../formatters/carsxe.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

const vinsSchema = z
  .union([
    z.array(z.string()),
    z.string().transform((value) =>
      value
        .split(/[\s,]+/)
        .map((vin) => vin.trim())
        .filter(Boolean),
    ),
  ])
  .optional()
  .describe(
    "17-character VINs as an array or a comma- or whitespace-separated string. Combined with csv and csvUrl, at most 10,000 unique VINs.",
  );

function missingKey() {
  return {
    content: [
      {
        type: "text" as const,
        text: "❌ API key not provided. Please ensure X-API-Key header is set.",
      },
    ],
  };
}

export function registerRecallsBatchTools(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "submit_recalls_batch",
    {
      title: "Submit Recalls Batch",
      description:
        "Start an asynchronous bulk recall check for up to 10,000 unique VINs, supplied as a vins list, inline CSV, and/or a CSV URL (they can be combined; at least one is required). Optionally set webhookUrl to be called when the batch finishes. Creates a batch job and immediately returns its Batch ID and status, not recall results: poll get_recalls_batch_status until completed or partial, then fetch results with get_recalls_batch_results (read in chat) or download_recalls_batch (CSV). For a single VIN use get_vehicle_recalls. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        vins: vinsSchema,
        csv: z
          .string()
          .optional()
          .describe("Inline CSV text of VINs, either one VIN per line or with a vin column."),
        csvUrl: z
          .string()
          .url()
          .optional()
          .describe("HTTPS URL of a CSV file of VINs (for example a Google Sheets, S3, or Dropbox link)."),
        webhookUrl: z
          .string()
          .url()
          .optional()
          .describe("HTTPS URL that CarsXE calls when the batch finishes."),
      },
      annotations: {
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ vins, csv, csvUrl, webhookUrl }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      if (!vins?.length && !csv && !csvUrl) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Provide at least one of vins, csv, or csvUrl.",
            },
          ],
        };
      }
      const body: Record<string, unknown> = {};
      if (vins?.length) body.vins = vins;
      if (csv) body.csv = csv;
      if (csvUrl) body.csvUrl = csvUrl;
      if (webhookUrl) body.webhookUrl = webhookUrl;

      const data = await carsxeApiPost<CarsXERecallsBatchSubmitResponse>(
        "v1/recalls-batch/submit",
        body,
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to submit recalls batch. Please check the VINs and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatRecallsBatchSubmitResponse(data),
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_recalls_batch_status",
    {
      title: "Get Recalls Batch Status",
      description: "Check the progress of a recalls batch started with submit_recalls_batch: status, total and processed VINs, recall hit count and hit rate, timestamps, and any error. Poll until status is completed or partial (failed means the batch errored), then call get_recalls_batch_results or download_recalls_batch. Read-only; it does not start or change the batch. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        batchId: z
          .string()
          .describe("Batch ID returned by submit_recalls_batch."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ batchId }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiRequest<CarsXERecallsBatchStatusResponse>(
        "v1/recalls-batch/status",
        { batchId },
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to retrieve batch status. Please check the batch ID and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatRecallsBatchStatusResponse(data),
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_recalls_batch_results",
    {
      title: "Get Recalls Batch Results",
      description:
        "Fetch the per-VIN recall findings of a finished recalls batch as a Markdown report, for reading in chat. Only works once get_recalls_batch_status reports completed or partial; before that it returns a ❌ message telling you to keep polling. For a spreadsheet-ready export use download_recalls_batch. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        batchId: z
          .string()
          .describe("Batch ID returned by submit_recalls_batch."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ batchId }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiRequest<CarsXERecallsBatchResultsResponse>(
        "v1/recalls-batch/results",
        { batchId },
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to retrieve batch results. Poll get_recalls_batch_status until completed or partial.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatRecallsBatchResultsResponse(data),
          },
        ],
      };
    },
  );

  server.registerTool(
    "download_recalls_batch",
    {
      title: "Download Recalls Batch CSV",
      description:
        "Export the results of a finished recalls batch as CSV text, for saving or opening in a spreadsheet. Only works once get_recalls_batch_status reports completed or partial; before that it returns a ❌ message telling you to keep polling. To read findings in chat instead use get_recalls_batch_results. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        batchId: z
          .string()
          .describe("Batch ID returned by submit_recalls_batch."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ batchId }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const csv = await carsxeApiRequestText(
        "v1/recalls-batch/download",
        { batchId },
        apiKey,
      );
      if (!csv) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to download batch CSV. Poll get_recalls_batch_status until completed or partial.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatRecallsBatchDownload(csv),
          },
        ],
      };
    },
  );
}
