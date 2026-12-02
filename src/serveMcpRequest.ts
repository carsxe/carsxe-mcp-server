import type { IncomingMessage, ServerResponse } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { registerAllTools } from "./registerTools.js";
import { mcpServerInfo } from "./serverInfo.js";
import { type CarsxeSource, withCarsxeSource } from "./utils/carsxeApi.js";

/**
 * Serves one authenticated, stateless MCP request on Cloud Run. CarsXE API
 * calls made while handling it send `source` (see detectSource):
 * an allowlisted `?source=` from the MCP URL, `chatgpt_plugin`,
 * `claude_connector`, or `mcp`.
 */
export async function serveMcpRequest(
	req: IncomingMessage,
	res: ServerResponse,
	apiKey: string,
	chatgptSurface: boolean,
	source: CarsxeSource,
): Promise<void> {
	const mcpServer = new McpServer(mcpServerInfo());
	registerAllTools(mcpServer, () => apiKey, { chatgptSurface });

	const transport = new StreamableHTTPServerTransport({
		sessionIdGenerator: undefined, // stateless — no session affinity required
	});

	res.on("close", async () => {
		await transport.close();
		await mcpServer.close();
	});

	await mcpServer.connect(transport);

	await withCarsxeSource(source, () =>
		transport.handleRequest(req, res),
	);
}
