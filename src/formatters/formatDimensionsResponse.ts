import type { CarsXEDimensionsResponse } from "../types/carsxe.js";

type Field = [key: string, label: string, unit?: string];

const DIMENSIONS: Field[] = [
  ["length_in", "Length", " in"],
  ["width_in", "Width", " in"],
  ["height_in", "Height", " in"],
  ["wheelbase_in", "Wheelbase", " in"],
  ["ground_clearance_in", "Ground Clearance", " in"],
  ["bed_length_in", "Bed Length", " in"],
  ["cargo_volume_cuft", "Cargo Volume", " cu ft"],
  ["curb_weight_lbs", "Curb Weight", " lbs"],
  ["gvwr_lbs", "GVWR", " lbs"],
];
const CLASSIFICATION: Field[] = [
  ["body_style", "Body Style"],
  ["size_class", "Size Class"],
  ["parking_category", "Parking Category"],
  ["weight_class", "Weight Class"],
  ["is_commercial", "Commercial"],
  ["passenger_capacity", "Passenger Capacity"],
];
const FUEL: Field[] = [
  ["fuel_type", "Fuel Type"],
  ["mpg_city", "MPG City"],
  ["mpg_highway", "MPG Highway"],
  ["mpg_combined", "MPG Combined"],
  ["tank_size_gal", "Tank Size", " gal"],
  ["range_miles", "Range", " miles"],
];
const EV: Field[] = [
  ["battery_capacity_kwh", "Battery Capacity", " kWh"],
  ["range_miles", "Electric Range", " miles"],
  ["max_dc_charge_kw", "Max DC Charge", " kW"],
  ["charge_time_l2_hours", "Level 2 Charge Time", " hours"],
  ["charge_time_dc_10_80_min", "DC Charge 10-80%", " min"],
  ["charge_port_type", "Charge Port"],
];
const TOWING: Field[] = [
  ["max_towing_lbs", "Max Towing", " lbs"],
  ["max_payload_lbs", "Max Payload", " lbs"],
  ["has_trailer_hitch", "Trailer Hitch"],
];

function section(
  title: string,
  values: Record<string, unknown> | null | undefined,
  fields: Field[],
): string[] {
  const lines = fields.flatMap(([key, label, unit = ""]) => {
    const value = values?.[key];
    if (value === null || value === undefined || value === "") return [];
    const shown = typeof value === "boolean" ? (value ? "Yes" : "No") : value;
    return [`- **${label}:** ${shown}${unit}`];
  });
  return lines.length ? ["", `**${title}:**`, ...lines] : [];
}

/** Both the dimensions and the classify endpoint return this body. */
export function formatDimensionsResponse(
  data: CarsXEDimensionsResponse,
  failure = "❌ Failed to retrieve vehicle dimensions.",
): string {
  if (!data.success || !data.dimensions) {
    const lines = [
      `${failure} ${data.message || "Please check the vehicle details and try again."}`,
    ];
    if (data.trim_options?.length) {
      lines.push(
        "",
        "**Retry with one of these trims:**",
        ...data.trim_options.map((trim) => `- ${trim}`),
      );
    }
    return lines.join("\n");
  }
  const v = data.vehicle;
  return [
    "### 📐 Vehicle Dimensions",
    `**Vehicle:** ${[v?.year, v?.make, v?.model, v?.trim].filter(Boolean).join(" ") || "N/A"}`,
    ...section("Dimensions", data.dimensions, DIMENSIONS),
    ...section("Classification", data.classification, CLASSIFICATION),
    ...section("Fuel & Energy", data.fuel_and_energy, FUEL),
    ...section("EV Specs", data.fuel_and_energy?.ev_specs, EV),
    ...section("Towing & Hauling", data.towing_and_hauling, TOWING),
  ].join("\n");
}
