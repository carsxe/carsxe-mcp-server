import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerClassifyVehicleImageTool } from "./tools/classifyVehicleImage.js";
import { registerCollateralScoreTools } from "./tools/collateralScore.js";
import { registerDecodeObdCodeTool } from "./tools/decodeObdCode.js";
import { registerDecodeVehiclePlateTool } from "./tools/decodeVehiclePlate.js";
import { registerGetLienTheftTool } from "./tools/getLienTheft.js";
import { registerGetRecallsByYmmTool } from "./tools/getRecallsByYmm.js";
import { registerGetMarketValueTool } from "./tools/getMarketValue.js";
import { registerGetVehicleDimensionsTool } from "./tools/getVehicleDimensions.js";
import { registerGetVehicleHistoryTool } from "./tools/getVehicleHistory.js";
import { registerGetVehicleImagesTool } from "./tools/getVehicleImages.js";
import { registerGetVehicleRecallsTool } from "./tools/getVehicleRecalls.js";
import { registerGetVehicleSpecsTool } from "./tools/getVehicleSpecs.js";
import { registerGetVehicleTcoTool } from "./tools/getVehicleTco.js";
import { registerGetYearMakeModelTool } from "./tools/getYearMakeModel.js";
import { registerInternationalVinDecoderTool } from "./tools/internationalVinDecoder.js";
import { registerRecognizePlateImageTool } from "./tools/recognizePlateImage.js";
import { registerVinOcrTool } from "./tools/vinOcr.js";
import { registerGetYmmOptionsTool } from "./tools/getYmmOptions.js";
import { registerRecallsBatchTools } from "./tools/recallsBatch.js";
import { registerRecallCampaignTools } from "./tools/recallCampaigns.js";
import { registerAppsUi } from "./tools/renderApps.js";
import { registerWatchlistTools } from "./tools/watchlist.js";

/**
 * VIN Watchlist is still off in production: the API answers every Watchlist call
 * with 404, so listing these tools would only give clients tools that always fail.
 * They stay hidden unless the server runs with CARSXE_ENABLE_WATCHLIST=1. When
 * Watchlist is on in production, register them always, remove this check, and
 * remove the "gated" entries from integrations/mcp-endpoint-exceptions.json in
 * carsxe/mono.
 */
export function isWatchlistEnabled(): boolean {
  return process.env.CARSXE_ENABLE_WATCHLIST === "1";
}

export function registerAllTools(
  server: McpServer,
  getApiKey: () => string | null,
): void {
  registerGetVehicleSpecsTool(server, getApiKey);
  registerDecodeVehiclePlateTool(server, getApiKey);
  registerInternationalVinDecoderTool(server, getApiKey);
  registerGetMarketValueTool(server, getApiKey);
  registerGetVehicleHistoryTool(server, getApiKey);
  registerGetVehicleImagesTool(server, getApiKey);
  registerGetVehicleRecallsTool(server, getApiKey);
  registerVinOcrTool(server, getApiKey);
  registerGetYearMakeModelTool(server, getApiKey);
  registerDecodeObdCodeTool(server, getApiKey);
  registerRecognizePlateImageTool(server, getApiKey);
  registerGetLienTheftTool(server, getApiKey);
  registerGetRecallsByYmmTool(server, getApiKey);
  registerRecallsBatchTools(server, getApiKey);
  registerGetYmmOptionsTool(server, getApiKey);
  registerGetVehicleTcoTool(server, getApiKey);
  registerCollateralScoreTools(server, getApiKey);
  registerGetVehicleDimensionsTool(server, getApiKey);
  registerClassifyVehicleImageTool(server, getApiKey);
  registerRecallCampaignTools(server, getApiKey);
  if (isWatchlistEnabled()) {
    registerWatchlistTools(server, getApiKey);
  }
  registerAppsUi(server);
}

export type RegisteredToolAnnotations = {
  readOnlyHint?: boolean | null;
  openWorldHint?: boolean | null;
  destructiveHint?: boolean | null;
};

export function getRegisteredTools(server: McpServer): Record<
  string,
  {
    annotations?: RegisteredToolAnnotations;
    _meta?: Record<string, unknown>;
  }
> {
  return (
    server as unknown as {
      _registeredTools: Record<
        string,
        {
          annotations?: RegisteredToolAnnotations;
          _meta?: Record<string, unknown>;
        }
      >;
    }
  )._registeredTools;
}

export function getRegisteredResources(
  server: McpServer,
): Record<string, { metadata?: { mimeType?: string } }> {
  return (
    server as unknown as {
      _registeredResources: Record<
        string,
        { metadata?: { mimeType?: string } }
      >;
    }
  )._registeredResources;
}
