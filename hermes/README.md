# CarsXE plugin for Hermes Agent

![CarsXE](../assets/logo.png)

Vehicle data from [CarsXE](https://carsxe.com) inside [Hermes Agent](https://github.com/NousResearch/hermes-agent). The plugin connects Hermes to the hosted CarsXE MCP server, so the agent can decode VINs and license plates, check recalls, history, market value, lien and theft, and more.

This is a portable Agent Plugins v1 package (`plugin.json` + `mcp.json`). It holds configuration only, no code.

## Install

1. Get an API key from the [CarsXE developer dashboard](https://carsxe.com/dashboard/developer).
2. Install and enable the plugin:

   ```bash
   hermes plugins install carsxe/carsxe-mcp-server/hermes --enable
   ```

3. Set your key, either in the plugin settings:

   ```bash
   hermes plugins config carsxe
   ```

   or by adding it to `~/.hermes/.env`:

   ```bash
   CARSXE_API_KEY=your_api_key
   ```

4. Start a new Hermes session (or run `/reload mcp`). The CarsXE tools show up as `mcp__carsxe__<tool>`.

## Tools

| Tool | What it does |
| --- | --- |
| `get_vehicle_specs` | Decode a VIN into specs, trim, engine, and equipment |
| `decode_international_vin` | Decode an international VIN |
| `decode_license_plate` | Decode a license plate to its VIN and basic vehicle info |
| `get_market_value` | Estimated market value by VIN |
| `get_vehicle_history` | Vehicle history report by VIN |
| `get_vehicle_recalls` | Safety recalls by VIN |
| `get_recalls_by_ymm` | Safety recalls by year, make, and model |
| `submit_recalls_batch`, `get_recalls_batch_status`, `get_recalls_batch_results`, `download_recalls_batch` | Bulk recall checks for up to 10,000 VINs |
| `get_recall_campaign`, `get_recall_campaigns_bulk` | Manufacturer recall campaigns by campaign code |
| `get_vehicle_tco` | Total cost of ownership by VIN, ZIP, and yearly mileage |
| `get_collateral_score`, `submit_collateral_score_batch`, `get_collateral_score_batch` | Collateral risk score for one vehicle or up to 500 |
| `get_vehicle_dimensions`, `classify_vehicle_from_image` | Dimensions and size class by VIN, plate, year/make/model/trim, or plate photo |
| `get_vehicle_images` | Vehicle images by make, model, and filters |
| `decode_obd_code` | Decode an OBD-II trouble code (for example P0115) |
| `extract_vin_from_image` | Read a VIN from an image URL (OCR) |
| `read_license_plate_from_image` | Read license plates from an image URL (OCR) |
| `check_lien_and_theft` | Lien and theft records by VIN |
| `get_year_make_model` | Vehicle info by year, make, model, and trim |
| `get_ymm_options` | List year, make, model, and trim options |

The server also offers `render_vehicle_card`, `render_market_value`, and `render_recalls` for hosts that show MCP Apps cards. The tool list is served by the remote server, so it can change without a new plugin version.

## What to know before you install

- **Network calls.** Every tool call, with its arguments (VINs, plates, image URLs), goes to `mcp.carsxe.com`, which calls the CarsXE API at `api.carsxe.com`.
- **Your API key.** Hermes sends `CARSXE_API_KEY` to `mcp.carsxe.com` in the `X-API-Key` header. The plugin does not store it anywhere else.
- **Usage and billing.** Calls count against your CarsXE plan. Requests are tagged `source=hermes` so CarsXE can see which client they came from.
- **Write-like tools.** All tools are read-only lookups except `submit_recalls_batch` and `submit_collateral_score_batch`, which start a bulk job on your account.
- No shell commands, no local files, no background processes.

## Support

- [CarsXE API docs](https://api.carsxe.com/docs)
- [GitHub Issues](https://github.com/carsxe/carsxe-mcp-server/issues)
- [CarsXE](https://carsxe.com)
