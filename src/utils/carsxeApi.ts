import { AsyncLocalStorage } from "node:async_hooks";
import * as dotenv from "dotenv";
// import * as path from "path";
// import { fileURLToPath } from "url";

// const __filename = fileURLToPath(import.meta.url);
// const __dirname = path.dirname(__filename);

// dotenv.config({ path: path.join(__dirname, "../../.env") });

const CARSXE_API_BASE = "https://api.carsxe.com";

/** `source` query value on CarsXE API requests, so analytics can split traffic. */
export const MCP_SOURCE = "mcp";
export const CHATGPT_PLUGIN_SOURCE = "chatgpt_plugin";
export const CLAUDE_CONNECTOR_SOURCE = "claude_connector";
/**
 * Values a directory can put on the hosted MCP URL, e.g.
 * https://mcp.carsxe.com/mcp?source=kilo. Must stay a subset of
 * API_CALL_SOURCE_TYPES in carsxe/mono (apps/functions/functions_v2/src/constants.ts).
 */
export const URL_SOURCES = [
  "kilo",
  "kiro",
  "curatedmcp",
  "perplexity",
  "mcpservers",
  "mcp_marketplace",
  "toolsdk",
  "toolindex",
  "mcptc",
  "mcphq",
  "tensorblock",
  "lobehub",
  "mcpso",
  "mcpmarket",
  "grok_build",
  "modelscope",
  "antigravity",
  "mcpcollection",
  "awesomemcpzh",
  "hermes",
  "mcpcmd",
  "mcpvault",
  "botfriendly",
  "mcpmails",
  "everworks",
  "agentsindex",
  "justmcp",
  "ai_agents_info",
  "heyclaude",
  "claude_code_toolkit",
  "agent_search_engine",
  "awesome_mcp_list",
  "collective_ai_tools",
  "aianytime",
  "awesome_mcp_dhanush",
  "azn8",
  "curlship",
  "apilist",
  "mcpm",
  "mcpcatalog",
  "apitracker",
  "voltagent",
  "buttercannfly_awesome_mcp",
  "agentshare",
  "ai_agent_pages",
  "antigravity_plugins",
  "agentscout",
  "awesome_ai_agent_tools",
  "nhtanvir_mcp",
] as const;
export type UrlSource = (typeof URL_SOURCES)[number];
export type CarsxeSource =
  | typeof MCP_SOURCE
  | typeof CHATGPT_PLUGIN_SOURCE
  | typeof CLAUDE_CONNECTOR_SOURCE
  | UrlSource;

// ponytail: request-scoped store, so tools don't have to pass the surface down.
const requestSource = new AsyncLocalStorage<CarsxeSource>();

/** Runs one MCP request. CarsXE calls made inside it carry that caller's `source`. */
export function withCarsxeSource<T>(source: CarsxeSource, fn: () => T): T {
  return requestSource.run(source, fn);
}

export function buildCarsxeUrl(
  endpoint: string,
  apiKey: string,
  params: Record<string, string> = {},
): string {
  const queryParams = new URLSearchParams({
    key: apiKey,
    source: requestSource.getStore() ?? MCP_SOURCE,
    ...params,
  });
  return `${CARSXE_API_BASE}/${endpoint}?${queryParams.toString()}`;
}

export async function carsxeApiRequest<T>(
  endpoint: string,
  params: Record<string, string>,
  apiKey: string,
): Promise<T | null> {
  const url = buildCarsxeUrl(endpoint, apiKey, params);
  try {
    const response = await fetch(url);
    try {
      return (await response.json()) as T;
    } catch {
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      throw new Error("Invalid JSON response");
    }
  } catch (error) {
    console.error(`Error making CarsXE request to ${endpoint}:`, error);
    return null;
  }
}

async function carsxeApiSendJson<T>(
  method: "POST" | "DELETE",
  endpoint: string,
  body: Record<string, unknown>,
  apiKey: string,
): Promise<T | null> {
  const url = buildCarsxeUrl(endpoint, apiKey);
  try {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return (await response.json()) as T;
  } catch (error) {
    console.error(`Error making CarsXE ${method} to ${endpoint}:`, error);
    return null;
  }
}

export async function carsxeApiPost<T>(
  endpoint: string,
  body: Record<string, unknown>,
  apiKey: string,
): Promise<T | null> {
  return carsxeApiSendJson<T>("POST", endpoint, body, apiKey);
}

export async function carsxeApiDelete<T>(
  endpoint: string,
  body: Record<string, unknown>,
  apiKey: string,
): Promise<T | null> {
  return carsxeApiSendJson<T>("DELETE", endpoint, body, apiKey);
}

export async function carsxeApiRequestText(
  endpoint: string,
  params: Record<string, string>,
  apiKey: string,
): Promise<string | null> {
  const url = buildCarsxeUrl(endpoint, apiKey, params);
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
    return await response.text();
  } catch (error) {
    console.error(`Error making CarsXE request to ${endpoint}:`, error);
    return null;
  }
}
