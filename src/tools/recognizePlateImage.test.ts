import assert from "node:assert/strict";
import { it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { withCarsxeSource } from "../utils/carsxeApi.js";
import { registerRecognizePlateImageTool } from "./recognizePlateImage.js";

it("posts the complete signed image URL as JSON to plate recognition", async (t) => {
  const imageUrl =
    "https://cdn.example.com/car.jpg?size=960&sig=a%2Bb%2Fc%3D&expires=123";
  const server = new McpServer({ name: "carsxe-test", version: "1.0.0" });
  registerRecognizePlateImageTool(server, () => "fixture");
  const client = new Client({ name: "test", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  t.after(async () => {
    await client.close();
    await server.close();
  });
  await server.connect(serverTransport);
  await client.connect(clientTransport);

  const fetchMock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      success: true,
      results: [{ candidates: [{ plate: "ABC123", score: 0.98 }] }],
    }),
  );
  const result = await withCarsxeSource("chatgpt_plugin", () =>
    client.callTool({
      name: "read_license_plate_from_image",
      arguments: { imageUrl },
    }),
  );

  assert.equal(fetchMock.mock.callCount(), 1);
  const [url, init] = fetchMock.mock.calls[0].arguments;
  assert.ok(url);
  const request = new Request(url, init);
  const endpoint = new URL(request.url);
  assert.equal(endpoint.pathname, "/platerecognition");
  assert.equal(endpoint.searchParams.get("key"), "fixture");
  assert.equal(endpoint.searchParams.get("source"), "chatgpt_plugin");
  assert.equal(request.method, "POST");
  assert.equal(request.headers.get("content-type"), "application/json");
  assert.deepEqual(await request.json(), { upload_url: imageUrl });
  assert.ok(Array.isArray(result.content));
  assert.equal(result.content[0].type, "text");
  assert.match(result.content[0].text, /ABC123/);
});
