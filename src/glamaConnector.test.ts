import assert from "node:assert/strict";
import type http from "node:http";
import net from "node:net";
import { after, before, describe, it } from "node:test";
import { glamaConnectorResponse } from "./glamaConnector.js";

const EXPECTED = {
  $schema: "https://glama.ai/mcp/schemas/connector.json",
  claim: "glama_claim_M0GwyssUo6kj142Z9HTKkMkBh1ODiyLz",
};
const PATHS = ["/mcp/.well-known/glama.json", "/.well-known/glama.json"];

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, () => {
      const { port } = probe.address() as net.AddressInfo;
      probe.close(() => resolve(port));
    });
  });
}

describe("Glama connector claim (Cloud Run entry)", () => {
  let server: http.Server;
  let base: string;

  before(async () => {
    const port = await freePort();
    process.env.PORT = String(port);
    base = `http://127.0.0.1:${port}`;
    ({ httpServer: server } = await import("./index.gcp.js"));
    if (!server.listening) await new Promise((r) => server.once("listening", r));
  });

  after(() => new Promise<void>((r) => server.close(() => r())));

  for (const path of PATHS) {
    it(`GET ${path} without credentials returns 200 and the claim JSON`, async () => {
      const res = await fetch(base + path);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("content-type"), "application/json");
      assert.deepEqual(await res.json(), EXPECTED);
    });
  }

  it("still requires credentials on /mcp", async () => {
    const res = await fetch(`${base}/mcp`, { method: "POST" });
    assert.equal(res.status, 401);
  });
});

describe("Glama connector claim (Cloudflare Worker handler)", () => {
  for (const path of PATHS) {
    it(`GET ${path} without credentials returns 200 and the claim JSON`, async () => {
      const res = glamaConnectorResponse(new Request(`https://mcp.carsxe.com${path}`));
      assert.ok(res);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("content-type"), "application/json");
      assert.deepEqual(await res.json(), EXPECTED);
    });
  }

  it("ignores other paths", () => {
    assert.equal(glamaConnectorResponse(new Request("https://mcp.carsxe.com/mcp")), null);
  });
});
