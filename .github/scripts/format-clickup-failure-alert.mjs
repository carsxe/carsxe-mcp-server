// Builds the ClickUp message for a failed GitHub Actions run.
// Used by .github/actions/notify-clickup-failure. Plain Node with no dependencies, so the
// alert job does not need `npm ci`.
//
// Everything read from the run (logs, step names, refs) goes through redact() BEFORE it is
// shortened, so a cut can never leave half a secret that no longer matches a pattern.
import { randomUUID } from "node:crypto";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const MAX_EXCERPT_LENGTH = 500;
const MAX_FIELD_LENGTH = 200;
const MAX_LOG_LINES = 2000;
// Limits on the text that goes through redact(), so a huge log cannot slow the alert down.
export const MAX_LINE_LENGTH = 4000;
export const MAX_REDACT_LENGTH = 100_000;
const REQUEST_TIMEOUT_MS = 20_000;
const REDACTED = "[REDACTED]";
const NOT_AVAILABLE = "n/a";

// Compared against each word of a name: CLICKUP_TOKEN, x-api-key and clientSecret all match.
const SENSITIVE_WORDS = new Set([
  "apikey",
  "auth",
  "authorization",
  "cookie",
  "cookies",
  "credential",
  "credentials",
  "key",
  "pass",
  "passphrase",
  "passwd",
  "password",
  "pwd",
  "secret",
  "sig",
  "signature",
  "token",
]);
const SENSITIVE_SUFFIX =
  /(?:apikey|password|secret|signature|token|(?:access|private|secret)key)$/;
// These hold values with spaces, commas or semicolons, so the whole rest of the line goes.
const WHOLE_LINE_NAME = /authorization|cookie|api[-_]?key$/i;

const TOKEN_PATTERNS = [
  /gh[a-z]_[A-Za-z0-9_.-]{10,}/g, // GitHub: ghp_, gho_, ghs_, ghu_, ghr_
  /github_pat_\w{10,}/g,
  /npm_[A-Za-z0-9]{16,}/g,
  /pypi-[\w-]{16,}/g,
  /(?<![A-Za-z0-9])pk_\w{8,}/g, // ClickUp
  /cxe_\w{8,}/g, // CarsXE
  /(?:AKIA|ASIA)[A-Z0-9]{16}/g, // AWS
  /AIza[\w-]{30,}/g, // Google API key
  /ya29\.[\w.-]{10,}/g, // Google OAuth
  // JWT. The lookahead checks each word once, so a long run of "eyJ" is not rescanned
  // from every offset. Text joined to the front of the token is redacted with it.
  /(?<![\w-])(?=[\w-]*\.eyJ)[\w-]*?eyJ[\w-]*\.eyJ[\w.-]*/g,
];

const PEM_MARKER =
  /-----(BEGIN|END) [A-Z0-9 ]{0,40}PRIVATE KEY[A-Z ]{0,20}-----/g;

const VALUE = String.raw`(?:[bru]?(?:\\+"[^\n]*?\\"|\\+'[^\n]*?\\'|\\+["'][^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|["'][^\n]*)|(?:(?:basic|bearer|digest|token)[ \t]+)?[^\s&]+)`;
const VALUE_PATTERN = new RegExp(VALUE, "iy");
const REST_OF_LINE = /(?!["'])[^\s][^\n]*/y;
const NAME_AND_SEPARATOR =
  /(?<![\w-])([\w-]+)(?:\\*["'])?[ \t]*(?:=>|[:=]{1,2})[ \t]*/g;
const CLI_FLAG = /(?<![\w-])(--?[a-z][\w-]*)[ \t]+(?!-)/gi;

function isSensitiveName(name) {
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .split(/[-_]+/);
  return words.some(
    (word) => SENSITIVE_WORDS.has(word) || SENSITIVE_SUFFIX.test(word),
  );
}

// Only the value of a sensitive name is consumed. After any other name the search goes on
// right behind it, so "ERROR: password=x" still finds the password.
function redactValues(text, namePattern) {
  let result = "";
  let position = 0;
  namePattern.lastIndex = 0;
  for (
    let match = namePattern.exec(text);
    match;
    match = namePattern.exec(text)
  ) {
    if (!isSensitiveName(match[1])) continue;
    const valueStart = namePattern.lastIndex;
    const valuePatterns = WHOLE_LINE_NAME.test(match[1])
      ? [REST_OF_LINE, VALUE_PATTERN]
      : [VALUE_PATTERN];
    for (const valuePattern of valuePatterns) {
      valuePattern.lastIndex = valueStart;
      if (valuePattern.test(text)) {
        result += text.slice(position, valueStart) + REDACTED;
        position = valuePattern.lastIndex;
        namePattern.lastIndex = position;
        break;
      }
    }
  }
  return result + text.slice(position);
}

const ANSI_CODE = /(?![\t\n])\p{Cc}\[[0-9;?]*[ -/]*[@-~]/gu;
const INVISIBLE_CHARACTER = /(?![\t\n])\p{Cc}|\p{Cf}/gu;

// ANSI colors and invisible characters can split a secret, so they go first.
function stripInvisibleCharacters(text) {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(ANSI_CODE, "")
    .replace(INVISIBLE_CHARACTER, "");
}

// Removes private keys in one pass. A block with no END is removed up to the end of the text,
// and an END with no BEGIN removes everything before it.
function redactPem(text) {
  let result = "";
  let position = 0;
  let inKey = false;
  for (const marker of text.matchAll(PEM_MARKER)) {
    if (marker[1] === "BEGIN") {
      if (!inKey) result += text.slice(position, marker.index) + REDACTED;
      inKey = true;
    } else {
      if (!inKey) result = REDACTED;
      inKey = false;
      position = marker.index + marker[0].length;
    }
  }
  return inKey ? result : result + text.slice(position);
}

export function redact(input) {
  let text = redactPem(stripInvisibleCharacters(String(input ?? "")));

  // URLs: the whole query string (and fragment), then user:password@.
  text = text
    .replace(/https?:\/\/[^\s"<>`]*/gi, (url) => {
      const queryStart = url.indexOf("?");
      return queryStart === -1
        ? url
        : `${url.slice(0, queryStart)}?${REDACTED}`;
    })
    .replace(/(:\/\/)[^\s/]*@/g, `$1${REDACTED}@`);

  for (const pattern of TOKEN_PATTERNS) {
    text = text.replace(pattern, REDACTED);
  }

  text = redactValues(text, NAME_AND_SEPARATOR);
  text = redactValues(text, CLI_FLAG);

  return text
    .replace(/\b(bearer)[ \t]+[\w.~+/=-]{8,}/gi, `$1 ${REDACTED}`)
    .replace(/\b(basic)[ \t]+[\w+/=-]{16,}/gi, `$1 ${REDACTED}`);
}

// Keeps the end of the text, because the error is normally the last thing printed.
export function truncateStart(text, maxLength = MAX_EXCERPT_LENGTH) {
  return text.length <= maxLength
    ? text
    : `…${text.slice(text.length - maxLength + 1)}`;
}

export function findFailedJob(jobs) {
  return jobs.find(
    (job) => job.conclusion === "failure" || job.conclusion === "timed_out",
  );
}

export function findFailedStep(job) {
  return job?.steps?.find(
    (step) => step.conclusion === "failure" || step.conclusion === "timed_out",
  );
}

function parseLog(log) {
  const entries = [];
  for (const line of log.replace(/^\ufeff/, "").split(/\r?\n/)) {
    const match = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)\.\d+Z ?(.*)$/.exec(line);
    if (match) {
      entries.push({ text: match[2], time: Date.parse(`${match[1]}Z`) });
    } else if (entries.length > 0) {
      // A line without a timestamp belongs to the multi-line message before it.
      entries.at(-1).text += `\n${line}`;
    } else {
      entries.push({ text: line, time: Number.NaN });
    }
  }
  return entries;
}

// Keeps the start of a long line, because a name comes before its secret value. The word at
// the cut is dropped too: half a token or URL may no longer match a pattern.
function limitLine(line) {
  if (line.length <= MAX_LINE_LENGTH) return line;
  const kept = line.slice(0, MAX_LINE_LENGTH).replace(/(?<!\S)\S+$/, "");
  return `${kept}[long line cut]`;
}

// Keeps whole lines from the end of the log, up to MAX_LOG_LINES and MAX_REDACT_LENGTH.
// Run redactPem() first: a key covers many lines, and a limit can drop its BEGIN line.
function limitLines(text) {
  const lines = text.split("\n").slice(-MAX_LOG_LINES).map(limitLine);
  let length = 0;
  let start = lines.length;
  while (start > 0 && length + lines[start - 1].length < MAX_REDACT_LENGTH) {
    start -= 1;
    length += lines[start].length + 1;
  }
  return lines.slice(start).join("\n");
}

// Picks the failed step's output up to its last error, redacts it, then shortens it.
export function extractErrorExcerpt(log, step) {
  let entries = parseLog(log);

  // Step times have one-second precision, and so do the entry times.
  const start = Date.parse(step?.started_at ?? "");
  const end = Date.parse(step?.completed_at ?? "");
  const inStep = entries.filter(({ time }) => time >= start && time <= end);
  if (inStep.length > 0) {
    entries = inStep;
  }

  const lastError = entries.findLastIndex(({ text }) =>
    text.startsWith("##[error]"),
  );
  if (lastError !== -1) {
    entries = entries.slice(0, lastError + 1);
  }

  const output = stripInvisibleCharacters(
    entries.map((entry) => entry.text).join("\n"),
  );
  const text = redact(limitLines(redactPem(output)))
    // The script and env that GitHub echoes before each step are noise here.
    .replace(/^##\[group\]Run [\s\S]*?^##\[endgroup\]$/gm, "")
    .replace(/^##\[(?:group|endgroup|debug|command)\]/gm, "")
    .replace(/^##\[error\](?:Error: )?/gm, "Error: ")
    .replace(/\n\s*\n/g, "\n")
    .trim();

  return truncateStart(text);
}

// One line, redacted, and with no characters that could add markdown links or mentions.
function formatField(value) {
  const text = redact(value)
    .replace(/[`\s]+/g, " ")
    .trim();
  return text ? `\`${text.slice(0, MAX_FIELD_LENGTH)}\`` : NOT_AVAILABLE;
}

export function formatMessage({
  workflow,
  job,
  integration,
  version,
  step,
  excerpt,
  runUrl,
}) {
  const safeExcerpt = truncateStart(
    redact(excerpt).replaceAll("`", "'").trim(),
  );
  return [
    "🚨 **GitHub Actions failure**",
    `**Workflow / job:** ${formatField([workflow, job].filter(Boolean).join(" / "))}`,
    `**Integration:** ${formatField(integration)}`,
    `**Version / tag / ref:** ${formatField(version)}`,
    `**Failed step:** ${formatField(step)}`,
    "**Error excerpt:**",
    "```",
    safeExcerpt || NOT_AVAILABLE,
    "```",
    `**Run:** ${runUrl}`,
  ].join("\n");
}

async function githubRequest(path, env, fetchFn) {
  const response = await fetchFn(
    `${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}${path}`,
    {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    },
  );
  if (!response.ok) {
    throw new Error(`GitHub API returned ${response.status}`);
  }
  return response;
}

function warn(message) {
  console.log(`::warning::${redact(message).replace(/\s+/g, " ")}`);
}

// Never throws because of the GitHub API: a short alert is better than no alert.
export async function buildMessage(env, fetchFn = fetch) {
  let failedJob;
  let failedStep;
  let excerpt = "";
  try {
    const path = `/actions/runs/${env.GITHUB_RUN_ID}/attempts/${env.GITHUB_RUN_ATTEMPT}/jobs?per_page=100`;
    const { jobs } = await (await githubRequest(path, env, fetchFn)).json();
    failedJob = findFailedJob(jobs);
    failedStep = findFailedStep(failedJob);
    if (failedJob) {
      const logs = await githubRequest(
        `/actions/jobs/${failedJob.id}/logs`,
        env,
        fetchFn,
      );
      excerpt = extractErrorExcerpt(await logs.text(), failedStep);
    }
  } catch (error) {
    warn(`Could not read all failure details: ${error.message}`);
  }

  return formatMessage({
    excerpt,
    integration: env.ALERT_INTEGRATION,
    job: env.ALERT_JOB || failedJob?.name,
    runUrl: `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`,
    step: failedStep?.name,
    version: env.ALERT_VERSION,
    workflow: env.ALERT_WORKFLOW,
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const message = await buildMessage(process.env);
  // A random delimiter stops log text from adding its own step outputs.
  const delimiter = `EOF_${randomUUID()}`;
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `message<<${delimiter}\n${message}\n${delimiter}\n`,
  );
}
