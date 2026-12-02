import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { serveMcpRequest } from "../serveMcpRequest.js";
import {
  buildCarsxeUrl,
  type CarsxeSource,
  withCarsxeSource,
} from "./carsxeApi.js";

const VIN = "WBAFR7C57CC811956";

/** index.gcp.ts authenticates, then calls serveMcpRequest. Headers stand in for auth here. */
function startMcpHttp(): Promise<http.Server> {
  const server = http.createServer((req, res) => {
    const source = String(req.headers["x-test-source"]) as CarsxeSource;
    return serveMcpRequest(
      req,
      res,
      String(req.headers["x-test-key"]),
      source === "chatgpt_plugin",
      source,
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
    source: CarsxeSource,
    name: string,
    args: Record<string, string>,
  ): Promise<void> {
    const res = await realFetch(mcpUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "x-test-key": key,
        "x-test-source": source,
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

  it("sends each request's source: chatgpt_plugin, claude_connector, or mcp", async () => {
    const image = { imageUrl: "https://example.com/vin.jpg" };
    // Concurrent, so one request's source can't leak into another's.
    await Promise.all([
      callTool("chatgpt_key", "chatgpt_plugin", "get_vehicle_specs", { vin: VIN }),
      callTool("chatgpt_key", "chatgpt_plugin", "extract_vin_from_image", image),
      callTool("claude_key", "claude_connector", "get_vehicle_specs", { vin: VIN }),
      callTool("claude_key", "claude_connector", "extract_vin_from_image", image),
      callTool("other_key", "mcp", "get_vehicle_specs", { vin: VIN }),
      callTool("other_key", "mcp", "extract_vin_from_image", image),
      callTool("kilo_key", "kilo", "get_vehicle_specs", { vin: VIN }),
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
      "claude_key /specs claude_connector",
      "claude_key /vinocr claude_connector",
      "kilo_key /specs kilo",
      "other_key /specs mcp",
      "other_key /vinocr mcp",
    ]);
  });

  it("keeps the existing URL outside a request (Workers, stdio)", () => {
    assert.equal(
      buildCarsxeUrl("specs", "k", { vin: VIN }),
      `https://api.carsxe.com/specs?key=k&source=mcp&vin=${VIN}`,
    );
  });

  it("tags URLs built inside withCarsxeSource('claude_connector')", () => {
    assert.equal(
      withCarsxeSource("claude_connector", () =>
        buildCarsxeUrl("specs", "k", { vin: VIN }),
      ),
      `https://api.carsxe.com/specs?key=k&source=claude_connector&vin=${VIN}`,
    );
  });

  it("tags URLs built inside withCarsxeSource('kilo')", () => {
    assert.equal(
      withCarsxeSource("kilo", () => buildCarsxeUrl("specs", "k", { vin: VIN })),
      `https://api.carsxe.com/specs?key=k&source=kilo&vin=${VIN}`,
    );
  });
});
