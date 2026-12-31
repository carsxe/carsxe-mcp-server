import type {
  CarsXETcoBreakdown,
  CarsXETcoResponse,
  CarsXETcoVehicle,
} from "../types/carsxe.js";

const COMPONENTS: [keyof CarsXETcoBreakdown, string][] = [
  ["depreciation", "Depreciation"],
  ["fuel", "Fuel / Energy"],
  ["insurance", "Insurance"],
  ["maintenance", "Maintenance"],
  ["registration_fees", "Registration Fees"],
];

/** TCO amounts are always US dollars. */
function usd(value: number, digits = 0): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function vehicleName(vehicle?: CarsXETcoVehicle): string {
  return (
    [vehicle?.year, vehicle?.make, vehicle?.model, vehicle?.trim]
      .filter(Boolean)
      .join(" ") || "N/A"
  );
}

function breakdownLines(breakdown?: CarsXETcoBreakdown): string[] {
  return COMPONENTS.flatMap(([key, label]) => {
    const cost = breakdown?.[key];
    if (!cost) return [];
    const source = cost.assumptions?.source;
    return [
      `- **${label}:** ${usd(cost.total)} (${usd(cost.annual_avg)}/year, ${cost.pct_of_total}%)${
        source ? ` — ${source}` : ""
      }`,
    ];
  });
}

export function formatTcoResponse(data: CarsXETcoResponse): string {
  if (!data.success || !data.tco_summary) {
    return `❌ Failed to retrieve total cost of ownership. ${
      data.message || "Please check the VIN and ZIP and try again."
    }`;
  }
  const s = data.tco_summary;
  const ev = data.ev_comparison;
  const lines = [
    "### 💰 Total Cost of Ownership",
    `**Vehicle:** ${vehicleName(data.vehicle)}`,
    data.vehicle?.fuel_type ? `**Fuel Type:** ${data.vehicle.fuel_type}` : null,
    data.vehicle?.segment ? `**Segment:** ${data.vehicle.segment}` : null,
    "",
    `**Total Cost (${s.years} year${s.years === 1 ? "" : "s"}):** ${usd(s.total_cost)}`,
    `**Monthly Average:** ${usd(s.monthly_average)}`,
    s.cost_per_mile != null ? `**Cost per Mile:** ${usd(s.cost_per_mile, 4)}` : null,
    s.cost_per_km != null ? `**Cost per Km:** ${usd(s.cost_per_km, 4)}` : null,
    s.cost_percentile_vs_segment != null
      ? `**Cost Percentile vs Segment:** ${s.cost_percentile_vs_segment} (${s.peer_count} peers)`
      : null,
    s.interpretation ? `**Interpretation:** ${s.interpretation}` : null,
    s.comparison_basis ? `**Comparison Basis:** ${s.comparison_basis}` : null,
    "",
    "**Cost Breakdown:**",
    ...breakdownLines(data.cost_breakdown),
  ];
  if (ev) {
    const delta = ev.delta_vs_input;
    lines.push(
      "",
      "**EV Comparison:**",
      `- **Vehicle:** ${vehicleName(ev.vehicle)}`,
      `- **Total Cost:** ${usd(ev.total_cost)}`,
      delta === 0
        ? "- **Difference:** same cost as this vehicle"
        : `- **Difference:** ${usd(Math.abs(delta))} ${delta < 0 ? "less" : "more"} than this vehicle`,
      ...breakdownLines(ev.cost_breakdown),
    );
  }
  return lines.filter((line) => line !== null).join("\n");
}
