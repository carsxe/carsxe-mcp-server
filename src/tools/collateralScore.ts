import { z } from "zod";
import { carsxeApiPost, carsxeApiRequest } from "../utils/carsxeApi.js";
import { missingKey } from "../utils/missingKey.js";
import type {
  CarsXECollateralBatchStatusResponse,
  CarsXECollateralBatchSubmitResponse,
  CarsXECollateralScoreResponse,
} from "../types/carsxe.js";
import {
  formatCollateralBatchStatusResponse,
  formatCollateralBatchSubmitResponse,
  formatCollateralScoreResponse,
} from "../formatters/carsxe.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

const collateralVehicle = {
  vin: z
    .string()
    .min(17)
    .max(17)
    .describe("17-character VIN of the vehicle (for example 3TMKB5FNXRM012539)."),
  mileage: z
    .number()
    .int()
    .min(0)
    .max(1000000)
    .describe("Current odometer reading in miles."),
  zip: z
    .string()
    .regex(/^[0-9]{5}$/)
    .describe("5-digit US ZIP code; its state sets the regional value adjustment."),
  loan_term_months: z
    .number()
    .int()
    .min(1)
    .max(96)
    .optional()
    .describe("Loan term in months, 1 to 96. Adds a value forecast at loan maturity."),
};

export function registerCollateralScoreTools(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "get_collateral_score",
    {
      title: "Get Collateral Score",
      description:
        "Assess a vehicle as loan collateral from its VIN, mileage, and ZIP: risk tier (A to D), suggested maximum LTV, current retail, wholesale and trade-in values, a 12 to 48 month value forecast, title brand and odometer flags, and open stop-sale or do-not-drive recalls. An unknown flag means its source was unavailable, not that the vehicle is clean. For many vehicles use submit_collateral_score_batch; for values only use get_market_value. Billed as Collateral Score usage. Available on request. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        ...collateralVehicle,
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ vin, mileage, zip, loan_term_months }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiPost<CarsXECollateralScoreResponse>(
        "v1/vehicle/collateral-score",
        { vin, mileage, zip, loan_term_months },
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to retrieve collateral score. Please check the VIN, mileage, and ZIP and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatCollateralScoreResponse(data),
          },
        ],
      };
    },
  );

  server.registerTool(
    "submit_collateral_score_batch",
    {
      title: "Submit Collateral Score Batch",
      description:
        "Start an asynchronous collateral score job for 1 to 500 vehicles, for example to re-score a loan book. Optionally set webhook_url to be called when the batch finishes. Creates a batch job and immediately returns its Batch ID and status, not scores: poll get_collateral_score_batch until completed. One batch runs per account at a time. For a single vehicle use get_collateral_score. Billed as Collateral Score usage per vehicle; hard-capped and prepaid plans are charged for every vehicle at submit. Available on request. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        vehicles: z
          .array(z.object(collateralVehicle))
          .min(1)
          .max(500)
          .describe("Vehicles to score, 1 to 500, each with vin, mileage, zip, and optional loan_term_months."),
        webhook_url: z
          .string()
          .url()
          .optional()
          .describe("Public HTTPS URL that CarsXE calls when the batch finishes."),
      },
      annotations: {
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ vehicles, webhook_url }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiPost<CarsXECollateralBatchSubmitResponse>(
        "v1/vehicle/collateral-score/batch",
        { vehicles, webhook_url },
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to submit collateral score batch. Please check the vehicles and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatCollateralBatchSubmitResponse(data),
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_collateral_score_batch",
    {
      title: "Get Collateral Score Batch",
      description:
        "Check the progress of a batch started with submit_collateral_score_batch and, once its status is completed, read the result for every vehicle in the order submitted: risk tier, suggested maximum LTV, retail value, and flag count, or the reason a vehicle was not scored. While status is processing, poll again. Read-only; it does not start or change the batch. For the full report on one vehicle use get_collateral_score. A failed lookup returns a ❌ text message. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        batch_id: z
          .string()
          .describe("Batch ID returned by submit_collateral_score_batch."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ batch_id }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiRequest<CarsXECollateralBatchStatusResponse>(
        "v1/vehicle/collateral-score/batch",
        { batch_id },
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Failed to retrieve collateral score batch. Please check the batch ID and try again.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatCollateralBatchStatusResponse(data),
          },
        ],
      };
    },
  );
}
