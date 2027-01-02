---
name: plate-decoder
description: Decode a license plate to VIN and basic vehicle info via the CarsXE MCP tool decode_license_plate. Use when the user has a plate number and state (and optional country) rather than a VIN.
---

# Plate decoder

Use the CarsXE MCP tool `decode_license_plate`. Auth is client-managed (API key or OAuth); do not embed secrets in plugin config.

## Tool

- **Name:** `decode_license_plate`
- **Required:** `plate` — license plate number
- **Optional:** `country` — 2-letter country code (default `US`)
- **Optional:** `state` — state or province code (e.g. `CA`, `ON`, `NSW`). Pass it for US plates. Required for Australia and Canada
- **Optional:** `district` — required for Pakistan plates from Khyber-Pakhtunkhwa

## When to use

- Look up a vehicle from a plate instead of a VIN
- Need VIN, make, model, or year from a plate + state

## Notes

- `state` has 2 or 3 characters.
- After decoding, chain to `get_vehicle_specs`, `get_vehicle_history`, `get_vehicle_recalls`, or `get_market_value` with the returned VIN.
