import assert from "node:assert/strict";
import { it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { withCarsxeSource } from "../utils/carsxeApi.js";
import { registerVinOcrTool } from "./vinOcr.js";

const imageUrl =
  "https://cdn.example.com/vin.jpg?size=960&sig=a%2Bb%2Fc%3D&expires=123";

async function connect(t: import("node:test").TestContext) {
  const server = new McpServer({ name: "carsxe-test", version: "1.0.0" });
  registerVinOcrTool(server, () => "fixture");
  const client = new Client({ name: "test", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  t.after(async () => {
    await client.close();
    await server.close();
  });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return client;
}

function callVinOcr(client: Client) {
  return withCarsxeSource("chatgpt_plugin", () =>
    client.callTool({
      name: "extract_vin_from_image",
      arguments: { imageUrl },
    }),
  );
}

it("posts the complete signed image URL as JSON to /v1/vinocr", async (t) => {
  const client = await connect(t);
  const fetchMock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      success: true,
      vin: "1HGCM82633A004352",
      confidence: 0.97,
      box: { xmin: 1, xmax: 2, ymin: 3, ymax: 4 },
      candidates: [],
    }),
  );
  const result = await callVinOcr(client);

  assert.equal(fetchMock.mock.callCount(), 1);
  const [url, init] = fetchMock.mock.calls[0].arguments;
  assert.ok(url);
  const request = new Request(url, init);
  const endpoint = new URL(request.url);
  assert.equal(endpoint.pathname, "/v1/vinocr");
  assert.equal(endpoint.searchParams.get("key"), "fixture");
  assert.equal(endpoint.searchParams.get("source"), "chatgpt_plugin");
  assert.equal(request.method, "POST");
  assert.equal(request.headers.get("content-type"), "application/json");
  assert.deepEqual(await request.json(), { image: imageUrl });
  assert.ok(Array.isArray(result.content));
  assert.equal(result.content[0].type, "text");
  assert.match(result.content[0].text, /1HGCM82633A004352/);
});

it("returns an error message on a non-OK HTTP status", async (t) => {
  const client = await connect(t);
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ message: "Not found" }, { status: 404 }),
  );
  const result = await callVinOcr(client);

  assert.ok(Array.isArray(result.content));
  assert.equal(result.content[0].type, "text");
  assert.match(result.content[0].text, /❌ VIN OCR failed\. HTTP error! status: 404/);
});

it("returns the API message when success is false", async (t) => {
  const client = await connect(t);
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ success: false, message: "No VIN found in image" }),
  );
  const result = await callVinOcr(client);

  assert.ok(Array.isArray(result.content));
  assert.match(result.content[0].text, /❌ VIN OCR failed\. No VIN found in image/);
});

it("returns an error message when fetch throws", async (t) => {
  const client = await connect(t);
  t.mock.method(globalThis, "fetch", async () => {
    throw new Error("network down");
  });
  const result = await callVinOcr(client);

  assert.ok(Array.isArray(result.content));
  assert.match(result.content[0].text, /❌ VIN OCR failed\. network down/);
});
