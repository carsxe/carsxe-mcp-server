import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { format } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerGetVehicleSpecsTool } from "./getVehicleSpecs.js";
import { registerRecognizePlateImageTool } from "./recognizePlateImage.js";
import { registerVinOcrTool } from "./vinOcr.js";

const API_KEY = "cxe_live_Zq9X7wPq3Rt8Kd2M";
const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug"] as const;

/** Every 4-char slice of the key, so a last-4, first-4 or masked fragment is caught. */
function keyFragments(key: string): string[] {
  const out: string[] = [];
  for (let i = 0; i + 4 <= key.length; i++) out.push(key.slice(i, i + 4));
  return out;
}

function assertNoKeyFragment(lines: string[]) {
  const output = lines.join("\n");
  for (const fragment of keyFragments(API_KEY)) {
    assert.ok(
      !output.includes(fragment),
      `log output contains key fragment "${fragment}":\n${output}`,
    );
  }
}

describe("API key is never logged", () => {
  const realFetch = globalThis.fetch;
  const realConsole = { ...console };
  let logged: string[];

  beforeEach(() => {
    logged = [];
    for (const method of CONSOLE_METHODS) {
      console[method] = (...args: unknown[]) => {
        logged.push(format(...args));
      };
    }
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    for (const method of CONSOLE_METHODS) console[method] = realConsole[method];
  });

  async function callTool(
    name: string,
    args: Record<string, unknown>,
    getApiKey: () => string | null,
  ) {
    const server = new McpServer({ name: "carsxe-test", version: "1.0.0" });
    registerRecognizePlateImageTool(server, getApiKey);
    registerVinOcrTool(server, getApiKey);
    registerGetVehicleSpecsTool(server, getApiKey);
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "harness", version: "1.0.0" });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
      return await client.callTool({ name, arguments: args });
    } finally {
      await client.close();
      await server.close();
    }
  }

  const cases = [
    {
      name: "read_license_plate_from_image",
      args: { imageUrl: "https://example.com/plate.jpg" },
      label: "apiKey recognizePlateImage",
    },
    {
      name: "extract_vin_from_image",
      args: { imageUrl: "https://example.com/vin.jpg" },
      label: "apiKey vinOcr",
    },
    {
      name: "get_vehicle_specs",
      args: { vin: "WBAFR7C57CC811956" },
      label: "apiKey getVehicleSpecs",
    },
  ];

  for (const { name, args, label } of cases) {
    it(`${name} logs context but no key fragment (success)`, async () => {
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })) as typeof fetch;
      await callTool(name, args, () => API_KEY);
      assert.ok(
        logged.some((line) => line.includes(label) && line.includes("present")),
        `expected "${label}" context in logs:\n${logged.join("\n")}`,
      );
      assertNoKeyFragment(logged);
    });

    it(`${name} logs no key fragment when the request fails`, async () => {
      globalThis.fetch = (async () => {
        throw new TypeError("fetch failed");
      }) as typeof fetch;
      await callTool(name, args, () => API_KEY);
      assertNoKeyFragment(logged);
    });
  }

  it("logs null (and nothing else) when no key is set", async () => {
    await callTool(
      "read_license_plate_from_image",
      { imageUrl: "https://example.com/plate.jpg" },
      () => null,
    );
    assert.ok(logged.some((line) => line === "apiKey recognizePlateImage null"));
  });
});

describe("no source file logs a slice or length of an API key", () => {
  const srcDir = join(dirname(fileURLToPath(import.meta.url)), "..");

  function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(full);
      return entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")
        ? [full]
        : [];
    });
  }

  it("has no console call that touches apiKey.slice/substring/length", () => {
    const keyFragmentInLog =
      /console\.\w+\([^;]*\b(api_?key|API_KEY)\b\s*\.\s*(slice|substring|substr|length|padStart|padEnd|replace)\b/i;
    const offenders = sourceFiles(srcDir).filter((file) =>
      keyFragmentInLog.test(readFileSync(file, "utf8")),
    );
    assert.deepEqual(
      offenders.map((file) => relative(srcDir, file)),
      [],
    );
  });
});
