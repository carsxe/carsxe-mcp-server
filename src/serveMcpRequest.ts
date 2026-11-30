import type { IncomingMessage, ServerResponse } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { registerAllTools } from "./registerTools.js";
import { mcpServerInfo } from "./serverInfo.js";
import { withCarsxeSource } from "./utils/carsxeApi.js";

/**
 * Serves one authenticated, stateless MCP request on Cloud Run. CarsXE API
 * calls made while handling it send `source=chatgpt_plugin` for the ChatGPT
 * surface and `source=mcp` otherwise.
 */
export async function serveMcpRequest(
	req: IncomingMessage,
	res: ServerResponse,
	apiKey: string,
	chatgptSurface: boolean,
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

	await withCarsxeSource(chatgptSurface, () =>
		transport.handleRequest(req, res),
	);
}
