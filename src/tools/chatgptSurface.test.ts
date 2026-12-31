import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  CHATGPT_OAUTH_AUDIENCE,
  classifyIncomingCredential,
  detectSource,
  isChatgptOauthSurface,
  parseUrlSource,
} from "../chatgptSurface.js";
import { readIntrospectionBody } from "../oauth.js";
import { getRegisteredTools, registerAllTools } from "../registerTools.js";
import { URL_SOURCES } from "../utils/carsxeApi.js";

/** Removed for every surface. They must never come back. */
const REMOVED_OWNER_TOOLS = [
  "get_ownership_by_vin",
  "get_ownership_by_person",
  "get_ownership_by_address",
  "get_ownership_by_zip",
];

type Handler = (request: { method: string; params?: unknown }, extra: unknown) => Promise<unknown>;

function handlers(server: McpServer): Map<string, Handler> {
  return (
    server as unknown as { server: { _requestHandlers: Map<string, Handler> } }
  ).server._requestHandlers;
}

function createServer() {
  const server = new McpServer({ name: "carsxe-test", version: "1.3.1" });
  registerAllTools(server, () => null);
  return server;
}

describe("ChatGPT OAuth surface", () => {
  it("treats OpenAI's MCP user agent on an OAuth token as ChatGPT", () => {
    assert.equal(
      isChatgptOauthSurface({
        oauthAccessToken: true,
        userAgent: "openai-mcp/1.0.0",
        audience: null,
      }),
      true,
    );
    assert.equal(
      isChatgptOauthSurface({
        oauthAccessToken: true,
        userAgent: "openai-mcp/1.0.0 (Codex)",
        audience: null,
      }),
      true,
    );
  });

  it("treats an OAuth token whose audience is the MCP resource as ChatGPT", () => {
    assert.equal(
      isChatgptOauthSurface({
        oauthAccessToken: true,
        userAgent: "python-httpx/0.27.0",
        audience: CHATGPT_OAUTH_AUDIENCE,
      }),
      true,
    );
    assert.equal(
      isChatgptOauthSurface({
        oauthAccessToken: true,
        userAgent: null,
        audience: `${CHATGPT_OAUTH_AUDIENCE}/`,
      }),
      true,
    );
    assert.equal(
      isChatgptOauthSurface({
        oauthAccessToken: true,
        userAgent: null,
        audience: `${CHATGPT_OAUTH_AUDIENCE}?source=kilo`,
      }),
      true,
    );
  });

  it("keeps Claude OAuth and API-key callers off the ChatGPT surface", () => {
    assert.equal(
      isChatgptOauthSurface({
        oauthAccessToken: true,
        userAgent: "claude-user",
        audience: null,
      }),
      false,
    );
    assert.equal(
      isChatgptOauthSurface({
        oauthAccessToken: false,
        userAgent: "openai-mcp/1.0.0",
        audience: CHATGPT_OAUTH_AUDIENCE,
      }),
      false,
    );
    assert.equal(
      classifyIncomingCredential({
        xApiKey: "carsxe_test_key",
        authorization: "Bearer mcp_at_abc",
        userAgent: "openai-mcp/1.0.0",
      }).kind,
      "api-key",
    );
    assert.equal(
      classifyIncomingCredential({
        authorization: "Bearer mcp_at_abc",
        userAgent: "openai-mcp/1.0.0",
      }).kind,
      "oauth",
    );
    assert.equal(
      classifyIncomingCredential({
        authorization: "Bearer plain-api-key",
        userAgent: "Claude-Desktop",
      }).kind,
      "api-key",
    );
    assert.equal(
      classifyIncomingCredential({ queryKey: "plain-api-key" }).kind,
      "api-key",
    );
  });

  it("reads aud from introspection and tolerates responses that omit it", () => {
    assert.deepEqual(
      readIntrospectionBody({
        active: true,
        api_key: "key_1",
        aud: CHATGPT_OAUTH_AUDIENCE,
      }),
      { apiKey: "key_1", audience: CHATGPT_OAUTH_AUDIENCE, clientName: null },
    );
    assert.deepEqual(readIntrospectionBody({ active: true, api_key: "key_1" }), {
      apiKey: "key_1",
      audience: null,
      clientName: null,
    });
    assert.deepEqual(readIntrospectionBody({ active: false }), {
      apiKey: null,
      audience: null,
      clientName: null,
    });
  });

  it("reads client_name from introspection, trimmed, else null", () => {
    const clientName = (client_name: unknown) =>
      readIntrospectionBody({ active: true, api_key: "k", client_name })
        .clientName;
    assert.equal(clientName("  Claude  "), "Claude");
    assert.equal(clientName("Claude Code"), "Claude Code");
    assert.equal(clientName("   "), null);
    assert.equal(clientName(42), null);
    assert.equal(clientName(null), null);
  });

  it("reads an allowlisted ?source= from the MCP URL, else null", () => {
    for (const source of URL_SOURCES) assert.equal(parseUrlSource(source), source);
    for (const source of ["mcpservers", "mcp_marketplace", "toolsdk", "toolindex", "mcptc", "mcphq", "tensorblock", "lobehub", "mcpso", "mcpmarket", "grok_build", "modelscope", "antigravity", "mcpcollection", "awesomemcpzh", "hermes", "mcpcmd", "mcpvault", "botfriendly", "mcpmails", "everworks", "agentsindex", "justmcp", "ai_agents_info", "heyclaude", "claude_code_toolkit", "agent_search_engine", "awesome_mcp_list", "collective_ai_tools", "aianytime", "awesome_mcp_dhanush", "azn8", "curlship", "apilist", "mcpm", "mcpcatalog", "apitracker", "voltagent", "buttercannfly_awesome_mcp", "agentshare", "ai_agent_pages", "antigravity_plugins", "agentscout", "awesome_ai_agent_tools", "nhtanvir_mcp"]) {
      assert.equal(parseUrlSource(source), source);
    }
    assert.equal(parseUrlSource(" KILO "), "kilo");
    assert.equal(parseUrlSource(" MCP_Marketplace "), "mcp_marketplace");
    assert.equal(parseUrlSource(" Grok_Build "), "grok_build");
    assert.equal(parseUrlSource(" ModelScope "), "modelscope");
    assert.equal(parseUrlSource(" AwesomeMCPZh "), "awesomemcpzh");
    assert.equal(parseUrlSource(" Hermes "), "hermes");
    assert.equal(parseUrlSource(" MCPCmd "), "mcpcmd");
    assert.equal(parseUrlSource(" MCPVault "), "mcpvault");
    assert.equal(parseUrlSource(" BotFriendly "), "botfriendly");
    assert.equal(parseUrlSource(" MCPMails "), "mcpmails");
    assert.equal(parseUrlSource(" EverWorks "), "everworks");
    assert.equal(parseUrlSource(" AgentsIndex "), "agentsindex");
    assert.equal(parseUrlSource(" JustMCP "), "justmcp");
    assert.equal(parseUrlSource(" AI_Agents_Info "), "ai_agents_info");
    assert.equal(parseUrlSource(" HeyClaude "), "heyclaude");
    assert.equal(parseUrlSource(" Claude_Code_Toolkit "), "claude_code_toolkit");
    assert.equal(parseUrlSource(" Agent_Search_Engine "), "agent_search_engine");
    assert.equal(parseUrlSource(" Awesome_MCP_List "), "awesome_mcp_list");
    assert.equal(parseUrlSource(" Collective_AI_Tools "), "collective_ai_tools");
    assert.equal(parseUrlSource(" AIAnytime "), "aianytime");
    assert.equal(parseUrlSource(" Awesome_MCP_Dhanush "), "awesome_mcp_dhanush");
    assert.equal(parseUrlSource(" AZN8 "), "azn8");
    assert.equal(parseUrlSource(" CurlShip "), "curlship");
    assert.equal(parseUrlSource(" APIList "), "apilist");
    assert.equal(parseUrlSource(" MCPM "), "mcpm");
    assert.equal(parseUrlSource(" MCPCatalog "), "mcpcatalog");
    assert.equal(parseUrlSource(" APITracker "), "apitracker");
    assert.equal(parseUrlSource(" VoltAgent "), "voltagent");
    assert.equal(parseUrlSource(" Buttercannfly_Awesome_MCP "), "buttercannfly_awesome_mcp");
    assert.equal(parseUrlSource(" AgentShare "), "agentshare");
    assert.equal(parseUrlSource(" AI_Agent_Pages "), "ai_agent_pages");
    assert.equal(parseUrlSource(" Antigravity_Plugins "), "antigravity_plugins");
    assert.equal(parseUrlSource(" AgentScout "), "agentscout");
    assert.equal(parseUrlSource(" Awesome_AI_Agent_Tools "), "awesome_ai_agent_tools");
    assert.equal(parseUrlSource(" NHTanvir_MCP "), "nhtanvir_mcp");
    const rejected = ["foo", "kilo&x=1", "kilo x", "mcp", "chatgpt_plugin", "k".repeat(41), "kilo".repeat(20), "", "  ", null, undefined];
    for (const raw of rejected) assert.equal(parseUrlSource(raw), null, String(raw));
  });

  it("detects the CarsXE source for each caller", () => {
    const oauth = { oauthAccessToken: true };
    const cases: [Parameters<typeof detectSource>[0], string][] = [
      [{ ...oauth, userAgent: "openai-mcp/1.0.0" }, "chatgpt_plugin"],
      [{ ...oauth, audience: CHATGPT_OAUTH_AUDIENCE }, "chatgpt_plugin"],
      // ChatGPT wins even if the name mentions Claude.
      [{ ...oauth, userAgent: "openai-mcp/1.0.0", clientName: "Claude" }, "chatgpt_plugin"],
      [{ ...oauth, clientName: "Claude" }, "claude_connector"],
      [{ ...oauth, clientName: "Claude Code" }, "claude_connector"],
      [{ ...oauth, userAgent: "Claude-User/1.0" }, "claude_connector"],
      [{ oauthAccessToken: false, userAgent: "claude-code/2.0.0" }, "claude_connector"],
      [{ ...oauth, clientName: "Cursor", userAgent: "Cursor/1.0" }, "mcp"],
      [{ ...oauth, clientName: null, userAgent: null }, "mcp"],
      [{ oauthAccessToken: false, userAgent: "python-httpx/0.27.0" }, "mcp"],
      // API key with an OpenAI UA is not ChatGPT.
      [{ oauthAccessToken: false, userAgent: "openai-mcp/1.0.0", audience: CHATGPT_OAUTH_AUDIENCE }, "mcp"],
      // An allowlisted ?source= wins over every header rule.
      [{ ...oauth, userAgent: "openai-mcp/1.0.0", urlSource: "kilo" }, "kilo"],
      [{ ...oauth, audience: CHATGPT_OAUTH_AUDIENCE, urlSource: "KIRO" }, "kiro"],
      [{ ...oauth, clientName: "Claude", urlSource: "perplexity" }, "perplexity"],
      [{ oauthAccessToken: false, userAgent: "python-httpx/0.27.0", urlSource: "perplexity" }, "perplexity"],
      [{ ...oauth, userAgent: "openai-mcp/1.0.0", urlSource: "mcpservers" }, "mcpservers"],
      [{ ...oauth, clientName: "Claude", urlSource: "TOOLSDK" }, "toolsdk"],
      [{ oauthAccessToken: false, userAgent: null, urlSource: "mcp_marketplace" }, "mcp_marketplace"],
      [{ oauthAccessToken: false, userAgent: null, urlSource: "mcp-marketplace" }, "mcp"],
      // Unknown or malformed values fall back to detection.
      [{ ...oauth, userAgent: "openai-mcp/1.0.0", urlSource: "foo" }, "chatgpt_plugin"],
      [{ ...oauth, clientName: "Claude", urlSource: "kilo&x=1" }, "claude_connector"],
      [{ oauthAccessToken: false, userAgent: null, urlSource: "" }, "mcp"],
    ];
    for (const [input, expected] of cases) {
      assert.equal(detectSource(input), expected, JSON.stringify(input));
    }
  });

  it("never registers owner lookup tools and refuses calls to them", async () => {
    const server = createServer();
    const listed = await handlers(server).get("tools/list")?.(
      { method: "tools/list" },
      {},
    );
    const names = (
      listed as { tools: { name: string }[] }
    ).tools.map((tool) => tool.name);
    assert.equal(names.some((name) => /owner/i.test(name)), false);
    for (const name of REMOVED_OWNER_TOOLS) {
      assert.equal(names.includes(name), false, name);
      assert.equal(getRegisteredTools(server)[name], undefined);
      const refused = (await handlers(server).get("tools/call")?.(
        {
          method: "tools/call",
          params: { name, arguments: { vin: "1".repeat(17) } },
        },
        {},
      )) as { content?: { text?: string }[]; isError?: boolean };
      assert.equal(refused.isError, true, name);
      assert.match(refused.content?.[0]?.text ?? "", /not found/);
    }
    assert.ok(names.includes("get_vehicle_specs"));
  });
});
