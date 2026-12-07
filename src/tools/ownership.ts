import { z } from "zod";
import { carsxeApiRequest } from "../utils/carsxeApi.js";
import type {
  CarsXEOwnershipAddressResponse,
  CarsXEOwnershipPersonResponse,
  CarsXEOwnershipVinResponse,
  CarsXEOwnershipZipResponse,
} from "../types/carsxe.js";
import {
  formatOwnershipAddressResponse,
  formatOwnershipPersonResponse,
  formatOwnershipVinResponse,
  formatOwnershipZipResponse,
} from "../formatters/carsxe.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

const INCLUDE_HELP =
  "Comma-separated subset of demographics, emails, phones, vehicle_history to return. Omit to return everything.";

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

function optionalParams(
  values: Record<string, string | number | undefined>,
): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== "") params[key] = String(value);
  }
  return params;
}

/**
 * Enterprise owner and resident lookups. These return another person's name,
 * address, phone, email, and demographics. `registerAllTools` leaves them off
 * the ChatGPT OAuth surface. API-key clients and other OAuth clients still
 * register them.
 */
export function registerOwnershipTools(
  server: McpServer,
  getApiKey: () => string | null,
) {
  server.registerTool(
    "get_ownership_by_vin",
    {
      title: "Get Ownership by VIN",
      description:
        "Enterprise plan only: look up the registered owner record(s) for a VIN, with optional demographics, emails, phones, and vehicle history (choose with include; omit it to get everything). Returns personal data, so use it only for a permitted purpose. No match returns a ❌ message (a 404 no_data means no match and is not billed). For vehicle-only data use get_vehicle_specs or get_vehicle_history; to start from a person or address use get_ownership_by_person or get_ownership_by_address. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        vin: z
          .string()
          .min(17)
          .max(17)
          .describe("17-character VIN to look up owners for."),
        include: z.string().optional().describe(INCLUDE_HELP),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ vin, include }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiRequest<CarsXEOwnershipVinResponse>(
        "v1/ownership/vin",
        optionalParams({ vin, include }),
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Ownership lookup failed. This API is Enterprise-only; a 404 no_data response means no match and is not billed.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatOwnershipVinResponse(data),
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_ownership_by_person",
    {
      title: "Get Ownership by Person",
      description:
        "Enterprise plan only: look up contact details and linked vehicles for a person identified by first name, last name, street address, and ZIP. Returns personal data, so use it only for a permitted purpose. No match returns a ❌ message (a 404 no_data means no match and is not billed). To find everyone at an address use get_ownership_by_address; to start from a VIN use get_ownership_by_vin. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        firstName: z
          .string()
          .max(50)
          .describe("Person's first name (max 50 characters)."),
        lastName: z.string().max(50).describe("Person's last name (max 50 characters)."),
        address: z
          .string()
          .max(100)
          .describe("Street address only, without city or state (max 100 characters)."),
        zip: z.string().describe("5-digit US ZIP code, optionally ZIP+4."),
        include: z.string().optional().describe(INCLUDE_HELP),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ firstName, lastName, address, zip, include }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiRequest<CarsXEOwnershipPersonResponse>(
        "v1/ownership/person",
        optionalParams({
          first_name: firstName,
          last_name: lastName,
          address,
          zip,
          include,
        }),
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Ownership lookup failed. This API is Enterprise-only; a 404 no_data response means no match and is not billed.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatOwnershipPersonResponse(data),
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_ownership_by_address",
    {
      title: "Get Ownership by Address",
      description:
        "Enterprise plan only: look up the residents at a street address and ZIP, with contact info and vehicle history. Returns personal data, so use it only for a permitted purpose. No match returns a ❌ message (a 404 no_data means no match and is not billed). To look up one named person use get_ownership_by_person; to browse people across a whole ZIP use get_ownership_by_zip. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        address: z
          .string()
          .max(100)
          .describe("Street address only, without city or state (max 100 characters)."),
        zip: z.string().describe("5-digit US ZIP code, optionally ZIP+4."),
        include: z.string().optional().describe(INCLUDE_HELP),
        variant: z
          .string()
          .optional()
          .describe("Legacy alias of include (vehicle_history or compliance). Prefer include."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({ address, zip, include, variant }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiRequest<CarsXEOwnershipAddressResponse>(
        "v1/ownership/address",
        optionalParams({ address, zip, include, variant }),
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Ownership lookup failed. This API is Enterprise-only; a 404 no_data response means no match and is not billed.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatOwnershipAddressResponse(data),
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_ownership_by_zip",
    {
      title: "Get Ownership by ZIP",
      description:
        "Enterprise plan only: search people in a 5-digit ZIP, optionally filtered by gender, age range, and income. Billed per record returned; the default page size is 15 and the maximum is 100, so page through with page and limit. Returns personal data, so use it only for a permitted purpose. For one address use get_ownership_by_address; for one person use get_ownership_by_person. Requires a CarsXE API key or OAuth sign-in.",
      inputSchema: {
        zip: z.string().describe("Exactly 5-digit US ZIP code to search."),
        gender: z.string().optional().describe("Gender filter: M or F."),
        minAge: z.number().int().optional().describe("Minimum age, as a whole number."),
        maxAge: z.number().int().optional().describe("Maximum age, as a whole number."),
        income: z
          .string()
          .optional()
          .describe("Income code or label to filter by (for example F, K, or $50,000–$59,999)."),
        page: z.number().int().min(1).optional().describe("Page number, starting at 1."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .describe("Records per page: default 15, maximum 100. Each record returned is billed."),
        include: z.string().optional().describe(INCLUDE_HELP),
        variant: z
          .string()
          .optional()
          .describe("Legacy alias of include (vehicle_history). Prefer include."),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async ({
      zip,
      gender,
      minAge,
      maxAge,
      income,
      page,
      limit,
      include,
      variant,
    }) => {
      const apiKey = getApiKey();
      if (!apiKey) return missingKey();
      const data = await carsxeApiRequest<CarsXEOwnershipZipResponse>(
        "v1/ownership/zip",
        optionalParams({
          zip,
          gender,
          min_age: minAge,
          max_age: maxAge,
          income,
          page,
          limit,
          include,
          variant,
        }),
        apiKey,
      );
      if (!data) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Ownership lookup failed. This API is Enterprise-only; ZIP pages are billed per record returned.",
            },
          ],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: formatOwnershipZipResponse(data),
          },
        ],
      };
    },
  );
}
