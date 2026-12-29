// Builds the ClickUp message for a failed GitHub Actions run.
// Used by .github/actions/notify-clickup-failure. Plain Node with no dependencies, so the
// alert job does not need `npm ci`.
//
// The failed job's error annotations are used first, because GitHub serves them sooner than
// the log. The log is read only when no annotation is useful.
//
// Everything read from the run (annotations, logs, step names, refs) goes through redact() BEFORE it is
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
// Shared by every API call, so the alert is sent well before the job's 5 minute limit.
export const API_BUDGET_MS = 150_000;
// Waits between attempts.
const ANNOTATIONS_DELAYS_MS = [2_000];
const LOG_DELAYS_MS = [5_000, 10_000, 20_000, 40_000];
const GENERIC_ERROR = /^Process completed with exit code \d+\.?$/;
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

// Returns the job's own error annotations, or "" when none of them is useful.
export function extractAnnotationExcerpt(annotations) {
  const messages = annotations
    .filter((annotation) => annotation?.annotation_level === "failure")
    .map(({ message }) => stripInvisibleCharacters(message ?? "").trim())
    .filter((message) => message && !GENERIC_ERROR.test(message));
  // Joined first, because a private key can be spread over several annotations.
  const text = redact(messages.join("\n")).trim();
  // Keeps the start, because an annotation begins with the error itself.
  return text.length <= MAX_EXCERPT_LENGTH
    ? text
    : `${text.slice(0, MAX_EXCERPT_LENGTH - 1)}…`;
}

export function findFailedJobs(jobs) {
  return jobs.filter(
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

// The first line after the "Run ..." title of a step. Only the runner writes the cyan script.
// The others (an action) look the same as a step's own "::group::Run ...".
const SCRIPT_START = "\u001b[36;1m";
const HEADER_STARTS = [SCRIPT_START, "with:", "env:", "shell:", "##[endgroup]"];

// Returns what the failed step printed, or undefined when that is not certain.
// Steps inside a composite action have a header too, so only the inner step that failed is
// returned. The log does not name its steps, so with several failures nothing tells which one
// is the failed step.
function findFailedSection(entries) {
  const sections = [];
  let inHeader = false;
  for (const [index, entry] of entries.entries()) {
    const following = entries[index + 1]?.text ?? "";
    if (inHeader) {
      inHeader = !entry.text.startsWith("##[endgroup]");
    } else if (
      entry.text.startsWith("##[group]Run ") &&
      HEADER_STARTS.some((start) => following.startsWith(start))
    ) {
      inHeader = true;
      sections.push({
        isScript: following.startsWith(SCRIPT_START),
        output: [],
      });
    } else {
      sections.at(-1)?.output.push(entry);
    }
  }
  const isError = ({ text }) => text.startsWith("##[error]");
  const failed = sections.filter(({ output }) => output.some(isError));
  if (inHeader || failed.length !== 1 || !failed[0].isScript) return undefined;

  const { output } = failed[0];
  const end = output.findIndex(
    (entry) =>
      isError(entry) &&
      GENERIC_ERROR.test(entry.text.slice("##[error]".length)),
  );
  // An error after the exit code comes from a cleanup step, which has no header.
  if (end === -1 || end !== output.findLastIndex(isError)) return undefined;
  return output.slice(0, end + 1);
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
  const section = step && findFailedSection(entries);
  entries = section ?? entries;

  const lastError = entries.findLastIndex(({ text }) =>
    text.startsWith("##[error]"),
  );
  if (lastError !== -1) {
    entries = entries.slice(0, lastError + 1);
  }

  const output = stripInvisibleCharacters(
    entries.map((entry) => entry.text).join("\n"),
  );
  let text = redact(limitLines(redactPem(output)));
  if (!section) {
    // The script and env that GitHub echoes before each step are noise here.
    text = text.replace(/^##\[group\]Run [\s\S]*?^##\[endgroup\]$/gm, "");
  }
  text = text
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

function formatFailure({ workflow, job, integration, version, step, excerpt }) {
  const safeExcerpt = truncateStart(
    redact(excerpt).replaceAll("`", "'").trim(),
  );
  return [
    `**Workflow / job:** ${formatField([workflow, job].filter(Boolean).join(" / "))}`,
    `**Integration:** ${formatField(integration)}`,
    `**Version / tag / ref:** ${formatField(version)}`,
    `**Failed step:** ${formatField(step)}`,
    "**Error excerpt:**",
    "```",
    safeExcerpt || NOT_AVAILABLE,
    "```",
  ].join("\n");
}

// `failures` has one { job, step, excerpt } for each failed job.
export function formatMessage({ failures = [{}], runUrl, ...shared }) {
  return [
    "🚨 **GitHub Actions failure**",
    failures
      .map((failure) => formatFailure({ ...shared, ...failure }))
      .join("\n\n"),
    `**Run:** ${runUrl}`,
  ].join("\n");
}

class HttpError extends Error {
  constructor(status) {
    super(`HTTP ${status}`);
  }
}

// Never the message of another error: it can repeat the response, and this log is not redacted.
function errorReason(error) {
  return error instanceof HttpError ? error.message : error.name;
}

async function githubRequest(path, env, fetchFn, timeout) {
  const response = await fetchFn(
    `${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}${path}`,
    {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      signal: AbortSignal.timeout(timeout),
    },
  );
  if (!response.ok) {
    throw new HttpError(response.status);
  }
  return response;
}

function warn(message) {
  console.log(`::warning::${message}`);
}

const realClock = {
  now: () => performance.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

// Returns the result of each call(timeout), or undefined where it never worked.
// Every pending call is tried once before each wait, so the calls share the waits and one
// that keeps failing cannot starve the others.
async function retryAll(what, calls, deadline, delays, clock) {
  const results = calls.map(() => undefined);
  let pending = [...calls.keys()];
  const attempts = delays.length + 1;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const failed = [];
    for (const index of pending) {
      const remaining = Math.floor(deadline - clock.now());
      if (remaining <= 0) {
        warn(`Could not read ${what}: API time budget used up`);
        return results;
      }
      try {
        results[index] = await calls[index](
          Math.min(REQUEST_TIMEOUT_MS, remaining),
        );
      } catch (error) {
        warn(
          `Could not read ${what} (attempt ${attempt}/${attempts}): ${errorReason(error)}`,
        );
        failed.push(index);
      }
    }
    pending = failed;
    if (pending.length === 0) break;
    // Leave time for one more call before the deadline.
    const wait = Math.min(
      delays[attempt - 1] ?? 0,
      deadline - clock.now() - REQUEST_TIMEOUT_MS,
    );
    if (wait > 0) await clock.sleep(wait);
  }
  return results;
}

// Never throws because of the GitHub API: a short alert is better than no alert.
export async function buildMessage(env, fetchFn = fetch, clock = realClock) {
  const deadline = clock.now() + API_BUDGET_MS;
  // Reads one path for each item. The body is read inside each attempt, so the timeout and
  // the retries cover it too.
  const readAll = (what, items, pathOf, parse, delays) =>
    retryAll(
      what,
      items.map((item) => async (timeout) => {
        const response = await githubRequest(
          pathOf(item),
          env,
          fetchFn,
          timeout,
        );
        return parse(response, item);
      }),
      deadline,
      delays,
      clock,
    );

  const [failedJobs = []] = await readAll(
    "the failed jobs",
    [env],
    (run) =>
      `/actions/runs/${run.GITHUB_RUN_ID}/attempts/${run.GITHUB_RUN_ATTEMPT}/jobs?per_page=100`,
    async (response) => findFailedJobs((await response.json()).jobs),
    [],
  );
  // All annotations come first. Only jobs without a useful one need their log.
  const annotations = await readAll(
    "the annotations",
    failedJobs,
    (job) => `/check-runs/${job.id}/annotations?per_page=100`,
    async (response) => extractAnnotationExcerpt(await response.json()),
    ANNOTATIONS_DELAYS_MS,
  );
  const pendingJobs = failedJobs.filter((_, index) => !annotations[index]);
  const logs = await readAll(
    "the job log",
    pendingJobs,
    (job) => `/actions/jobs/${job.id}/logs`,
    async (response, job) =>
      extractErrorExcerpt(await response.text(), findFailedStep(job)),
    LOG_DELAYS_MS,
  );

  const failures = failedJobs.map((job, index) => ({
    excerpt: annotations[index] || logs[pendingJobs.indexOf(job)],
    // ALERT_JOB names one job, so it cannot label several.
    job: (failedJobs.length === 1 && env.ALERT_JOB) || job.name,
    step: findFailedStep(job)?.name,
  }));
  return formatMessage({
    failures: failures.length > 0 ? failures : [{ job: env.ALERT_JOB }],
    integration: env.ALERT_INTEGRATION,
    runUrl: `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`,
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
