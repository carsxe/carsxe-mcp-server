import type {
  CarsXEWatchlistDashboardResponse,
  CarsXEWatchlistError,
  CarsXEWatchlistEventsResponse,
  CarsXEWatchlistListResponse,
  CarsXEWatchlistRegistration,
  CarsXEWatchlistTestResponse,
  CarsXEWatchlistUnregisterResponse,
  CarsXEWatchlistVehicle,
} from "../types/carsxe.js";
import { formatTimestampDate, parseTimestampToDate } from "../utils/formatTimestamp.js";

function failure(action: string, data: CarsXEWatchlistError): string {
  return `❌ Failed to ${action}. ${data.message || "Unknown error."}`;
}

function vehicleName(v?: CarsXEWatchlistVehicle): string {
  return [v?.year, v?.make, v?.model, v?.trim].filter(Boolean).join(" ");
}

function registrationLines(registration: CarsXEWatchlistRegistration): string[] {
  const vehicle = vehicleName(registration.vehicle);
  const alert = registration.value_alert;
  const metadata = registration.metadata;
  const created = formatTimestampDate(registration.created_at);
  return [
    `**${registration.vin}**${vehicle ? ` — ${vehicle}` : ""}`,
    registration.events?.length ? `- **Events:** ${registration.events.join(", ")}` : null,
    alert
      ? `- **Value Alert:** ${alert.threshold_percent}% change over ${alert.comparison_days} day(s), checked every ${alert.interval_days} day(s)`
      : null,
    registration.webhook_url ? `- **Webhook URL:** ${registration.webhook_url}` : null,
    registration.webhook_secret
      ? `- **Webhook Secret:** ${registration.webhook_secret}`
      : null,
    registration.webhook_health
      ? `- **Webhook Health:** ${registration.webhook_health}`
      : null,
    metadata && Object.keys(metadata).length
      ? `- **Metadata:** ${JSON.stringify(metadata)}`
      : null,
    created ? `- **Created:** ${created}` : null,
    "",
  ].filter((line): line is string => line !== null);
}

function nextPage(cursor: string | null | undefined): string[] {
  return cursor ? [`_More results: call this tool again with cursor \`${cursor}\`._`] : [];
}

export function formatWatchlistListResponse(data: CarsXEWatchlistListResponse): string {
  if (!data.registrations) return failure("list watchlist VINs", data);
  return [
    "### 👀 VIN Watchlist",
    `**VINs on this page:** ${data.registrations.length}`,
    "",
    ...data.registrations.flatMap(registrationLines),
    ...nextPage(data.next_cursor),
  ].join("\n");
}

export function formatWatchlistRegisterResponse(data: CarsXEWatchlistListResponse): string {
  if (!data.registrations) return failure("register watchlist VINs", data);
  return [
    "### 👀 Watchlist VINs Registered",
    `**Registered:** ${data.registrations.length}`,
    "",
    ...data.registrations.flatMap(registrationLines),
    "Store each webhook secret safely. Use it to verify the signature of incoming webhooks.",
  ].join("\n");
}

export function formatWatchlistUnregisterResponse(
  data: CarsXEWatchlistUnregisterResponse,
): string {
  if (data.removed === undefined) return failure("unregister watchlist VINs", data);
  return ["### 👀 Watchlist VINs Unregistered", `**Removed:** ${data.removed}`].join("\n");
}

export function formatWatchlistDashboardResponse(
  data: CarsXEWatchlistDashboardResponse,
): string {
  if (data.total_vins_monitored === undefined) {
    return failure("retrieve watchlist dashboard", data);
  }
  const recalls = data.open_recalls;
  return [
    "### 👀 Watchlist Dashboard",
    `**VINs Monitored:** ${data.total_vins_monitored}`,
    `**Value Alerts (30 days):** ${data.value_alerts_30d ?? "N/A"}`,
    `**Webhook Health:** ${data.webhook_health ?? "N/A"}`,
    ...(recalls
      ? [
          "",
          "**Open Recalls (model-level exposure):**",
          `- **Affected VINs:** ${recalls.total_affected_vins}`,
          `- **High Severity:** ${recalls.high_severity}`,
          `- **Medium Severity:** ${recalls.medium_severity}`,
          `- **Low Severity:** ${recalls.low_severity}`,
          `- **Remedy Available:** ${recalls.remedy_available}`,
          `- **Remedy Pending:** ${recalls.remedy_pending}`,
        ]
      : []),
  ].join("\n");
}

export function formatWatchlistTestResponse(data: CarsXEWatchlistTestResponse): string {
  if (!data.event_id) return failure("send watchlist test event", data);
  return [
    "### 👀 Watchlist Test Event Queued",
    `**Event ID:** ${data.event_id}`,
    `**Delivery Status:** ${data.delivery_status ?? "N/A"}`,
    "",
    "Use `list_watchlist_events` to check the delivery.",
  ].join("\n");
}

export function formatWatchlistEventsResponse(data: CarsXEWatchlistEventsResponse): string {
  if (!data.events) return failure("list watchlist events", data);
  const time = (value: unknown) => parseTimestampToDate(value)?.toISOString();
  return [
    "### 👀 Watchlist Events",
    `**Events on this page:** ${data.events.length}`,
    "",
    ...data.events.flatMap((event) => {
      const { payload } = event;
      const vehicle = vehicleName(payload.vehicle);
      const sent = time(payload.timestamp);
      const last = time(event.last_attempt_at);
      const next = time(event.next_attempt_at);
      return [
        `**${payload.event_type}** — ${payload.vin}${vehicle ? ` (${vehicle})` : ""}`,
        payload.event_id ? `- **Event ID:** ${payload.event_id}` : null,
        sent ? `- **Time:** ${sent}` : null,
        ...Object.entries(payload.data ?? {}).map(([key, value]) => `- **${key}:** ${value}`),
        `- **Delivery:** ${event.delivery_status} (${event.attempts} attempt(s)${
          event.http_status != null ? `, HTTP ${event.http_status}` : ""
        })`,
        last ? `- **Last Attempt:** ${last}` : null,
        next ? `- **Next Attempt:** ${next}` : null,
        "",
      ].filter((line): line is string => line !== null);
    }),
    ...nextPage(data.next_cursor),
  ].join("\n");
}
