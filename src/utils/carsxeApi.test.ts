import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { registerAllTools } from "../registerTools.js";
import { buildCarsxeUrl, withCarsxeSource } from "./carsxeApi.js";

const VIN = "WBAFR7C57CC811956";

/** Same per-request wiring as the /mcp handler in index.gcp.ts. */
function startMcpHttp(): Promise<http.Server> {
  const server = http.createServer(async (req, res) => {
    const apiKey = String(req.headers["x-test-key"]);
    const chatgptSurface = req.headers["x-test-chatgpt"] === "1";
    const mcp = new McpServer({ name: "carsxe-test", version: "1.3.1" });
    registerAllTools(mcp, () => apiKey, { chatgptSurface });
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    res.on("close", async () => {
      await transport.close();
      await mcp.close();
    });
    await mcp.connect(transport);
    await withCarsxeSource(chatgptSurface, () =>
      transport.handleRequest(req, res),
    );
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve(server)),
  );
}

describe("CarsXE source query param", () => {
  const realFetch = globalThis.fetch;
  const carsxeUrls: URL[] = [];
  let server: http.Server;
  let mcpUrl: string;

  before(async () => {
    // Tools call fetch for CarsXE; the test client below uses realFetch.
    globalThis.fetch = (async (input: string | URL | Request) => {
      carsxeUrls.push(new URL(input instanceof Request ? input.url : input));
      return Response.json({ success: false, message: "stubbed" });
    }) as typeof fetch;
    server = await startMcpHttp();
    mcpUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`;
  });

  after(() => {
    globalThis.fetch = realFetch;
    server.close();
  });

  async function callTool(
    key: string,
    chatgpt: boolean,
    name: string,
    args: Record<string, string>,
  ): Promise<void> {
    const res = await realFetch(mcpUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "x-test-key": key,
        "x-test-chatgpt": chatgpt ? "1" : "0",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      }),
    });
    assert.equal(res.status, 200);
    await res.text();
  }

  it("sends source=chatgpt_plugin for ChatGPT and source=mcp for everyone else", async () => {
    const image = { imageUrl: "https://example.com/vin.jpg" };
    // Concurrent, so one request's source can't leak into another's.
    await Promise.all([
      callTool("chatgpt_key", true, "get_vehicle_specs", { vin: VIN }),
      callTool("chatgpt_key", true, "extract_vin_from_image", image),
      callTool("claude_key", false, "get_vehicle_specs", { vin: VIN }),
      callTool("claude_key", false, "extract_vin_from_image", image),
    ]);
    const seen = carsxeUrls
      .map(
        (url) =>
          `${url.searchParams.get("key")} ${url.pathname} ${url.searchParams.getAll("source").join(",")}`,
      )
      .sort();
    assert.deepEqual(seen, [
      "chatgpt_key /specs chatgpt_plugin",
      "chatgpt_key /vinocr chatgpt_plugin",
      "claude_key /specs mcp",
      "claude_key /vinocr mcp",
    ]);
  });

  it("keeps the existing URL outside a ChatGPT request (Workers, stdio)", () => {
    assert.equal(
      buildCarsxeUrl("specs", "k", { vin: VIN }),
      `https://api.carsxe.com/specs?key=k&source=mcp&vin=${VIN}`,
    );
  });
});
