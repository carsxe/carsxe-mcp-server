import type {
  CarsXERecallCampaign,
  CarsXERecallCampaignResponse,
  CarsXERecallCampaignsBulkResponse,
} from "../types/carsxe.js";
import { formatTimestampDate } from "../utils/formatTimestamp.js";

/** The API separates list values with `;`. */
function list(value: string | undefined): string | null {
  return value ? value.split(";").map((part) => part.trim()).filter(Boolean).join(", ") : null;
}

function campaignLines(campaign: CarsXERecallCampaign): string[] {
  const nhtsa = list(campaign.nhtsa_campaign_number);
  const models = list(campaign.models);
  const years = list(campaign.model_years);
  return [
    campaign.recall_class ? `- **Class:** ${campaign.recall_class}` : null,
    nhtsa ? `- **NHTSA Campaign:** ${nhtsa}` : null,
    campaign.component ? `- **Component:** ${campaign.component}` : null,
    models ? `- **Models:** ${models}` : null,
    years ? `- **Model Years:** ${years}` : null,
    campaign.description ? `- **Description:** ${campaign.description}` : null,
    campaign.confidence ? `- **Confidence:** ${campaign.confidence}` : null,
  ].filter((line): line is string => line !== null);
}

export function formatRecallCampaignResponse(
  data: CarsXERecallCampaignResponse,
): string {
  if (!data.success || !data.data) {
    return `❌ Failed to retrieve recall campaign. ${
      data.message || "Please check the make and code and try again."
    }`;
  }
  const lines = [
    "### 🚨 Recall Campaign",
    `**Make:** ${data.input?.make || "N/A"}`,
    `**Campaign Code:** ${data.data.campaign_code || data.input?.code || "N/A"}`,
    ...campaignLines(data.data),
  ];
  const reportGenerated = formatTimestampDate(data.timestamp);
  if (reportGenerated) lines.push(`**Report Generated:** ${reportGenerated}`);
  return lines.join("\n");
}

export function formatRecallCampaignsBulkResponse(
  data: CarsXERecallCampaignsBulkResponse,
): string {
  if (!data.success || !data.matched || !data.unmatched) {
    return `❌ Failed to retrieve recall campaigns. ${
      data.message || "Please check the make and codes and try again."
    }`;
  }
  const { matched, unmatched } = data;
  const lines = [
    "### 🚨 Recall Campaigns (Bulk)",
    `**Matched:** ${matched.length}`,
    `**Unmatched:** ${unmatched.length}`,
  ];
  // Repeated codes resolve to the same campaign, so print each campaign once.
  const seen = new Map<string, { codes: string[]; campaign: CarsXERecallCampaign }>();
  for (const { input, data: campaign } of matched) {
    const key = campaign.campaign_code || input.code;
    const entry = seen.get(key) ?? { codes: [], campaign };
    if (!entry.codes.includes(input.code)) entry.codes.push(input.code);
    seen.set(key, entry);
  }
  for (const [key, { codes, campaign }] of seen) {
    const sent = codes.filter((code) => code !== key);
    lines.push(
      "",
      `**${key}**${sent.length ? ` (sent as ${sent.join(", ")})` : ""}`,
      ...campaignLines(campaign),
    );
  }
  if (unmatched.length) {
    const codes = [...new Set(unmatched.map((entry) => entry.input.code))];
    lines.push("", `**No campaign found for:** ${codes.join(", ")}`);
  }
  const reportGenerated = formatTimestampDate(data.timestamp);
  if (reportGenerated) lines.push("", `**Report Generated:** ${reportGenerated}`);
  return lines.join("\n");
}
