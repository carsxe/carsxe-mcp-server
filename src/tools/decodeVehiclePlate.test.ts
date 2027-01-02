import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerDecodeVehiclePlateTool } from "./decodeVehiclePlate.js";

describe("decode_license_plate", () => {
  const realFetch = globalThis.fetch;
  let sent: URL[];

  beforeEach(() => {
    sent = [];
    globalThis.fetch = (async (input: string | URL | Request) => {
      sent.push(new URL(String(input)));
      return Response.json({ success: false });
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  async function call(args: Record<string, string>) {
    const server = new McpServer({ name: "carsxe-test", version: "1.0.0" });
    registerDecodeVehiclePlateTool(server, () => "test_key");
    const client = new Client({ name: "test", version: "1.0.0" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(a), client.connect(b)]);
    try {
      return await client.callTool({ name: "decode_license_plate", arguments: args });
    } finally {
      await client.close();
    }
  }

  const cases: { name: string; args: Record<string, string>; query: Record<string, string> }[] = [
    { name: "US plate", args: { plate: "7XER187", state: "CA" }, query: { plate: "7XER187", country: "US", state: "CA" } },
    { name: "3-letter Australian state", args: { plate: "ABC123", country: "AU", state: "NSW" }, query: { plate: "ABC123", country: "AU", state: "NSW" } },
    { name: "country without states", args: { plate: "AB12CDE", country: "GB" }, query: { plate: "AB12CDE", country: "GB" } },
    { name: "district", args: { plate: "A1234", country: "PK", district: "Peshawar" }, query: { plate: "A1234", country: "PK", district: "Peshawar" } },
  ];

  for (const { name, args, query } of cases) {
    it(`sends only the given parameters: ${name}`, async () => {
      await call(args);
      assert.equal(sent.length, 1);
      const { key: _key, source: _source, ...params } = Object.fromEntries(sent[0].searchParams);
      assert.deepEqual(params, query);
    });
  }
});
