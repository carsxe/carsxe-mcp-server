import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerAllTools } from "./registerTools.js";
import { mcpServerInfo } from "./serverInfo.js";

async function main() {
  const server = new McpServer(mcpServerInfo());
  registerAllTools(server, () => process.env.CARSXE_API_KEY ?? null);
  await server.connect(new StdioServerTransport());
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

