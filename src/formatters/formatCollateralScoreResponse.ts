import type {
  CarsXECollateralBatchItem,
  CarsXECollateralBatchStatusResponse,
  CarsXECollateralBatchSubmitResponse,
  CarsXECollateralForecastPoint,
  CarsXECollateralScoreResponse,
  CarsXECollateralScoreResult,
} from "../types/carsxe.js";
import { formatTimestampDate } from "../utils/formatTimestamp.js";

const UNKNOWN = "Unknown (source unavailable)";

/** Collateral values are always US dollars. */
function usd(value: number | null | undefined): string {
  return value == null ? "N/A" : `$${value.toLocaleString("en-US")}`;
}

/** `null` means the source was unavailable, not that the vehicle is clean. */
function flag(value: boolean | null | undefined): string {
  return value == null ? UNKNOWN : value ? "⚠️ Yes" : "No";
}

function vehicleName(result: CarsXECollateralScoreResult): string {
  const v = result.vehicle;
  return [v?.year, v?.make, v?.model, v?.trim].filter(Boolean).join(" ") || "N/A";
}

function forecastLine(
  label: string,
  point: CarsXECollateralForecastPoint | null | undefined,
): string {
  return point
    ? `- **${label}:** ${usd(point.projected_value)} (-${point.depreciation_pct}%)`
    : `- **${label}:** N/A`;
}

export function formatCollateralScoreResponse(
  data: CarsXECollateralScoreResponse,
): string {
  if (!data.success || !data.lending_recommendation) {
    return `❌ Failed to retrieve collateral score. ${
      data.message || "Please check the VIN, mileage, and ZIP and try again."
    }${data.retryable ? " The same request may succeed later." : ""}`;
  }
  const rec = data.lending_recommendation;
  const values = data.current_values;
  const forecast = data.depreciation_forecast;
  const velocity = data.depreciation_velocity;
  const flags = data.risk_flags;
  const lines = [
    "### 🏦 Collateral Score",
    `**VIN:** ${data.vin || "N/A"}`,
    `**Vehicle:** ${vehicleName(data)}`,
    "",
    `**Risk Tier:** ${rec.risk_tier ?? "N/A"} (A lowest risk, D highest)`,
    rec.suggested_max_ltv != null
      ? `**Suggested Max LTV:** ${rec.suggested_max_ltv}%`
      : null,
    rec.manual_review_recommended !== undefined
      ? `**Manual Review Recommended:** ${rec.manual_review_recommended ? "Yes" : "No"}`
      : null,
    rec.confidence ? `**Confidence:** ${rec.confidence}` : null,
    rec.rationale ? `**Rationale:** ${rec.rationale}` : null,
    ...(rec.reasons ?? []).map((reason) => `- ${reason}`),
  ];

  if (values) {
    lines.push(
      "",
      "**Current Values (average condition):**",
      `- **Retail:** ${usd(values.retail)}`,
      `- **Wholesale:** ${usd(values.wholesale)}`,
      `- **Trade-In:** ${usd(values.trade_in)}`,
      `- **MSRP:** ${usd(values.msrp)}`,
      values.confidence ? `- **Confidence:** ${values.confidence}` : null,
      values.publish_date ? `- **Publish Date:** ${values.publish_date}` : null,
    );
  }

  if (forecast) {
    lines.push(
      "",
      "**Retail Value Forecast:**",
      forecastLine("12 months", forecast["12_month"]),
      forecastLine("24 months", forecast["24_month"]),
      forecastLine("36 months", forecast["36_month"]),
      forecastLine("48 months", forecast["48_month"]),
      forecast.at_loan_maturity !== undefined
        ? forecastLine(
            forecast.at_loan_maturity
              ? `Loan maturity (${forecast.at_loan_maturity.months} months)`
              : "Loan maturity",
            forecast.at_loan_maturity,
          )
        : null,
      forecast.curve_source ? `- **Curve Source:** ${forecast.curve_source}` : null,
    );
  }

  if (velocity) {
    lines.push(
      "",
      "**Depreciation vs Segment:**",
      velocity.segment_name ? `- **Segment:** ${velocity.segment_name}` : null,
      `- **Percentile (lower is better):** ${velocity.percentile_vs_segment ?? "N/A"}`,
      velocity.annual_depreciation_pct != null
        ? `- **Annual Depreciation:** ${velocity.annual_depreciation_pct}%`
        : null,
      velocity.interpretation ? `- ${velocity.interpretation}` : null,
    );
  }

  if (flags) {
    const brands = flags.other_title_brands;
    lines.push(
      "",
      "**Risk Flags:**",
      `- **Salvage Title:** ${flag(flags.salvage_title)}`,
      `- **Flood Damage:** ${flag(flags.flood_damage)}`,
      `- **Lemon Law Buyback:** ${flag(flags.lemon_law_buyback)}`,
      `- **Odometer Anomaly:** ${flag(flags.odometer_anomaly)}`,
      `- **Total Loss Reported:** ${flag(flags.total_loss_reported)}`,
      `- **Other Title Brands:** ${brands == null ? UNKNOWN : brands.join(", ") || "None"}`,
      `- **Open High-Severity Recalls:** ${flags.open_recalls_high_severity ?? UNKNOWN}`,
      `- **Accident Count:** ${flags.accident_count ?? UNKNOWN}`,
      flags.total_flags !== undefined ? `- **Total Flags:** ${flags.total_flags}` : null,
    );
  }

  if (data.data_gaps?.length) {
    lines.push("", `**Data Gaps:** ${data.data_gaps.join(", ")}`);
  }
  const reportGenerated = formatTimestampDate(data.timestamp);
  if (reportGenerated) lines.push("", `**Report Generated:** ${reportGenerated}`);

  return lines.filter((line) => line !== null).join("\n");
}

export function formatCollateralBatchSubmitResponse(
  data: CarsXECollateralBatchSubmitResponse,
): string {
  if (!data.success || !data.batch_id) {
    return `❌ Failed to submit collateral score batch. ${data.message || "Unknown error."}`;
  }
  return [
    "### 🏦 Collateral Score Batch Submitted",
    `**Batch ID:** ${data.batch_id}`,
    data.status ? `**Status:** ${data.status}` : null,
    data.total !== undefined ? `**Total Vehicles:** ${data.total}` : null,
    "",
    "Poll `get_collateral_score_batch` until status is `completed` to read the results.",
  ]
    .filter((line) => line !== null)
    .join("\n");
}

function formatBatchItem(item: CarsXECollateralBatchItem): string {
  const result = item.result;
  if (!item.success || !result) {
    return `${item.index + 1}. **${item.vin || "N/A"}** — ❌ ${item.message || "Not scored."}${
      item.retryable ? " (resubmitting may succeed)" : ""
    }`;
  }
  const rec = result.lending_recommendation;
  return [
    `${item.index + 1}. **${result.vin || "N/A"}** — ${vehicleName(result)}`,
    `Tier ${rec?.risk_tier ?? "N/A"}`,
    `Max LTV ${rec?.suggested_max_ltv != null ? `${rec.suggested_max_ltv}%` : "N/A"}`,
    `Retail ${usd(result.current_values?.retail)}`,
    `Flags ${result.risk_flags?.total_flags ?? "N/A"}`,
    rec?.manual_review_recommended ? "⚠️ Manual review" : null,
    result.data_gaps?.length ? `Gaps: ${result.data_gaps.join(", ")}` : null,
  ]
    .filter(Boolean)
    .join(" | ");
}

export function formatCollateralBatchStatusResponse(
  data: CarsXECollateralBatchStatusResponse,
): string {
  if (!data.success || !data.batch_id) {
    return `❌ Failed to retrieve collateral score batch. ${data.message || "Unknown error."}`;
  }
  const created = formatTimestampDate(data.created_at);
  const completed = formatTimestampDate(data.completed_at);
  const lines = [
    "### 🏦 Collateral Score Batch",
    `**Batch ID:** ${data.batch_id}`,
    data.status ? `**Status:** ${data.status}` : null,
    data.total !== undefined ? `**Total Vehicles:** ${data.total}` : null,
    data.processed !== undefined ? `**Processed:** ${data.processed}` : null,
    data.succeeded !== undefined ? `**Succeeded:** ${data.succeeded}` : null,
    data.failed !== undefined ? `**Failed:** ${data.failed}` : null,
    created ? `**Created:** ${created}` : null,
    completed ? `**Completed:** ${completed}` : null,
    "",
    // One line per vehicle and no preview limit: no other tool returns the rest.
    ...(data.status === "completed"
      ? (data.results ?? []).map(formatBatchItem)
      : ["Batch is still processing. Poll this tool again shortly."]),
  ];
  return lines.filter((line) => line !== null).join("\n");
}
