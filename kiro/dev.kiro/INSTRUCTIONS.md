# CarsXE

This power connects Kiro to the hosted CarsXE MCP server at `https://mcp.carsxe.com/mcp` (Streamable HTTP). It gives the agent vehicle-data tools for specs, history, recalls, market value, plates, VIN OCR, and OBD codes.

## Setup

Set the `CARSXE_API_KEY` environment variable to your CarsXE API key (from the [CarsXE developer dashboard](https://api.carsxe.com/dashboard/developer)). Kiro sends it as the `X-API-Key` header. Never commit a real key.

## What it covers

- **Identify a vehicle:** `get_vehicle_specs` (VIN), `decode_international_vin`, `decode_license_plate` (plate + state), `get_year_make_model` and `get_ymm_options` (no VIN).
- **Check a vehicle:** `get_vehicle_history`, `check_lien_and_theft`, `get_market_value`, `get_vehicle_recalls`.
- **Recalls without a VIN or in bulk:** `get_recalls_by_ymm`, and `submit_recalls_batch` with `get_recalls_batch_status`, `get_recalls_batch_results`, and `download_recalls_batch` (up to 10,000 VINs).
- **Read photos:** `extract_vin_from_image` (VIN OCR) and `read_license_plate_from_image`.
- **Diagnostics and media:** `decode_obd_code`, `get_vehicle_images`.

## Where to start

Ask for a VIN or plate lookup, for example "Decode this plate and check its recalls". Chain tools: plate, then specs, then recalls, then market value.

Your connected client's `tools/list` response is the authoritative list of tools.
