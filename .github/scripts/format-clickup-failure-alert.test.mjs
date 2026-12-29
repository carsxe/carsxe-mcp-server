import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  API_BUDGET_MS,
  buildMessage,
  extractAnnotationExcerpt,
  extractErrorExcerpt,
  findFailedJobs,
  findFailedStep,
  formatMessage,
  MAX_EXCERPT_LENGTH,
  MAX_LINE_LENGTH,
  MAX_REDACT_LENGTH,
  redact,
  truncateStart,
} from "./format-clickup-failure-alert.mjs";

// Fake tokens are put together at run time so secret scanners do not flag this file.
const fake = (...parts) => parts.join("");
const FILLER = "aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY3zA5";
const PEM_BODY = "MIIEvQIBADANBgkqhkiG9w0BAQEFAASC";
const pem = (type, separator = "\n") =>
  [
    fake("-----BEGIN ", type, "PRIVATE KEY-----"),
    PEM_BODY,
    fake("-----END ", type, "PRIVATE KEY-----"),
  ].join(separator);

const RUN_URL = "https://github.com/carsxe/carsxe-mcp-server/actions/runs/42";
const ENV = {
  ALERT_INTEGRATION: "mcp-server",
  ALERT_JOB: "staging",
  ALERT_VERSION: "main",
  ALERT_WORKFLOW: "deploy",
  GITHUB_API_URL: "https://api.github.com",
  GITHUB_REPOSITORY: "carsxe/carsxe-mcp-server",
  GITHUB_RUN_ATTEMPT: "2",
  GITHUB_RUN_ID: "42",
  GITHUB_SERVER_URL: "https://github.com",
  GITHUB_TOKEN: "test",
};

describe("redact: key/value pairs", () => {
  const names = [
    "key",
    "api_key",
    "apikey",
    "token",
    "access_token",
    "secret",
    "password",
    "passwd",
    "pwd",
    "auth",
    "authorization",
    "sig",
    "signature",
    "private_key",
    "client_secret",
    "cookie",
    "API_KEY",
    "api-key",
    "apiKey",
    "clientSecret",
    "CLICKUP_TOKEN",
    "INTEGRATIONS_SYNC_TOKEN",
    "GCP_SA_KEY_PROD",
    "AWS_SECRET_ACCESS_KEY",
    "authtoken",
  ];
  for (const name of names) {
    it(`redacts ${name}`, () => {
      for (const text of [
        `${name}=hunter2`,
        `${name}: hunter2`,
        `${name} = hunter2`,
        `${name} => hunter2`,
        `${name}="hunter2 hunter2"`,
        `${name}='hunter2 hunter2'`,
        `${name}="hunter2 hunter2`,
        `{"${name}":"hunter2 \\" hunter2"}`,
        `{\\"${name}\\":\\"hunter2 hunter2\\"}`,
        `{'${name}': b'hunter2 hunter2'}`,
        `vin=1&${name}=hunter2&x=1`,
        `--${name} hunter2`,
        `--${name} "hunter2 hunter2"`,
        `--${name}=hunter2`,
      ]) {
        const result = redact(text);
        assert.ok(!result.includes("hunter2"), `${text} -> ${result}`);
        assert.ok(result.includes("[REDACTED]"), result);
        assert.ok(result.includes(name), result);
      }
    });
  }

  it("keeps values with punctuation from leaking their tail", () => {
    assert.equal(redact("password=ab,hunter2;x"), "password=[REDACTED]");
  });

  it("keeps the JSON around a redacted value", () => {
    assert.equal(
      redact('{"token":"hunter2","error":"boom"}'),
      '{"token":[REDACTED],"error":"boom"}',
    );
  });

  it("finds a secret inside the value of a harmless name", () => {
    for (const text of [
      "ERROR: password=hunter2",
      "error:token=hunter2",
      "msg: Authorization: Bearer hunter2",
      "> error: Cookie: a=1; b=hunter2",
      'body="token: hunter2"',
      '{"msg":"password=hunter2"}',
      "run: --verbose x --token hunter2",
      "--args '--token hunter2'",
      "--retry 3 --password hunter2",
      "a=b=secret=hunter2",
    ]) {
      const result = redact(text);
      assert.ok(!result.includes("hunter2"), `${text} -> ${result}`);
    }
  });

  it("leaves normal text alone", () => {
    for (const text of [
      "Error: Process completed with exit code 1.",
      "ERROR: (gcloud.run.deploy) Revision mcp-00042 is not ready: container failed to start",
      "src/keyboard.ts:12:3 monkey: banana, author: someone, tokenizer=fast",
      "npm_config_registry is not set",
    ]) {
      assert.equal(redact(text), text);
    }
  });

  it("handles empty input", () => {
    assert.equal(redact(undefined), "");
    assert.equal(redact(""), "");
  });

  it("gives the same result when run twice", () => {
    const once = redact(
      `Authorization: Bearer abc\ntoken="a b"\nhttps://u:p@x.com/a?key=1\n${pem("RSA ")}`,
    );
    assert.equal(redact(once), once);
  });

  it("redacts escaped quotes that never close", () => {
    assert.equal(redact('token=\\"hunter2 hunter2'), "token=[REDACTED]");
  });
});

describe("stays fast on very long lines", () => {
  // Linear patterns need a few milliseconds here. Quadratic ones need seconds.
  for (const text of [
    "eyJ",
    "eyJ.",
    "https://",
    "https://a",
    "a",
    "a-",
    "key",
    "key ",
    "key=",
    '\\"',
    "key=\\\"x key=\\'y ",
    "\\",
    "://",
    "--a ",
    "-----BEGIN ",
    "-----END ",
    "PRIVATE KEY",
  ]) {
    for (const prefix of ["", 'key=\\"', "-----BEGIN ", "-----END "]) {
      it(`${JSON.stringify(prefix)} then repeated ${JSON.stringify(text)}`, () => {
        const line = prefix + text.repeat(100_000 / text.length);
        const started = performance.now();
        redact(line);
        const elapsed = performance.now() - started;
        assert.ok(elapsed < 250, `took ${Math.round(elapsed)} ms`);
      });
    }
  }
});

describe("redact: headers", () => {
  for (const [name, value] of [
    ["Authorization", "Bearer hunter2.hunter2"],
    ["authorization", "Basic aHVudGVyMg=="],
    ["AUTHORIZATION", "basic hunter2"],
    ["Authorization", 'Digest username="omit", response="hunter2"'],
    ["Proxy-Authorization", "Basic hunter2"],
    ["X-API-Key", "hunter2"],
    ["x-api-key", "hunter2 hunter2"],
    ["Cookie", "a=1; session=hunter2; b=hunter2"],
    ["Set-Cookie", "session=hunter2; Path=/; HttpOnly"],
  ]) {
    it(`redacts the whole ${name}: ${value.split(" ")[0]} header`, () => {
      assert.equal(
        redact(`> ${name}: ${value}\nnext`),
        `> ${name}: [REDACTED]\nnext`,
      );
      const curl = redact(`curl -H '${name}: ${value}'`);
      assert.equal(curl, `curl -H '${name}: [REDACTED]`);
    });
  }

  it("redacts a bearer token with no header name", () => {
    assert.equal(redact("sent Bearer abcdefgh1234"), "sent Bearer [REDACTED]");
  });
});

describe("redact: known token formats", () => {
  const tokens = {
    "AWS access key": fake("AK", "IA", "IOSFODNN7EXAMPLE"),
    CarsXE: fake("cxe", "_live_", FILLER),
    ClickUp: fake("pk", "_12345678_", FILLER.toUpperCase()),
    "GitHub fine-grained": fake("github", "_pat_", FILLER, "_", FILLER),
    "GitHub gho": fake("gh", "o_", FILLER),
    "GitHub ghp": fake("gh", "p_", FILLER),
    "GitHub ghs": fake("gh", "s_", FILLER),
    "GitHub ghu": fake("gh", "u_", FILLER),
    JWT: fake(
      "ey",
      "JhbGciOiJIUzI1NiJ9.",
      "ey",
      "JzdWIiOiIxMjM0In0.",
      "abc-_123",
    ),
    "JWT without signature": fake(
      "ey",
      "JhbGciOiJub25lIn0.",
      "ey",
      "JzdWIiOiIxMjM0In0",
    ),
    npm: fake("npm", "_", FILLER),
    PyPI: fake("pypi", "-AgEIcHlwaS5vcmc", FILLER, "-_", FILLER),
  };
  for (const [name, token] of Object.entries(tokens)) {
    it(`redacts ${name}`, () => {
      assert.equal(redact(`using ${token} now`), "using [REDACTED] now");
      assert.equal(redact(`x/${token}`), "x/[REDACTED]");
      // A color code in the middle must not hide the token.
      const colored = `${token.slice(0, 12)}\u001b[31m${token.slice(12)}\u001b[0m`;
      assert.equal(redact(colored), "[REDACTED]");
    });
  }
});

describe("redact: JWT position", () => {
  const jwt = fake(
    "ey",
    "JhbGciOiJIUzI1NiJ9.",
    "ey",
    "JzdWIiOiIxMjM0In0.",
    "sig",
  );
  it("finds a JWT joined to other text", () => {
    for (const text of [`jwt_${jwt}`, `x-${jwt}`, `a.${jwt}`, `eyJeyJ${jwt}`]) {
      const result = redact(text);
      assert.ok(!/eyJ|sig/.test(result), `${text} -> ${result}`);
    }
  });
});

describe("redact: private keys", () => {
  for (const type of ["", "RSA ", "EC ", "OPENSSH ", "ENCRYPTED "]) {
    it(`redacts a ${type || "PKCS8 "}block`, () => {
      assert.equal(
        redact(`before\n${pem(type)}\nafter`),
        "before\n[REDACTED]\nafter",
      );
    });
  }

  it("redacts a block with escaped newlines", () => {
    assert.ok(
      !redact(`{"private_key":"${pem("", "\\n")}"}`).includes(PEM_BODY),
    );
  });

  it("redacts a block with a missing end or start", () => {
    const [begin, body, end] = pem("RSA ").split("\n");
    assert.equal(redact(`before\n${begin}\n${body}`), "before\n[REDACTED]");
    assert.equal(redact(`${body}\n${end}\nafter`), "[REDACTED]\nafter");
  });
});

describe("redact: URLs", () => {
  it("replaces the whole query string", () => {
    assert.equal(
      redact("GET https://api.carsxe.com/specs?key=abc&vin=WBA123#top failed"),
      "GET https://api.carsxe.com/specs?[REDACTED] failed",
    );
    assert.equal(redact("HTTP://x.com?a=1"), "HTTP://x.com?[REDACTED]");
    assert.equal(
      redact('url="http://x.com/a?b=c"'),
      'url="http://x.com/a?[REDACTED]"',
    );
  });

  it("redacts a query string after joined URLs", () => {
    assert.equal(
      redact("https://a.com,https://b.com?x=hunter2"),
      "https://a.com,https://b.com?[REDACTED]",
    );
  });

  it("keeps a URL that has no query string", () => {
    assert.equal(redact(`see ${RUN_URL}`), `see ${RUN_URL}`);
  });

  it("removes user and password", () => {
    assert.equal(
      redact("https://x-access-token:hunter2@github.com/carsxe/mono.git"),
      "https://[REDACTED]@github.com/carsxe/mono.git",
    );
  });
});

const at = (second, text) =>
  `2026-12-01T10:00:${String(second).padStart(2, "0")}.1234567Z ${text}`;
const STEP = {
  completed_at: "2026-12-01T10:00:20Z",
  conclusion: "failure",
  name: "Deploy staging",
  started_at: "2026-12-01T10:00:10Z",
};
const LOG = [
  `\ufeff${at(1, "##[group]Run actions/checkout@v4")}`,
  at(1, "##[endgroup]"),
  at(2, "##[error]an earlier step that was allowed to fail"),
  at(10, "##[group]Run bash deploy/staging.sh"),
  at(10, "bash deploy/staging.sh"),
  at(10, "env:"),
  at(10, "  PROJECT: visible-project"),
  at(10, "##[endgroup]"),
  at(12, "Deploying..."),
  at(15, "\u001b[31mERROR:\u001b[0m revision failed, token=hunter2"),
  at(20, "##[error]Process completed with exit code 1."),
  at(20, "Post job cleanup."),
  at(25, "cleanup output"),
].join("\n");

describe("extractErrorExcerpt", () => {
  it("keeps only the failed step's output, up to the error", () => {
    assert.equal(
      extractErrorExcerpt(LOG, STEP),
      [
        "Deploying...",
        "ERROR: revision failed, token=[REDACTED]",
        "Error: Process completed with exit code 1.",
      ].join("\n"),
    );
  });

  it("works when the step is unknown", () => {
    assert.match(extractErrorExcerpt(LOG, undefined), /exit code 1\.$/);
  });

  it("keeps the extra lines of a multi-line error", () => {
    const log = [at(12, "##[error]first"), "second", at(12, "cleanup")].join(
      "\n",
    );
    assert.equal(extractErrorExcerpt(log, STEP), "Error: first\nsecond");
  });

  it("redacts a private key printed over several log lines", () => {
    const log = [...pem("RSA ").split("\n"), "##[error]bad key"].map((line) =>
      at(12, line),
    );
    const excerpt = extractErrorExcerpt(log.join("\n"), STEP);
    assert.equal(excerpt, "[REDACTED]\nError: bad key");
  });

  it("limits the length, and redacts before it cuts", () => {
    const secret = "s3cr3t".repeat(20);
    // The cut lands inside the secret, away from the "token=" that identifies it.
    const log = at(
      12,
      `##[error]token=${secret} ${"x".repeat(MAX_EXCERPT_LENGTH - 30)}`,
    );
    const excerpt = extractErrorExcerpt(log, STEP);
    assert.ok(excerpt.length <= MAX_EXCERPT_LENGTH);
    assert.ok(!excerpt.includes("s3cr3t"));
    assert.equal(truncateStart("x".repeat(600)).length, MAX_EXCERPT_LENGTH);
  });
});

const EXIT_1 = "##[error]Process completed with exit code 1.";
const EXIT_TEXT = "Error: Process completed with exit code 1.";
// What the runner prints before the first step.
const SETUP = [
  "##[group]Runner Image",
  "Image Release: https://github.com/actions/runner-images/releases/tag/ubuntu26",
  "##[endgroup]",
  "##[group]GITHUB_TOKEN Permissions",
  "Contents: read",
  "##[endgroup]",
  "Secret source: Actions",
  "Prepare workflow directory",
  "Complete job name: Deploy staging",
];

// The log lines of one `run` step, as the runner writes them.
const runStep = (script, ...output) => [
  `##[group]Run ${script}`,
  `\u001b[36;1m${script}\u001b[0m`,
  "shell: /usr/bin/bash -e {0}",
  "env:",
  "  MODE: visible-env",
  "##[endgroup]",
  ...output,
];

// Every line has the same second, so the step's times cannot separate them.
describe("extractErrorExcerpt: step boundaries", () => {
  const excerptOf = (lines) =>
    extractErrorExcerpt(lines.map((line) => at(12, line)).join("\n"), STEP);
  // The old behaviour keeps the whole time window, so the line before the steps shows up.
  const fallbackOf = (lines) => {
    const excerpt = excerptOf(["setup line", ...lines]);
    assert.ok(excerpt.startsWith("setup line\n"), excerpt);
    return excerpt;
  };
  const TARGET = runStep("./deploy", "real problem", EXIT_1);
  const EXPECTED = `real problem\n${EXIT_TEXT}`;

  it("leaves out the runner setup when the first step fails fast", () => {
    const lines = [...SETUP, ...TARGET, "Cleaning up orphan processes"];
    assert.equal(excerptOf(lines), EXPECTED);
  });

  it("leaves out neighbouring steps", () => {
    const lines = [
      ...SETUP,
      ...runStep("./before", "output before"),
      ...TARGET,
      ...runStep("./after", "output after"),
      "Post job cleanup.",
    ];
    assert.equal(excerptOf(lines), EXPECTED);
  });

  const IGNORED = runStep("./allowed-to-fail", "ignored problem", EXIT_1);
  const LATER = runStep("./always", "later problem", EXIT_1);

  it("falls back when several scripts failed", () => {
    assert.match(fallbackOf([...IGNORED, ...TARGET]), /real problem/);
    assert.match(fallbackOf([...TARGET, ...LATER]), /real problem/);
  });

  it("does not hide a failure without an exit code", () => {
    const action = [
      "##[group]Run actions/example@v1",
      "with:",
      "  a: b",
      "##[endgroup]",
      "##[error]action problem",
    ];
    const timeout = runStep("./slow", "##[error]The action has timed out.");
    for (const [target, problem] of [
      [action, /action problem/],
      [timeout, /timed out/],
    ]) {
      assert.match(fallbackOf([...target, ...LATER]), problem);
      assert.match(fallbackOf([...IGNORED, ...target]), problem);
    }
  });

  it("falls back when a cleanup step failed", () => {
    // It has no header, so its error lands behind the output of another step.
    const cleanup = ["Post job cleanup.", "##[error]cleanup problem"];
    for (const lines of [IGNORED, runStep("./passed", "fine")]) {
      assert.match(fallbackOf([...lines, ...cleanup]), /cleanup problem/);
    }
  });

  it("does not select a later failure inside a composite action", () => {
    const lines = [
      "##[group]Run ./.github/actions/deploy",
      "##[endgroup]",
      ...TARGET,
      ...LATER,
    ];
    assert.match(fallbackOf(lines), /real problem/);
  });

  it("does not split the output at the step's own Run group", () => {
    for (const body of [[], ["env:"], ["with:"]]) {
      const group = ["##[group]Run tests", ...body, "##[endgroup]"];
      const lines = runStep("./deploy", "real problem", ...group, EXIT_1);
      assert.match(fallbackOf(lines), /real problem/);
    }
  });

  it("keeps only the failed step inside a composite action", () => {
    const lines = [
      ...runStep("./before", "output before"),
      "Prepare all required actions",
      "##[group]Run ./.github/actions/deploy",
      "with:",
      "  mode: visible-input",
      "##[endgroup]",
      "##[start-action display=Build;id=__self.build]",
      ...runStep("./build", "inner step that passed"),
      "##[end-action id=__self.build;outcome=success;conclusion=success;duration_ms=9]",
      "##[start-action display=Push;id=__self.push]",
      ...TARGET,
      "##[end-action id=__self.push;outcome=failure;conclusion=failure;duration_ms=9]",
    ];
    assert.equal(excerptOf(lines), EXPECTED);
  });

  it("handles an action that fails without an exit code", () => {
    const lines = [
      ...runStep("./before", "output before"),
      "##[group]Run actions/example@v1",
      "##[endgroup]",
      "working",
      "##[error]action problem",
      "Post job cleanup.",
    ];
    assert.equal(
      fallbackOf(lines),
      "setup line\noutput before\nworking\nError: action problem",
    );
  });

  it("removes color codes", () => {
    const lines = runStep(
      "./deploy",
      "\u001b[31mreal\u001b[0m problem",
      EXIT_1,
    );
    assert.equal(excerptOf([...SETUP, ...lines]), EXPECTED);
  });

  it("is not confused by markers in the script or the output", () => {
    const lines = runStep(
      "./deploy",
      "first line",
      "##[group]Run tests",
      "test output",
      "##[endgroup]",
      "real problem",
      EXIT_1,
    );
    lines.splice(
      2,
      0,
      "\u001b[36;1m##[endgroup]\u001b[0m",
      "\u001b[36;1mscript line\u001b[0m",
    );
    assert.equal(
      excerptOf([...SETUP, ...lines]),
      `first line\nRun tests\ntest output\n${EXPECTED}`,
    );
  });

  it("redacts secrets before it cuts", () => {
    for (let padding = 400; padding < 520; padding += 1) {
      const output = `token=hunter2hunter2 ${"y".repeat(padding)}`;
      const excerpt = excerptOf([
        ...SETUP,
        ...runStep("./deploy", output, EXIT_1),
      ]);
      assert.ok(excerpt.length <= MAX_EXCERPT_LENGTH);
      assert.ok(!excerpt.includes("ter2"), excerpt);
    }
    const key = runStep("./deploy", ...pem("RSA ").split("\n"), EXIT_1);
    assert.equal(excerptOf([...SETUP, ...key]), `[REDACTED]\n${EXIT_TEXT}`);
  });

  describe("falls back to the time window without boundaries", () => {
    const cases = {
      "a header without an end": [
        "real problem",
        EXIT_1,
        "##[group]Run ./after",
        "\u001b[36;1m./after\u001b[0m",
      ],
      "a title the runner did not write": [
        "##[group]Run tests",
        "x",
        "##[endgroup]",
        "real problem",
        EXIT_1,
      ],
      "no error line": [...runStep("./deploy"), "real problem"],
      "no header": ["real problem", EXIT_1],
    };
    for (const [name, lines] of Object.entries(cases)) {
      it(name, () => {
        const excerpt = excerptOf(["setup line", ...lines]);
        assert.ok(excerpt.startsWith("setup line\nreal problem"), excerpt);
      });
    }
  });
});

describe("extractErrorExcerpt: size limits", () => {
  const excerptOf = (text) =>
    extractErrorExcerpt(`${at(12, text)}\n${at(12, "##[error]failed")}`, STEP);

  it("cuts a long line at a space", () => {
    const line = `start ${"x".repeat(MAX_LINE_LENGTH * 2)}`;
    assert.equal(excerptOf(line), "start [long line cut]\nError: failed");
    assert.equal(
      excerptOf("x".repeat(MAX_LINE_LENGTH * 2)),
      "[long line cut]\nError: failed",
    );
  });

  it("does not leak a secret that crosses the cut", () => {
    const padding = "y".repeat(MAX_LINE_LENGTH - 20);
    for (const secret of [
      `token=${"hunter2".repeat(20)}`,
      `Cookie: ${"a=hunter2; ".repeat(20)}`,
      `password="${"hunter2 ".repeat(20)}"`,
      `{\\"password\\":\\"${"hunter2 ".repeat(20)}\\"}`,
      `https://user:${"hunter2".repeat(20)}@x.com`,
      fake("gh", "p_", "hunter2".repeat(20)),
    ]) {
      const excerpt = excerptOf(`${padding} ${secret}`);
      assert.ok(!excerpt.includes("hunter"), excerpt);
    }
  });

  describe("removes a private key with no END when a limit hits its BEGIN", () => {
    const begin = pem("RSA ").split("\n")[0];
    const body = Array(5).fill(PEM_BODY);
    const cases = {
      "BEGIN is after the line cut": [
        `${"x ".repeat(MAX_LINE_LENGTH)}${begin}`,
        ...body,
      ],
      "the line cut splits BEGIN": [
        `${"x".repeat(MAX_LINE_LENGTH - 15)} ${begin}`,
        ...body,
      ],
      "the line cut splits BEGIN, with a color code inside it": [
        `${"x".repeat(MAX_LINE_LENGTH - 15)} ${begin.replace("RSA", "\u001b[31mRSA")}`,
        ...body,
      ],
      "the total limit drops BEGIN": [
        begin,
        ...Array(Math.ceil(MAX_REDACT_LENGTH / 1000) + 5).fill(
          PEM_BODY.repeat(32),
        ),
        ...body,
      ],
      "the line count limit drops BEGIN": [
        begin,
        ...Array(2100).fill("QUJD"),
        ...body,
      ],
    };
    for (const [name, lines] of Object.entries(cases)) {
      it(name, () => {
        const log = [...lines, "##[error]failed"]
          .map((line) => at(12, line))
          .join("\n");
        const excerpt = extractErrorExcerpt(log, STEP);
        assert.ok(!excerpt.includes(PEM_BODY.slice(0, 8)), excerpt);
        assert.ok(!excerpt.includes("QUJD"), excerpt);
      });
    }
  });

  it("keeps the end of a log over the total limit", () => {
    const lines = Array.from({ length: 1500 }, (_, i) =>
      at(12, `line ${i} ${"z ".repeat(1000)}`),
    );
    const log = [...lines, at(12, "##[error]failed")].join("\n");
    assert.ok(log.length > MAX_REDACT_LENGTH);
    assert.match(extractErrorExcerpt(log, STEP), /Error: failed$/);
  });

  it("handles a 10 MB line quickly", () => {
    for (const text of ["eyJ", "https://", "x ", "-----BEGIN "]) {
      const line = text.repeat(10_000_000 / text.length);
      const started = performance.now();
      assert.match(excerptOf(line), /Error: failed$/);
      const elapsed = performance.now() - started;
      assert.ok(elapsed < 2000, `took ${Math.round(elapsed)} ms`);
    }
  });
});

describe("findFailedJobs and findFailedStep", () => {
  it("finds the failures", () => {
    const failed = {
      conclusion: "failure",
      steps: [{ conclusion: "success" }, STEP],
    };
    const timedOut = { conclusion: "timed_out" };
    assert.deepEqual(
      findFailedJobs([
        { conclusion: "success" },
        failed,
        { conclusion: null },
        timedOut,
      ]),
      [failed, timedOut],
    );
    assert.equal(findFailedStep(failed), STEP);
  });

  it("finds nothing when nothing failed", () => {
    assert.deepEqual(findFailedJobs([{ conclusion: "skipped" }]), []);
    assert.equal(findFailedStep(undefined), undefined);
  });
});

describe("formatMessage", () => {
  it("includes every field", () => {
    assert.equal(
      formatMessage({
        failures: [
          { excerpt: "boom", job: "publish", step: "Validate server.json" },
        ],
        integration: "mcp-server",
        runUrl: RUN_URL,
        version: "v1.2.0",
        workflow: "publish-mcp-registry",
      }),
      [
        "🚨 **GitHub Actions failure**",
        "**Workflow / job:** `publish-mcp-registry / publish`",
        "**Integration:** `mcp-server`",
        "**Version / tag / ref:** `v1.2.0`",
        "**Failed step:** `Validate server.json`",
        "**Error excerpt:**",
        "```",
        "boom",
        "```",
        `**Run:** ${RUN_URL}`,
      ].join("\n"),
    );
  });

  it("uses n/a for missing values", () => {
    const message = formatMessage({ runUrl: RUN_URL, workflow: "deploy" });
    assert.match(message, /ref:\*\* n\/a\n\*\*Failed step:\*\* n\/a/);
    assert.match(message, /```\nn\/a\n```/);
  });

  it("stops values from breaking out of the markdown", () => {
    const message = formatMessage({
      failures: [{ excerpt: "```\n[@all](#user_mention#1)" }],
      runUrl: RUN_URL,
      version: "v1`\n[x](y)",
      workflow: "deploy",
    });
    assert.equal(message.split("```").length, 3);
    assert.ok(message.includes("`v1 [x](y)`"));
  });

  it("redacts every field", () => {
    const secret = "token=hunter2";
    const message = formatMessage({
      failures: [{ excerpt: secret, job: secret, step: secret }],
      integration: secret,
      runUrl: RUN_URL,
      version: secret,
      workflow: secret,
    });
    assert.ok(!message.includes("hunter2"));
  });
});

const annotation = (message, annotation_level = "failure") => ({
  annotation_level,
  message,
});
const GENERIC = annotation("Process completed with exit code 1.");

describe("extractAnnotationExcerpt", () => {
  it("keeps only useful failures", () => {
    assert.equal(
      extractAnnotationExcerpt([
        GENERIC,
        annotation("old Node", "warning"),
        annotation("hi", "notice"),
        annotation("one"),
        annotation("two"),
      ]),
      "one\ntwo",
    );
  });

  it("is empty when nothing is useful", () => {
    for (const annotations of [
      [],
      [GENERIC],
      [annotation("Process completed with exit code 128")],
      [annotation(" \u001b[31mProcess completed with exit code 1.\u001b[0m\n")],
      [annotation(" \n\t"), annotation(""), annotation(null)],
      [annotation("careful", "warning"), {}, null],
    ]) {
      assert.equal(extractAnnotationExcerpt(annotations), "");
    }
  });

  it("redacts secrets before it cuts", () => {
    for (const [prefix, secret] of [
      ["", fake("cxe_", "test_", FILLER)],
      ["", fake("gh", "p_", FILLER)],
      ["Authorization: Bearer ", FILLER],
      ["https://api.carsxe.com/specs?vin=", FILLER],
    ]) {
      // The cut lands before, inside and after the secret.
      for (let padding = 400; padding <= 500; padding += 1) {
        const text = `${"x".repeat(padding)} ${prefix}${secret} ${"y ".repeat(300)}`;
        const excerpt = extractAnnotationExcerpt([annotation(text)]);
        assert.ok(excerpt.length <= MAX_EXCERPT_LENGTH);
        assert.ok(!excerpt.includes(secret.slice(0, 6)), excerpt);
        assert.ok(!excerpt.includes(FILLER.slice(0, 4)), excerpt);
      }
    }
  });

  it("redacts a private key spread over annotations", () => {
    const lines = pem("RSA ").split("\n");
    assert.equal(
      extractAnnotationExcerpt(lines.map((line) => annotation(line))),
      "[REDACTED]",
    );
  });
});

const API = "https://api.github.com/repos/carsxe/carsxe-mcp-server";
const JOBS_URL = `${API}/actions/runs/42/attempts/2/jobs?per_page=100`;
const ANNOTATIONS_URL = `${API}/check-runs/7/annotations?per_page=100`;
const LOG_URL = `${API}/actions/jobs/7/logs`;
const JOBS = {
  jobs: [
    { conclusion: "failure", id: 7, name: "Deploy staging", steps: [STEP] },
  ],
};

// Runs buildMessage with a fake clock. Each handler returns a Response or throws.
async function run(t, handlers = {}) {
  const urls = [];
  const sleeps = [];
  const events = [];
  const output = t.mock.method(console, "log", () => {});
  const clock = {
    time: 1000,
    now: () => clock.time,
    sleep: async (ms) => {
      sleeps.push(ms);
      events.push(ms);
      clock.time += ms;
    },
  };
  const responses = {
    [JOBS_URL]: () => Response.json(JOBS),
    [ANNOTATIONS_URL]: () => Response.json([]),
    [LOG_URL]: () => new Response(LOG),
    ...handlers,
  };
  const message = await buildMessage(
    ENV,
    async (url) => {
      urls.push(url);
      events.push(url);
      return responses[url](clock);
    },
    clock,
  );
  const printed = output.mock.calls.map((call) => call.arguments.join(" "));
  output.mock.restore();
  const elapsed = clock.time - 1000;
  return { elapsed, events, message, printed, sleeps, urls };
}

describe("buildMessage", () => {
  it("uses a useful annotation and does not read the log", async (t) => {
    const { message, urls } = await run(t, {
      [ANNOTATIONS_URL]: () =>
        Response.json([GENERIC, annotation("push failed, token=hunter2")]),
    });
    assert.deepEqual(urls, [JOBS_URL, ANNOTATIONS_URL]);
    assert.match(message, /`deploy \/ staging`/);
    assert.match(message, /Failed step:\*\* `Deploy staging`/);
    assert.match(message, /```\npush failed, token=\[REDACTED\]\n```/);
    assert.ok(message.endsWith(RUN_URL));
  });

  it("reads the log when no annotation is useful", async (t) => {
    for (const annotations of [
      [],
      [GENERIC],
      [annotation("careful", "warning")],
    ]) {
      const { message, urls } = await run(t, {
        [ANNOTATIONS_URL]: () => Response.json(annotations),
      });
      assert.deepEqual(urls, [JOBS_URL, ANNOTATIONS_URL, LOG_URL]);
      assert.match(message, /revision failed, token=\[REDACTED\]/);
    }
  });

  it("still builds an alert when no failed step is listed", async (t) => {
    const log = ["setup line", ...runStep("./deploy", "real problem", EXIT_1)]
      .map((line) => at(20, line))
      .join("\n");
    for (const steps of [
      undefined,
      [],
      [{ ...STEP, conclusion: "cancelled" }],
    ]) {
      const { message } = await run(t, {
        [JOBS_URL]: () => Response.json({ jobs: [{ ...JOBS.jobs[0], steps }] }),
        [LOG_URL]: () => new Response(log),
      });
      assert.match(message, /Failed step:\*\* n\/a/);
      assert.match(message, /setup line\nreal problem\nError: Process/);
    }
  });

  it("reads the log when the annotations fail", async (t) => {
    for (const status of [403, 404]) {
      const { message, urls } = await run(t, {
        [ANNOTATIONS_URL]: () => new Response("", { status }),
      });
      assert.deepEqual(urls, [
        JOBS_URL,
        ANNOTATIONS_URL,
        ANNOTATIONS_URL,
        LOG_URL,
      ]);
      assert.match(message, /revision failed/);
    }
  });

  it("waits longer each time for a log that is not ready", async (t) => {
    let calls = 0;
    const { message, sleeps } = await run(t, {
      [LOG_URL]: () => {
        calls += 1;
        return calls < 5
          ? new Response("", { status: 404 })
          : new Response(LOG);
      },
    });
    assert.deepEqual(sleeps, [5_000, 10_000, 20_000, 40_000]);
    assert.match(message, /revision failed/);
  });

  it("keeps the step name when the log never arrives", async (t) => {
    const { message, urls } = await run(t, {
      [LOG_URL]: () => new Response("", { status: 404 }),
    });
    assert.equal(urls.filter((url) => url === LOG_URL).length, 5);
    assert.match(message, /Failed step:\*\* `Deploy staging`/);
  });

  it("shares the log backoff between the pending jobs", async (t) => {
    const names = ["never", "annotated", "ready", "second"];
    const attempts = {};
    const logOf = (id, readyAt) => () => {
      attempts[id] = (attempts[id] ?? 0) + 1;
      return attempts[id] < readyAt
        ? new Response("", { status: 404 })
        : new Response(at(12, `##[error]from log ${id}`));
    };
    const annotationsUrl = (id) =>
      `${API}/check-runs/${id}/annotations?per_page=100`;
    const logUrl = (id) => `${API}/actions/jobs/${id}/logs`;
    const { elapsed, events, message, sleeps } = await run(t, {
      [JOBS_URL]: () =>
        Response.json({
          jobs: names.map((name, index) => ({
            conclusion: "failure",
            id: index + 1,
            name,
            steps: [STEP],
          })),
        }),
      [annotationsUrl(1)]: () => Response.json([GENERIC]),
      [annotationsUrl(2)]: () =>
        Response.json([annotation("from the annotation")]),
      [annotationsUrl(3)]: () => Response.json([]),
      [annotationsUrl(4)]: () => Response.json([]),
      [logUrl(1)]: logOf(1, Number.POSITIVE_INFINITY),
      [logUrl(3)]: logOf(3, 1),
      [logUrl(4)]: logOf(4, 2),
    });
    assert.deepEqual(events, [
      JOBS_URL,
      ...[1, 2, 3, 4].map(annotationsUrl),
      ...[1, 3, 4].map(logUrl),
      5_000,
      ...[1, 4].map(logUrl),
      10_000,
      logUrl(1),
      20_000,
      logUrl(1),
      40_000,
      logUrl(1),
    ]);
    assert.deepEqual(sleeps, [5_000, 10_000, 20_000, 40_000]);
    assert.ok(elapsed <= API_BUDGET_MS);
    const sections = message.split("\n\n");
    assert.equal(sections.length, 4);
    for (const [index, excerpt] of [
      "n/a",
      "from the annotation",
      "Error: from log 3",
      "Error: from log 4",
    ].entries()) {
      assert.ok(sections[index].includes(`\`deploy / ${names[index]}\``));
      assert.ok(sections[index].includes(`\`\`\`\n${excerpt}\n\`\`\``));
    }
  });

  it("logs only the status code or error name of a failed attempt", async (t) => {
    const { printed } = await run(t, {
      // Not JSON, so the parse error quotes the body.
      [ANNOTATIONS_URL]: () => new Response("hunter2 body"),
      [LOG_URL]: () =>
        new Response("hunter2 body", { status: 404, statusText: "hunter2" }),
    });
    assert.equal(printed.length, 7);
    assert.equal(
      printed[0],
      "::warning::Could not read the annotations (attempt 1/2): SyntaxError",
    );
    assert.equal(
      printed[2],
      "::warning::Could not read the job log (attempt 1/5): HTTP 404",
    );
    assert.ok(!printed.join("\n").includes("hunter2"));
  });

  it("stays within the shared budget when every call is slow", async (t) => {
    const timeouts = [];
    t.mock.method(AbortSignal, "timeout", (ms) => {
      timeouts.push(ms);
      return new AbortController().signal;
    });
    const slow = (clock) => {
      clock.time += timeouts.at(-1);
      throw new DOMException("hunter2", "TimeoutError");
    };
    const { elapsed, message, printed } = await run(t, {
      [ANNOTATIONS_URL]: slow,
      [LOG_URL]: slow,
    });
    assert.equal(API_BUDGET_MS, 150_000);
    assert.ok(elapsed <= API_BUDGET_MS, `took ${elapsed} ms`);
    assert.ok(timeouts.every((ms) => ms > 0 && ms <= 20_000));
    assert.match(printed[0], /: TimeoutError$/);
    assert.match(message, /Failed step:\*\* `Deploy staging`/);
  });

  it("still builds an alert when the GitHub API fails", async (t) => {
    const { message } = await run(t, {
      [JOBS_URL]: () => new Response("", { status: 503 }),
    });
    assert.match(message, /Failed step:\*\* n\/a/);
    assert.ok(message.endsWith(RUN_URL));
  });
});

describe("command line", () => {
  it("writes a multi-line message output", () => {
    const directory = mkdtempSync(join(tmpdir(), "clickup-alert-"));
    try {
      const output = join(directory, "output");
      const script = fileURLToPath(
        new URL("./format-clickup-failure-alert.mjs", import.meta.url),
      );
      const result = spawnSync(process.execPath, [script], {
        // Nothing listens on port 1, so this also covers a network failure.
        env: {
          ...ENV,
          GITHUB_API_URL: "http://127.0.0.1:1",
          GITHUB_OUTPUT: output,
        },
      });
      assert.equal(result.status, 0, String(result.stderr));
      assert.match(
        readFileSync(output, "utf8"),
        /^message<<(EOF_[\w-]+)\n[\s\S]*actions\/runs\/42\n\1\n$/,
      );
    } finally {
      rmSync(directory, { force: true, recursive: true });
    }
  });
});
