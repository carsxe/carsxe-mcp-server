# 🚗 CarsXE MCP Server

[![Listed on AgentForge](https://agentforge.community/api/badge/glama-carsxe-cars-xe)](https://agentforge.community/server/glama-carsxe-cars-xe?ref=badge) [![carsxe/carsxe-mcp-server MCP server](https://glama.ai/mcp/servers/carsxe/carsxe-mcp-server/badges/score.svg)](https://glama.ai/mcp/servers/carsxe/carsxe-mcp-server) [![mcp.market](https://mcp.market/badge/carsxe-mcp.svg)](https://mcp.market/server/carsxe-mcp) [![LobeHub MCP](https://lobehub.com/badge/mcp/carsxe-carsxe-mcp-server)](https://lobehub.com/mcp/carsxe-carsxe-mcp-server)

The CarsXE MCP server exposes vehicle data from [CarsXE](https://carsxe.com) as Model Context Protocol tools. Connect it to Claude, Cursor, VS Code, ChatGPT, or any other MCP client to look up specs, history, recalls, market value, plates, and more, with Markdown responses that are easy to read in a chat.

## Contents

- [Products](#products)
- [Quick start](#quick-start)
- [Connect your client](#connect-your-client)
- [Tools](#tools)
- [Directory source tags](#directory-source-tags)
- [ChatGPT and MCP Apps UI](#chatgpt-and-mcp-apps-ui)
- [Authentication](#authentication)
- [Support](#support)
- [License](#license)

## Products

The server exposes these CarsXE products as MCP tools. See the [tools table](#tools) for a one-line description of each tool.

| Product | Description | Tools |
| --- | --- | --- |
| [Vehicle Specs](https://carsxe.com/vehicle-specifications) | Decode a 17-character VIN into trim, engine, equipment, and other specifications. | `get_vehicle_specs` |
| [International VIN](https://carsxe.com/international-vin-decoder) | Decode an international VIN for detailed vehicle information. | `decode_international_vin` |
| [License Plate Decoder](https://carsxe.com/vehicle-plate-decoder) | Decode a license plate to get the VIN and basic vehicle info. | `decode_license_plate` |
| [Market Value](https://carsxe.com/vehicle-market-value) | Get the estimated market value for a vehicle by VIN. | `get_market_value` |
| [Vehicle History](https://carsxe.com/vehicle-history) | Get a comprehensive vehicle history report by VIN. | `get_vehicle_history` |
| [Vehicle Images](https://carsxe.com/vehicle-images) | Get vehicle images by make, model, and optional filters. | `get_vehicle_images` |
| [Recalls](https://carsxe.com/vehicle-recalls) | Look up safety recalls by VIN, by year/make/model, or in bulk batches of up to 10,000 VINs. | `get_vehicle_recalls`, `get_recalls_by_ymm`, `submit_recalls_batch`, `get_recalls_batch_status`, `get_recalls_batch_results`, `download_recalls_batch` |
| [Lien & Theft](https://carsxe.com/lien-theft-check) | Check lien and theft records for a vehicle by VIN. | `check_lien_and_theft` |
| [Year/Make/Model](https://carsxe.com/year-make-model) | Look up catalog specs without a VIN, and list cascading year, make, model, trim, or variant options. | `get_year_make_model`, `get_ymm_options` |
| [OBD Code Decoder](https://carsxe.com/obd-codes-decoder) | Decode an OBD-II diagnostic trouble code into a diagnosis. | `decode_obd_code` |
| [Image Recognition](https://carsxe.com/vin-ocr) | Extract a VIN from a photo ([VIN OCR](https://carsxe.com/vin-ocr)) or read a license plate from a photo ([plate recognition](https://carsxe.com/vehicle-plate-recognition)). | `extract_vin_from_image`, `read_license_plate_from_image` |
| [ChatGPT / MCP Apps UI](#chatgpt-and-mcp-apps-ui) | Render inline vehicle, market-value, and recalls cards on hosts that support MCP Apps, including ChatGPT. | `render_vehicle_card`, `render_market_value`, `render_recalls` |

## Quick start

The hosted server is at [`https://mcp.carsxe.com/mcp`](https://mcp.carsxe.com/mcp). It uses Streamable HTTP.

For any MCP client that supports OAuth:

1. Add a remote MCP server with URL `https://mcp.carsxe.com/mcp`.
2. When the client prompts you, sign in on the CarsXE consent page and approve access.

That runs an OAuth 2.1 Authorization Code + PKCE flow. You do not need to paste an API key into the client config.

Some desktop clients still use an API key instead of OAuth. Get a key from the [CarsXE developer dashboard](https://api.carsxe.com/dashboard/developer) and follow the client steps below. Never commit or paste a real key into this repository.

## Connect your client

All of the configs below use the same remote endpoint: `https://mcp.carsxe.com/mcp`. Replace `YOUR_API_KEY` with your CarsXE API key where a key is required.

### Cursor Marketplace / Grok Bot

If CarsXE is available in the [Cursor Marketplace](https://cursor.com/marketplace) (Grok Bot uses the same catalog), install it from there. Then open **Plugins → Configure** and set `CARSXE_API_KEY` from the [developer dashboard](https://api.carsxe.com/dashboard/developer).

The Cursor deeplink in the next section remains available as a fallback.

### Claude Desktop

1. Install [Claude Desktop](https://claude.ai/download).
2. Open **Claude → Settings → Developer → Edit Config**.
3. In `claude_desktop_config.json`, add or update the `mcpServers` entry:

   ```json
   "mcpServers": {
     "carsxe": {
       "command": "npx",
       "args": [
         "mcp-remote@latest",
         "https://mcp.carsxe.com/mcp",
         "--header",
         "X-API-Key: YOUR_API_KEY"
       ]
     }
   }
   ```

4. Save the file, then close and reopen Claude Desktop.
5. Confirm **CarsXE** appears in the tools list, and try a tool such as `get_vehicle_specs`. The key must belong to an active subscription.

You can keep other MCP servers alongside this one under `"mcpServers"`.

### Cursor

If the marketplace listing is not available yet, use this install link:

[Install CarsXE MCP for Cursor](cursor://anysphere.cursor-deeplink/mcp/install?name=CarsXE&config=eyJuYW1lIjoiQ2Fyc1hFIiwidXJsIjoiaHR0cHM6Ly9tY3AuY2Fyc3hlLmNvbS9tY3AiLCJoZWFkZXJzIjp7IlgtQVBJLUtleSI6IllPVVJfQVBJX0tFWSJ9fQ==)

The install dialog is pre-filled with:

| Field | Value |
| --- | --- |
| **Name** | CarsXE |
| **Type** | streamableHttp |
| **URL** | https://mcp.carsxe.com/mcp |
| **Header** | `X-API-Key: YOUR_API_KEY` |

Replace `YOUR_API_KEY` with your [CarsXE API key](https://api.carsxe.com/dashboard/developer), then click **Install**.

### Visual Studio Code (GitHub Copilot)

[Install CarsXE MCP for VS Code](vscode:mcp/install?%7B%22name%22%3A%22CarsXE%22%2C%22url%22%3A%22https%3A%2F%2Fmcp.carsxe.com%2Fmcp%22%2C%22headers%22%3A%7B%22X-API-Key%22%3A%22YOUR_API_KEY%22%7D%7D)

After clicking install, add your API key:

1. Open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`).
2. Run **MCP: List Servers**.
3. Select **CarsXE**, then **Show Configuration**.
4. Replace `YOUR_API_KEY` with your [CarsXE API key](https://api.carsxe.com/dashboard/developer):

   ```json
   "CarsXE": {
     "type": "http",
     "url": "https://mcp.carsxe.com/mcp",
     "headers": {
       "X-API-Key": "YOUR_API_KEY"
     }
   }
   ```

5. Save the file. VS Code should connect automatically.

GitHub Copilot must be installed, with agent mode enabled (`chat.agent.enabled` in VS Code settings).

### Windsurf

1. Open **Windsurf Settings → MCP** (or press `Ctrl+,` and search for MCP).
2. Click **Edit Config** to open `~/.codeium/windsurf/mcp_config.json`.
3. Add:

   ```json
   {
     "mcpServers": {
       "carsxe": {
         "command": "npx",
         "args": [
           "mcp-remote@latest",
           "https://mcp.carsxe.com/mcp",
           "--header",
           "X-API-Key: YOUR_API_KEY"
         ]
       }
     }
   }
   ```

4. Reload the window or restart Windsurf. CarsXE tools appear in the Cascade chat panel.

### Other clients

For any other MCP-compatible client:

- **Endpoint:** `https://mcp.carsxe.com/mcp`
- **Transport:** Streamable HTTP
- **Auth:** OAuth 2.1, if the client supports it. Otherwise use your API key as shown in the configs above.

See your client's MCP documentation for the exact configuration format.

## Tools

These are the tools the server registers for MCP clients. Each one returns Markdown that is easy to read in a chat. Hosts that support MCP Apps can also render cards from the three `render_*` tools after calling the matching data tool.

| Tool | Description |
| --- | --- |
| `get_vehicle_specs` | Get comprehensive vehicle specifications by VIN |
| `decode_license_plate` | Decode a vehicle's license plate to get VIN and basic vehicle info |
| `decode_international_vin` | Decode an international VIN and get detailed vehicle info |
| `get_market_value` | Get the estimated market value for a vehicle by VIN |
| `get_vehicle_history` | Get a comprehensive vehicle history report by VIN |
| `get_vehicle_images` | Get vehicle images by make, model, and optional filters |
| `get_vehicle_recalls` | Get vehicle recall information by VIN |
| `extract_vin_from_image` | Recognize and extract the VIN from a vehicle image URL using OCR |
| `get_year_make_model` | Get comprehensive vehicle info by year, make, model, and optional trim |
| `decode_obd_code` | Decode an OBD-II diagnostic trouble code (DTC) such as P0115 and get diagnosis information |
| `read_license_plate_from_image` | Recognize and extract license plate(s) from a vehicle image URL |
| `check_lien_and_theft` | Get lien and theft information for a vehicle by VIN |
| `get_recalls_by_ymm` | Get safety recall information by year, make, and model (no VIN required) |
| `submit_recalls_batch` | Submit an async bulk recall check for up to 10,000 VINs (JSON list, inline CSV, and/or CSV URL) |
| `get_recalls_batch_status` | Check the status of a previously submitted recalls batch |
| `get_recalls_batch_results` | Fetch completed bulk recall results as JSON (use after status is completed or partial) |
| `download_recalls_batch` | Download completed bulk recall results as CSV (use after status is completed or partial) |
| `get_ymm_options` | List cascading year, make, model, trim, or variant options for dropdowns. Omit filters to list years; add year for makes, make for models, then model for variants. |
| `render_vehicle_card` | Render a visual vehicle identity card (VIN + key specs). Always call `get_vehicle_specs` first, then pass that tool's structured result. |
| `render_market_value` | Render a visual market-value card with retail and trade-in bands. Always call `get_market_value` first, then pass that tool's structured result. |
| `render_recalls` | Render a visual open-recalls card. Always call `get_vehicle_recalls` first, then pass that tool's structured result. |

### Example conversations

You can chain tools in a single conversation:

**Pre-purchase due diligence**

1. Decode plate `7XER187` in California
2. Now get its full history
3. Does it have any open recalls?
4. What's it worth if I buy it today?

**Spotted a car on the street**

1. Read the plate from this image: `[photo URL]`
2. Look up that plate in Texas
3. Show me photos of that car model

**Mechanic / service shop**

1. Decode this VIN from the dashboard photo: `[image URL]`
2. Get its full specs
3. My customer says the check engine code is P0300 — what does that mean for this vehicle?

**Fleet recall scan**

1. List Toyota models for 2020
2. Check recalls for a 2020 Toyota Camry
3. Submit a recalls batch for these inventory VINs: `[list]`
4. Check the batch status, then show results

## Directory source tags

Directories that list CarsXE tag their traffic by adding `?source=` to the hosted URL. CarsXE API calls made from that connection then carry that `source`, so usage can be split per directory.

| Directory | URL |
| --- | --- |
| Kilo Code | `https://mcp.carsxe.com/mcp?source=kilo` |
| Kiro | `https://mcp.carsxe.com/mcp?source=kiro` |
| CuratedMCP | `https://mcp.carsxe.com/mcp?source=curatedmcp` |
| Perplexity | `https://mcp.carsxe.com/mcp?source=perplexity` |
| Slack | `https://mcp.carsxe.com/mcp?source=slack` |

- Only these values count (`URL_SOURCES` in `src/utils/carsxeApi.ts`). Case and surrounding spaces are ignored. Any other value is ignored and auto-detection is used (`chatgpt_plugin`, `claude_connector`, or `mcp`).
- MCP clients send every request to the configured URL, query string included, so the tag arrives on each call. A client that strips the query string falls back to auto-detection.
- OAuth is unaffected. The token audience is matched on origin and path, so `https://mcp.carsxe.com/mcp?source=kilo` and `https://mcp.carsxe.com/mcp` are the same resource.
- Hosted server only. The Cloudflare Worker and stdio builds always send `mcp`.
- A new value must be added to `API_CALL_SOURCE_TYPES` in carsxe/mono first.

## ChatGPT and MCP Apps UI

Hosts that implement [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview) (including [ChatGPT](https://developers.openai.com/apps-sdk/mcp-apps-in-chatgpt)) can show inline vehicle cards. CarsXE keeps fetch tools as data tools and mounts UI only from dedicated render tools, so ChatGPT does not remount an iframe on every lookup.

Recommended call flow:

1. Call a data tool (`get_vehicle_specs`, `get_market_value`, or `get_vehicle_recalls`). It returns Markdown plus `structuredContent` — no `_meta.ui.resourceUri`.
2. The model may refine that structured result.
3. Call the matching render tool (`render_vehicle_card`, `render_market_value`, or `render_recalls`) with those fields.
4. The host loads the `ui://carsxe/…` HTML resource (`text/html;profile=mcp-app`) and renders the card once.

Cards use published tokens from [`@carsxe/design-system`](https://ui.carsxe.com/docs/theming) (`--primary` `#065774`, `--background` `#F9F9F9`, `--card` `#FFFFFF`, rounded-2xl chrome) and the official `Logo` assets `https://ui.carsxe.com/logo-light.png` / `logo-dark.png`.

Auth is unchanged: MCP still requires an API key or OAuth. x402 remains REST-only.

Preview the cards locally (no API key, mock data):

```bash
npm run preview:ui
```

Then open `previews/vehicle-card.html`, `previews/market-value.html`, and `previews/recalls.html` in a browser.

### ChatGPT directory package

The uploadable OpenAI Plugins package (v1.3.1) is separate from the root `plugin.json` and `mcp.json`. Those root files keep the `X-API-Key` header for Claude and Cursor and are not part of the ChatGPT ZIP. Build and upload steps are in [docs/chatgpt-plugin.md](docs/chatgpt-plugin.md).

```bash
npm run build:chatgpt-plugin
```

## Authentication

The hosted server at `https://mcp.carsxe.com/mcp` supports two authentication methods:

1. **OAuth 2.1** — used by hosted MCP clients such as the Claude.ai custom connector. Clicking **Connect** in Claude.ai runs a standard Authorization Code + PKCE flow: dynamic client registration (RFC 7591), browser sign-in on the CarsXE consent page, then token exchange. Access tokens (`mcp_at_*`, 1 h) map to the user's CarsXE API key; refresh tokens (`mcp_rt_*`, 90 d) are rotated on every refresh.
2. **API key** — used by Claude Desktop / `mcp-remote` and other local clients. The server accepts a `?key=` query parameter, an `X-API-Key` header, or `Authorization: Bearer <api-key>`, as shown in the client configs above. Never commit a real key.

Requests with no credentials get `401` with a `WWW-Authenticate` challenge, which is what prompts OAuth-capable clients to start the flow.

See [docs/chatgpt-plugin.md](docs/chatgpt-plugin.md) for how the ChatGPT plugin connector is recognized.

### Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `OAUTH_ISSUER` | `https://mcp.carsxe.com` | Issuer / endpoint base in the discovery metadata |
| `OAUTH_WEB_BASE` | `https://api.carsxe.com` | CarsXE web app hosting the OAuth logic |
| `MCP_OAUTH_INTERNAL_SECRET` | _(unset)_ | Set in the host environment, never commit. When unset, OAuth bearer tokens are rejected but API-key auth keeps working. |

The Cloudflare Workers deployment (`src/index.ts`) does not serve the OAuth surface — only the GCP Cloud Run deployment (`src/index.gcp.ts`) behind `mcp.carsxe.com` does.

## Support

- [GitHub Issues](https://github.com/carsxe/carsxe-mcp-server/issues)
- [CarsXE](https://carsxe.com)
- [Developer dashboard](https://api.carsxe.com/dashboard/developer)

## License

This project is licensed under the [MIT License](LICENSE).
