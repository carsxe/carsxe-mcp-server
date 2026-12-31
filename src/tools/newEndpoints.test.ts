import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerAllTools } from "../registerTools.js";
import { type CarsxeSource, withCarsxeSource } from "../utils/carsxeApi.js";

// Contract tests: tool arguments in, HTTP request out, Markdown back.
// fetch is always mocked, so no test here can reach the real API.
const API_KEY = "test_key";
const VIN = "3TMKB5FNXRM012539";
const WATCH_VIN = "1HGCV1F34LA000001";
const WATCHLIST_ENV = "CARSXE_ENABLE_WATCHLIST";

type Sent = { method: string; url: URL; contentType: string | null; body: unknown };

const cost = (total: number, annual_avg: number, pct_of_total: number) => ({
  total,
  annual_avg,
  pct_of_total,
  assumptions: { source: "CarsXE model" },
});
const breakdown = {
  depreciation: cost(15000, 3000, 50),
  fuel: cost(6000, 1200, 20),
  insurance: cost(6000, 1200, 20),
  maintenance: cost(2100, 420, 7),
  registration_fees: cost(900, 180, 3),
};
const tco = {
  success: true,
  vehicle: { year: 2017, make: "Toyota", model: "Camry", trim: null, fuel_type: "gasoline", segment: "midsize_car" },
  tco_summary: {
    years: 5,
    total_cost: 30000,
    total_5yr_cost: 30000,
    monthly_average: 500,
    cost_per_mile: 0.5,
    cost_per_km: 0.3107,
    cost_percentile_vs_segment: 25,
    interpretation: "Cheaper to own than 75% of midsize_car reference models",
    peer_count: 8,
    comparison_basis: "CarsXE reference models projected at the same ZIP, mileage and horizon",
  },
  cost_breakdown: breakdown,
  ev_comparison: {
    vehicle: { year: 2024, make: "Tesla", model: "Model 3", trim: null, fuel_type: "electricity", segment: "midsize_car" },
    total_cost: 28500,
    delta_vs_input: -1500,
    cost_breakdown: breakdown,
  },
};
const collateralResult = {
  vin: VIN,
  vehicle: { year: 2024, make: "Toyota", model: "Tacoma", trim: "SR5" },
  current_values: { retail: 38250, wholesale: 34000, trade_in: 33100, msrp: null, confidence: "high", publish_date: "2026-12-01" },
  depreciation_forecast: {
    "12_month": { months: 12, projected_value: 34425, depreciation_pct: 10 },
    "24_month": { months: 24, projected_value: 30600, depreciation_pct: 20 },
    "36_month": { months: 36, projected_value: 26775, depreciation_pct: 30 },
    "48_month": null,
    at_loan_maturity: null,
    base_value: "retail",
    curve_source: "model",
  },
  depreciation_velocity: { percentile_vs_segment: 12, segment_name: "Midsize Pickup", annual_depreciation_pct: 10, peer_count: 9, interpretation: "Holds value well" },
  risk_flags: {
    salvage_title: false,
    flood_damage: true,
    lemon_law_buyback: false,
    odometer_anomaly: null,
    other_title_brands: [],
    total_loss_reported: false,
    open_recalls_high_severity: 0,
    accident_count: null,
    total_flags: 1,
  },
  lending_recommendation: {
    risk_tier: "B",
    suggested_max_ltv: 110,
    manual_review_recommended: true,
    reasons: ["Flood brand on title"],
    rationale: "One title brand was found.",
    confidence: "medium",
  },
  data_gaps: ["accident_history"],
};
const dimensions = {
  success: true,
  vehicle: { year: 2024, make: "Toyota", model: "Tacoma", trim: "SR5" },
  dimensions: { length_in: 213, width_in: 76.9, height_in: null, curb_weight_lbs: 4400 },
  classification: { body_style: "Pickup", parking_category: "full_size", weight_class: "class_2", is_commercial: false },
  fuel_and_energy: { fuel_type: "gasoline", mpg_combined: 22, ev_specs: null },
  towing_and_hauling: { max_towing_lbs: 6500, has_trailer_hitch: null },
};
const campaign = {
  campaign_code: "37M2",
  recall_class: "Safety / Compliance Recall",
  description: "The key may be removed when the shift lever is not in Park.",
  nhtsa_campaign_number: "19V615000",
  component: "ELECTRICAL SYSTEM:IGNITION",
  models: "BEETLE;GOLF",
  model_years: "2018;2019",
  confidence: "high",
  matched: true,
  dictionary_version: 1,
};
const miss = { ...campaign, campaign_code: "", recall_class: "", description: "", matched: false };
const registration = {
  vin: WATCH_VIN,
  vehicle: { year: 2020, make: "HONDA", model: "ACCORD", trim: "EX-L" },
  events: ["recall_new", "value_shift"],
  value_alert: { interval_days: 7, threshold_percent: 8, comparison_days: 30 },
  webhook_url: "https://example.com/hook",
  metadata: { fleet_id: "north" },
  created_at: "2026-11-20T10:00:00.000Z",
  webhook_health: "healthy",
};

type Contract = {
  tool: string;
  title?: string;
  args: Record<string, unknown>;
  method: "GET" | "POST" | "DELETE";
  path: string;
  query?: Record<string, string>;
  body?: unknown;
  status?: number;
  response: unknown;
  expected: string[];
};

const collateralArgs = { vin: VIN, mileage: 42000, zip: "20878", loan_term_months: 48 };

const CONTRACTS: Contract[] = [
  {
    tool: "get_vehicle_tco",
    args: { vin: "4T1BF1FK6HU280187", zip: "20878", annual_miles: 12000, years: 5 },
    method: "GET",
    path: "/v1/vehicle/tco",
    query: { vin: "4T1BF1FK6HU280187", zip: "20878", annual_miles: "12000", years: "5" },
    response: tco,
    expected: [
      "**Vehicle:** 2017 Toyota Camry",
      "**Total Cost (5 years):** $30,000",
      "**Cost per Mile:** $0.5000",
      "- **Depreciation:** $15,000 ($3,000/year, 50%) — CarsXE model",
      "- **Difference:** $1,500 less than this vehicle",
    ],
  },
  {
    tool: "get_vehicle_tco",
    title: "without years, mileage or an EV reference",
    args: { vin: "4T1BF1FK6HU280187", zip: "20878", annual_miles: 0 },
    method: "GET",
    path: "/v1/vehicle/tco",
    query: { vin: "4T1BF1FK6HU280187", zip: "20878", annual_miles: "0" },
    response: {
      ...tco,
      tco_summary: { ...tco.tco_summary, cost_per_mile: null, cost_per_km: null, cost_percentile_vs_segment: null, interpretation: null },
      ev_comparison: null,
    },
    expected: ["**Monthly Average:** $500"],
  },
  {
    tool: "get_collateral_score",
    args: collateralArgs,
    method: "POST",
    path: "/v1/vehicle/collateral-score",
    body: collateralArgs,
    response: { success: true, input: collateralArgs, timestamp: "2026-12-30T10:00:00.000Z", ...collateralResult },
    expected: [
      "**Vehicle:** 2024 Toyota Tacoma SR5",
      "**Risk Tier:** B",
      "**Suggested Max LTV:** 110%",
      "- **Retail:** $38,250",
      "- **MSRP:** N/A",
      "- **12 months:** $34,425 (-10%)",
      "- **48 months:** N/A",
      "- **Loan maturity:** N/A",
      "- **Flood Damage:** ⚠️ Yes",
      "- **Odometer Anomaly:** Unknown (source unavailable)",
      "**Data Gaps:** accident_history",
      "**Report Generated:** 2026-12-30",
    ],
  },
  {
    tool: "submit_collateral_score_batch",
    args: { vehicles: [collateralArgs], webhook_url: "https://example.com/hook" },
    method: "POST",
    path: "/v1/vehicle/collateral-score/batch",
    body: { vehicles: [collateralArgs], webhook_url: "https://example.com/hook" },
    status: 202,
    response: { success: true, batch_id: "8k2Yw1QeR4tTnVb7XcZa", status: "processing", total: 1 },
    expected: ["**Batch ID:** 8k2Yw1QeR4tTnVb7XcZa", "`get_collateral_score_batch`"],
  },
  {
    tool: "get_collateral_score_batch",
    title: "while processing",
    args: { batch_id: "b1" },
    method: "GET",
    path: "/v1/vehicle/collateral-score/batch",
    query: { batch_id: "b1" },
    response: { success: true, batch_id: "b1", status: "processing", total: 2, processed: 1, succeeded: 1, failed: 0, completed_at: null },
    expected: ["**Processed:** 1", "still processing"],
  },
  {
    tool: "get_collateral_score_batch",
    title: "when completed",
    args: { batch_id: "b1" },
    method: "GET",
    path: "/v1/vehicle/collateral-score/batch",
    query: { batch_id: "b1" },
    response: {
      success: true,
      batch_id: "b1",
      status: "completed",
      total: 2,
      processed: 2,
      succeeded: 1,
      failed: 1,
      completed_at: "2026-12-30T10:00:00.000Z",
      results: [
        { index: 0, success: true, result: collateralResult },
        { index: 1, success: false, vin: WATCH_VIN, status: 504, message: "Request timed out.", retryable: true },
      ],
    },
    expected: [
      `1. **${VIN}** — 2024 Toyota Tacoma SR5 | Tier B | Max LTV 110% | Retail $38,250 | Flags 1 | ⚠️ Manual review`,
      `2. **${WATCH_VIN}** — ❌ Request timed out. (resubmitting may succeed)`,
    ],
  },
  {
    tool: "get_vehicle_dimensions",
    title: "by VIN",
    args: { vin: VIN },
    method: "GET",
    path: "/v1/vehicle/dimensions",
    query: { vin: VIN },
    response: dimensions,
    expected: ["- **Length:** 213 in", "- **Parking Category:** full_size", "- **Commercial:** No", "- **Max Towing:** 6500 lbs"],
  },
  {
    tool: "get_vehicle_dimensions",
    title: "by plate",
    args: { plate: "7XER187", state: "CA" },
    method: "GET",
    path: "/v1/vehicle/dimensions",
    query: { plate: "7XER187", state: "CA" },
    response: dimensions,
    expected: ["**Vehicle:** 2024 Toyota Tacoma SR5"],
  },
  {
    tool: "get_vehicle_dimensions",
    title: "with an ambiguous trim (409)",
    args: { year: "2024", make: "Toyota", model: "Tacoma", trim: "SR5" },
    method: "GET",
    path: "/v1/vehicle/dimensions",
    query: { year: "2024", make: "Toyota", model: "Tacoma", trim: "SR5" },
    status: 409,
    response: { success: false, message: "Trim is ambiguous.", trim_options: ["SR5 4dr Double Cab", "SR5 4dr XtraCab"] },
    expected: ["❌ Failed to retrieve vehicle dimensions. Trim is ambiguous.", "- SR5 4dr XtraCab"],
  },
  {
    tool: "classify_vehicle_from_image",
    args: { imageUrl: "https://example.com/plate.jpg" },
    method: "POST",
    path: "/v1/vehicle/classify",
    body: { upload_url: "https://example.com/plate.jpg" },
    response: dimensions,
    expected: ["### 📐 Vehicle Dimensions", "- **Weight Class:** class_2"],
  },
  {
    tool: "get_recall_campaign",
    args: { make: "Volkswagen", code: "37M2" },
    method: "GET",
    path: "/v1/recalls-campaigns",
    query: { make: "Volkswagen", code: "37M2" },
    response: { success: true, input: { make: "volkswagen", code: "37M2" }, data: campaign, timestamp: "2026-09-25T12:29:09.352Z" },
    expected: ["**Campaign Code:** 37M2", "- **NHTSA Campaign:** 19V615000", "- **Models:** BEETLE, GOLF"],
  },
  {
    tool: "get_recall_campaigns_bulk",
    args: { make: "Volkswagen", codes: ["37M2", "NOPE", "37m2"] },
    method: "POST",
    path: "/v1/recalls-campaigns/bulk",
    body: { make: "Volkswagen", codes: ["37M2", "NOPE", "37m2"] },
    response: {
      success: true,
      matched: [
        { index: 0, input: { make: "volkswagen", code: "37M2" }, data: campaign },
        { index: 2, input: { make: "volkswagen", code: "37m2" }, data: campaign },
      ],
      unmatched: [{ index: 1, input: { make: "volkswagen", code: "NOPE" }, data: miss }],
      timestamp: "2026-09-25T12:29:09.352Z",
    },
    expected: ["**Matched:** 2", "**37M2** (sent as 37m2)", "**No campaign found for:** NOPE"],
  },
];

const WATCHLIST_CONTRACTS: Contract[] = [
  {
    tool: "list_watchlist_vins",
    args: { limit: 1, cursor: "abc" },
    method: "GET",
    path: "/v1/watchlist",
    query: { limit: "1", cursor: "abc" },
    response: { registrations: [registration], next_cursor: "def" },
    expected: [`**${WATCH_VIN}** — 2020 HONDA ACCORD EX-L`, "- **Value Alert:** 8% change over 30 day(s), checked every 7 day(s)", "cursor `def`"],
  },
  {
    tool: "register_watchlist_vins",
    args: { vins: [WATCH_VIN], events: ["value_shift"], webhook_url: "https://example.com/hook", value_alert: { threshold_percent: 8 } },
    method: "POST",
    path: "/v1/watchlist/register",
    body: { vins: [WATCH_VIN], events: ["value_shift"], webhook_url: "https://example.com/hook", value_alert: { threshold_percent: 8 } },
    response: { registrations: [{ ...registration, webhook_secret: "whsec_test" }] },
    expected: ["**Registered:** 1", "- **Webhook Secret:** whsec_test"],
  },
  {
    tool: "unregister_watchlist_vins",
    args: { vins: [WATCH_VIN] },
    method: "DELETE",
    path: "/v1/watchlist/unregister",
    body: { vins: [WATCH_VIN] },
    response: { removed: 0 },
    expected: ["**Removed:** 0"],
  },
  {
    tool: "get_watchlist_dashboard",
    args: {},
    method: "GET",
    path: "/v1/watchlist/dashboard",
    response: {
      total_vins_monitored: 0,
      open_recalls: { total_affected_vins: 0, high_severity: 0, medium_severity: 0, low_severity: 0, remedy_available: 0, remedy_pending: 0 },
      value_alerts_30d: 0,
      webhook_health: "healthy",
    },
    expected: ["**VINs Monitored:** 0", "- **High Severity:** 0", "**Webhook Health:** healthy"],
  },
  {
    tool: "send_watchlist_test_event",
    args: { vin: WATCH_VIN },
    method: "POST",
    path: "/v1/watchlist/test",
    body: { vin: WATCH_VIN },
    status: 202,
    response: { event_id: "evt_1", delivery_status: "pending" },
    expected: ["**Event ID:** evt_1", "**Delivery Status:** pending"],
  },
  {
    tool: "list_watchlist_events",
    args: {},
    method: "GET",
    path: "/v1/watchlist/events",
    response: {
      events: [
        {
          payload: {
            event_id: "evt_2",
            event_type: "value_shift",
            timestamp: "2026-11-20T10:00:00.000Z",
            vin: WATCH_VIN,
            vehicle: registration.vehicle,
            data: { retail_value: 9400, percent_change: -6 },
            metadata: {},
          },
          delivery_status: "success",
          attempts: 1,
          last_attempt_at: "2026-11-20T10:00:05.000Z",
          next_attempt_at: null,
          http_status: 200,
        },
      ],
      next_cursor: null,
    },
    expected: ["- **percent_change:** -6", "- **Delivery:** success (1 attempt(s), HTTP 200)", "- **Last Attempt:** 2026-11-20T10:00:05.000Z"],
  },
];

const WATCHLIST_TOOLS = WATCHLIST_CONTRACTS.map(({ tool }) => tool);

describe("new endpoint tools", () => {
  const realFetch = globalThis.fetch;
  const realError = console.error;
  const realEnv = process.env[WATCHLIST_ENV];
  let sent: Sent[];
  let reply: () => Response;

  beforeEach(() => {
    sent = [];
    reply = () => assert.fail("unexpected request");
    delete process.env[WATCHLIST_ENV];
    console.error = () => {};
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      sent.push({
        method: init?.method ?? "GET",
        url: new URL(String(input)),
        contentType: new Headers(init?.headers).get("content-type"),
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      return reply();
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    console.error = realError;
    if (realEnv === undefined) delete process.env[WATCHLIST_ENV];
    else process.env[WATCHLIST_ENV] = realEnv;
  });

  async function withClient<T>(
    fn: (client: Client) => Promise<T>,
    apiKey: string | null = API_KEY,
  ): Promise<T> {
    const server = new McpServer({ name: "carsxe-test", version: "1.0.0" });
    registerAllTools(server, () => apiKey);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "harness", version: "1.0.0" });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
      return await fn(client);
    } finally {
      await client.close();
      await server.close();
    }
  }

  async function callTool(
    { tool, args }: Pick<Contract, "tool" | "args">,
    { apiKey, source = "mcp" }: { apiKey?: string | null; source?: CarsxeSource } = {},
  ) {
    const result = (await withCarsxeSource(source, () =>
      withClient((client) => client.callTool({ name: tool, arguments: args }), apiKey),
    )) as { content: { type: string; text: string }[]; isError?: boolean };
    return { text: result.content[0].text, isError: result.isError };
  }

  const listTools = () => withClient(async (client) => (await client.listTools()).tools);

  for (const contract of [...CONTRACTS, ...WATCHLIST_CONTRACTS]) {
    const name = [contract.tool, contract.title].filter(Boolean).join(" ");
    const enable = () => {
      if (WATCHLIST_TOOLS.includes(contract.tool)) process.env[WATCHLIST_ENV] = "1";
    };

    it(`${name}: sends the documented request and formats the response`, async () => {
      enable();
      reply = () => Response.json(contract.response, { status: contract.status ?? 200 });
      const { text } = await callTool(contract, { source: "claude_connector" });
      assert.equal(sent.length, 1);
      const [request] = sent;
      assert.equal(request.method, contract.method);
      assert.equal(request.url.origin + request.url.pathname, `https://api.carsxe.com${contract.path}`);
      assert.deepEqual(Object.fromEntries(request.url.searchParams), {
        key: API_KEY,
        source: "claude_connector",
        ...contract.query,
      });
      assert.deepEqual(request.body, contract.body);
      assert.equal(request.contentType, contract.body ? "application/json" : null);
      for (const part of contract.expected) assert.ok(text.includes(part), `missing "${part}" in:\n${text}`);
      assert.doesNotMatch(text, /undefined|NaN|\[object|\bnull\b/);
    });

    it(`${name}: returns ❌ text for API errors, network errors, and a missing key`, async () => {
      enable();
      reply = () => Response.json({ success: false, message: "Not enabled for this account." }, { status: 403 });
      assert.match((await callTool(contract)).text, /^❌ Failed to .*Not enabled for this account\./);

      reply = () => new Response("<html>Bad gateway</html>", { status: 502 });
      assert.match((await callTool(contract)).text, /^❌ Failed to /);

      reply = () => {
        throw new TypeError("fetch failed");
      };
      assert.match((await callTool(contract)).text, /^❌ Failed to /);

      sent = [];
      assert.match((await callTool(contract, { apiKey: null })).text, /^❌ API key not provided/);
      assert.equal(sent.length, 0);
    });
  }

  it("get_vehicle_dimensions sends nothing unless exactly one complete lookup is given", async () => {
    for (const args of [
      {},
      { vin: VIN, plate: "7XER187", state: "CA" },
      { plate: "7XER187" },
      { year: "2024", make: "Toyota", model: "Tacoma" },
    ]) {
      const { text } = await callTool({ tool: "get_vehicle_dimensions", args });
      assert.match(text, /^❌ Provide exactly one of/);
    }
    assert.equal(sent.length, 0);
  });

  it("rejects arguments outside the documented limits without a request", async () => {
    process.env[WATCHLIST_ENV] = "1";
    for (const [tool, args] of [
      ["get_vehicle_tco", { vin: VIN, zip: "2087", annual_miles: 12000 }],
      ["get_vehicle_tco", { vin: VIN, zip: "20878", annual_miles: 12000, years: 31 }],
      ["get_collateral_score", { ...collateralArgs, loan_term_months: 97 }],
      ["submit_collateral_score_batch", { vehicles: [] }],
      ["submit_collateral_score_batch", { vehicles: Array(501).fill(collateralArgs) }],
      ["get_recall_campaigns_bulk", { make: "Volkswagen", codes: Array(101).fill("37M2") }],
      ["unregister_watchlist_vins", { vins: Array(26).fill(WATCH_VIN) }],
    ] as [string, Record<string, unknown>][]) {
      const { text, isError } = await callTool({ tool, args });
      assert.equal(isError, true, tool);
      assert.match(text, /validation/i, tool);
    }
    assert.equal(sent.length, 0);
  });

  it("states credit costs only where they are fixed", async () => {
    process.env[WATCHLIST_ENV] = "1";
    const tools = new Map((await listTools()).map((tool) => [tool.name, tool.description ?? ""]));
    const costs = (name: string) => tools.get(name)?.match(/\d+ credits?/g) ?? [];
    assert.deepEqual(costs("get_vehicle_tco"), ["25 credits"]);
    assert.deepEqual(costs("classify_vehicle_from_image"), ["9 credits"]);
    assert.deepEqual(costs("get_vehicle_dimensions"), ["2 credits", "7 credits"]);
    assert.deepEqual(costs("get_recall_campaign"), ["5 credits"]);
    assert.match(tools.get("get_recall_campaigns_bulk") ?? "", /5 credits per matched code/);
    // Accounts can have their own prices, so every stated cost must say it is the default.
    for (const [name, description] of tools) {
      if (costs(name).length === 0) continue;
      assert.match(description, /by default; managed or enterprise pricing can differ\./, name);
    }
    for (const name of [
      "get_collateral_score",
      "submit_collateral_score_batch",
      "get_collateral_score_batch",
      ...WATCHLIST_TOOLS,
    ]) {
      assert.ok(tools.has(name), name);
      assert.deepEqual(costs(name), [], name);
    }
  });

  it("registers the watchlist tools only when CARSXE_ENABLE_WATCHLIST is 1", async () => {
    for (const value of [undefined, "", "0", "false"]) {
      if (value === undefined) delete process.env[WATCHLIST_ENV];
      else process.env[WATCHLIST_ENV] = value;
      assert.deepEqual((await listTools()).filter(({ name }) => name.includes("watchlist")), []);
    }
    process.env[WATCHLIST_ENV] = "1";
    const names = (await listTools()).map(({ name }) => name).filter((name) => name.includes("watchlist"));
    assert.deepEqual(names.sort(), [...WATCHLIST_TOOLS].sort());
  });

  it("marks only unregister_watchlist_vins as destructive", async () => {
    process.env[WATCHLIST_ENV] = "1";
    const tools = await listTools();
    assert.deepEqual(
      tools.filter((tool) => tool.annotations?.destructiveHint !== false).map(({ name }) => name),
      ["unregister_watchlist_vins"],
    );
    assert.deepEqual(
      tools.filter((tool) => WATCHLIST_TOOLS.includes(tool.name) && !tool.annotations?.readOnlyHint).map(({ name }) => name),
      ["register_watchlist_vins", "unregister_watchlist_vins", "send_watchlist_test_event"],
    );
  });
});
