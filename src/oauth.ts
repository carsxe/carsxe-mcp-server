import { createHash } from "node:crypto";
import type http from "node:http";
import { URL_SOURCES } from "./utils/carsxeApi.js";

/**
 * OAuth 2.1 surface for the hosted MCP server (GCP Cloud Run deployment).
 *
 * Public discovery and /oauth/* endpoints are served here. Authorization-server
 * logic lives in the CarsXE web app. Incoming mcp_at_* bearer tokens are
 * resolved to an API key using MCP_OAUTH_INTERNAL_SECRET from the environment,
 * with a short in-memory cache.
 */

const ISSUER = (process.env.OAUTH_ISSUER ?? "https://mcp.carsxe.com").replace(
	/\/$/,
	"",
);
const WEB_BASE = (
	process.env.OAUTH_WEB_BASE ?? "https://api.carsxe.com"
).replace(/\/$/, "");

const CORS_HEADERS: Record<string, string> = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "GET, POST, OPTIONS",
	"Access-Control-Allow-Headers":
		"Content-Type, Authorization, mcp-protocol-version",
	"Access-Control-Max-Age": "86400",
};

function sendJson(
	res: http.ServerResponse,
	status: number,
	body: unknown,
): void {
	res.writeHead(status, {
		"Content-Type": "application/json",
		"Cache-Control": "no-store",
		...CORS_HEADERS,
	});
	res.end(JSON.stringify(body));
}

function authorizationServerMetadata() {
	return {
		issuer: ISSUER,
		authorization_endpoint: `${ISSUER}/oauth/authorize`,
		token_endpoint: `${ISSUER}/oauth/token`,
		registration_endpoint: `${ISSUER}/oauth/register`,
		response_types_supported: ["code"],
		grant_types_supported: ["authorization_code", "refresh_token"],
		code_challenge_methods_supported: ["S256"],
		token_endpoint_auth_methods_supported: ["none"],
		scopes_supported: ["mcp"],
	};
}

/**
 * `?source=<allowlisted>` from an MCP or PRM URL, else "". Antigravity (like
 * RFC 9728 Â§3.3) requires the PRM `resource` to equal the configured MCP URL
 * exactly, so a tagged URL such as /mcp?source=antigravity must get a PRM whose
 * resource keeps that query (same pattern as mcp.sentry.dev/mcp?utm_source=).
 */
function sourceQuery(url?: URL): string {
	const raw = url?.searchParams.get("source")?.trim().toLowerCase() ?? "";
	return (URL_SOURCES as readonly string[]).includes(raw) ? `?source=${raw}` : "";
}

/** RFC 8707 resource for this request: `${ISSUER}/mcp` plus any allowlisted `?source=`. */
export function resourceFor(url?: URL): string {
	return `${ISSUER}/mcp${sourceQuery(url)}`;
}

function protectedResourceMetadata(url?: URL) {
	return {
		resource: resourceFor(url),
		authorization_servers: [ISSUER],
		bearer_methods_supported: ["header"],
		scopes_supported: ["mcp"],
	};
}

function readBody(req: http.IncomingMessage): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		const chunks: Buffer[] = [];
		let size = 0;
		req.on("data", (chunk: Buffer) => {
			size += chunk.length;
			if (size > 64 * 1024) {
				reject(new Error("Request body too large"));
				req.destroy();
				return;
			}
			chunks.push(chunk);
		});
		req.on("end", () => resolve(Buffer.concat(chunks)));
		req.on("error", reject);
	});
}

/** Forwards register/token requests to the web app, preserving status + body. */
async function proxyToWeb(
	req: http.IncomingMessage,
	res: http.ServerResponse,
	targetPath: string,
): Promise<void> {
	let body: Buffer;
	try {
		body = await readBody(req);
	} catch {
		sendJson(res, 400, {
			error: "invalid_request",
			error_description: "Request body too large",
		});
		return;
	}

	try {
		const upstream = await fetch(`${WEB_BASE}${targetPath}`, {
			method: "POST",
			headers: {
				"Content-Type": req.headers["content-type"] ?? "application/json",
				// Preserve the caller's IP so the web app's rate limiting keys on
				// the real client rather than this proxy.
				"X-Forwarded-For":
					(Array.isArray(req.headers["x-forwarded-for"])
						? req.headers["x-forwarded-for"][0]
						: req.headers["x-forwarded-for"]) ??
					req.socket.remoteAddress ??
					"unknown",
			},
			body: new Uint8Array(body),
		});
		const text = await upstream.text();
		res.writeHead(upstream.status, {
			"Content-Type":
				upstream.headers.get("content-type") ?? "application/json",
			"Cache-Control": "no-store",
			...CORS_HEADERS,
		});
		res.end(text);
	} catch (error) {
		console.error(`OAuth proxy to ${targetPath} failed:`, error);
		sendJson(res, 502, {
			error: "temporarily_unavailable",
			error_description: "Authorization service is unavailable",
		});
	}
}

/**
 * Handles OAuth discovery and endpoint routes. Returns true when the
 * request was an OAuth route (response already sent), false otherwise.
 */
export async function handleOAuthRequest(
	req: http.IncomingMessage,
	res: http.ServerResponse,
	url: URL,
): Promise<boolean> {
	const path = url.pathname;

	// RFC 8414 discovery. Claude.ai may request the path-inserted variant
	// (".../oauth-authorization-server/mcp") for a server URL with a path.
	const isAuthServerMeta =
		path === "/.well-known/oauth-authorization-server" ||
		path === "/.well-known/oauth-authorization-server/mcp";
	const isResourceMeta =
		path === "/.well-known/oauth-protected-resource" ||
		path === "/.well-known/oauth-protected-resource/mcp";
	const isOauthPath =
		path === "/oauth/register" ||
		path === "/oauth/token" ||
		path === "/oauth/authorize";

	if (!isAuthServerMeta && !isResourceMeta && !isOauthPath) return false;

	if (req.method === "OPTIONS") {
		res.writeHead(204, CORS_HEADERS);
		res.end();
		return true;
	}

	if (isAuthServerMeta) {
		sendJson(res, 200, authorizationServerMetadata());
		return true;
	}
	if (isResourceMeta) {
		sendJson(res, 200, protectedResourceMetadata(url));
		return true;
	}

	if (path === "/oauth/authorize") {
		if (req.method !== "GET") {
			sendJson(res, 405, {
				error: "invalid_request",
				error_description: "Use GET",
			});
			return true;
		}
		// The consent page re-validates every parameter server-side.
		res.writeHead(302, {
			Location: `${WEB_BASE}/mcp-auth${url.search}`,
			"Cache-Control": "no-store",
		});
		res.end();
		return true;
	}

	if (req.method !== "POST") {
		sendJson(res, 405, {
			error: "invalid_request",
			error_description: "Use POST",
		});
		return true;
	}
	if (path === "/oauth/register") {
		await proxyToWeb(req, res, "/api/auth/mcp/register");
		return true;
	}
	await proxyToWeb(req, res, "/api/auth/mcp/token");
	return true;
}

// Introspection results cached briefly so steady-state MCP traffic does not
// hit the web app on every request. Keyed by token hash — never the token.
interface CachedIntrospection {
	apiKey: string | null;
	audience: string | null;
	clientName: string | null;
	cachedAt: number;
}
const introspectionCache = new Map<string, CachedIntrospection>();
const INTROSPECTION_CACHE_TTL_MS = 60 * 1000;

export function isOAuthAccessToken(token: string): boolean {
	return token.startsWith("mcp_at_");
}

export interface ResolvedOAuthToken {
	apiKey: string;
	/** RFC 8707 resource stored on the token, when introspection returns `aud`. */
	audience: string | null;
	/** OAuth client's registered name (e.g. "Claude"), when introspection returns `client_name`. */
	clientName: string | null;
}

/**
 * Origin + path only: drops any query, fragment, and trailing slashes, so
 * `https://mcp.carsxe.com/mcp/?source=kilo` matches the resource.
 */
export function normalizeAudience(
	audience: string | null | undefined,
): string | null {
	if (!audience) return null;
	return audience.trim().split(/[?#]/)[0].replace(/\/+$/, "");
}

/**
 * `null` accepts a token with no audience. `false` rejects a present `aud`
 * that is not this server's resource. A string is the audience to keep.
 */
function selectAudience(aud: string | string[] | null): string | null | false {
	const expected = normalizeAudience(`${ISSUER}/mcp`);
	if (Array.isArray(aud)) {
		for (const value of aud) {
			if (normalizeAudience(value) === expected) return value;
		}
		return false;
	}
	if (typeof aud !== "string") return null;
	const normalized = normalizeAudience(aud);
	if (!normalized) return null;
	return normalized === expected ? aud : false;
}

function readAudience(aud: unknown): string | string[] | null {
	if (typeof aud === "string") {
		const trimmed = aud.trim();
		return trimmed ? trimmed : null;
	}
	if (Array.isArray(aud)) {
		return aud
			.filter((entry): entry is string => typeof entry === "string")
			.map((entry) => entry.trim());
	}
	// Present, but not a string or array: not this resource.
	if (aud != null) return [];
	return null;
}

/** Reads `api_key`, `aud`, and `client_name`. `aud` may be a string or an array; older responses omit `aud` and `client_name`. */
export function readIntrospectionBody(data: unknown): {
	apiKey: string | null;
	audience: string | string[] | null;
	clientName: string | null;
} {
	if (!data || typeof data !== "object") {
		return { apiKey: null, audience: null, clientName: null };
	}
	const record = data as Record<string, unknown>;
	const apiKey =
		record.active === true &&
		typeof record.api_key === "string" &&
		record.api_key.trim()
			? record.api_key.trim()
			: null;
	const clientName =
		typeof record.client_name === "string" && record.client_name.trim()
			? record.client_name.trim()
			: null;
	return { apiKey, audience: readAudience(record.aud), clientName };
}

/**
 * Resolves an OAuth access token to the user's CarsXE API key, or null if
 * the token is invalid, expired, revoked, or issued for a different audience.
 * Tokens with no `aud` are still accepted.
 */
export async function resolveAccessToken(
	token: string,
): Promise<ResolvedOAuthToken | null> {
	const secret = process.env.MCP_OAUTH_INTERNAL_SECRET ?? "";
	if (!secret) {
		console.error(
			"MCP_OAUTH_INTERNAL_SECRET is not set; rejecting OAuth bearer token",
		);
		return null;
	}

	const cacheKey = createHash("sha256").update(token).digest("hex");
	const cached = introspectionCache.get(cacheKey);
	if (cached && Date.now() - cached.cachedAt < INTROSPECTION_CACHE_TTL_MS) {
		return cached.apiKey
			? {
					apiKey: cached.apiKey,
					audience: cached.audience,
					clientName: cached.clientName,
				}
			: null;
	}

	try {
		const res = await fetch(`${WEB_BASE}/api/auth/mcp/introspect`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"X-Internal-Secret": secret,
			},
			body: JSON.stringify({ token }),
		});
		if (!res.ok) return null; // don't cache transient upstream failures
		const { apiKey, audience, clientName } = readIntrospectionBody(
			await res.json(),
		);
		const selected = selectAudience(audience);
		if (selected === false && apiKey) {
			console.warn(
				`Rejecting OAuth access token: aud ${JSON.stringify(audience)} is not ${ISSUER}/mcp`,
			);
		}
		introspectionCache.set(cacheKey, {
			apiKey: selected === false ? null : apiKey,
			audience: selected === false ? null : selected,
			clientName,
			cachedAt: Date.now(),
		});
		if (introspectionCache.size > 10_000) {
			for (const [key, value] of introspectionCache) {
				if (Date.now() - value.cachedAt >= INTROSPECTION_CACHE_TTL_MS) {
					introspectionCache.delete(key);
				}
			}
		}
		return selected !== false && apiKey
			? { apiKey, audience: selected, clientName }
			: null;
	} catch (error) {
		console.error("Token introspection failed:", error);
		return null;
	}
}

/**
 * 401 challenge per the MCP authorization spec — the WWW-Authenticate
 * header pointing at the protected-resource metadata is what triggers
 * OAuth-capable clients (Claude.ai) to start the flow.
 */
export function sendUnauthorized(
	res: http.ServerResponse,
	description: string,
	url?: URL,
	tokenPresented = false,
): void {
	// RFC 9728 Â§3.1 path-inserted PRM URL, keeping an allowlisted ?source= so
	// the PRM resource matches the exact MCP URL the client was configured with.
	const resourceMetadata = `${ISSUER}/.well-known/oauth-protected-resource/mcp${sourceQuery(url)}`;
	// RFC 6750 Â§3.1: omit `error` when the request carried no credentials.
	const error = tokenPresented ? ', error="invalid_token"' : "";
	res.writeHead(401, {
		"Content-Type": "application/json",
		"WWW-Authenticate": `Bearer realm="CarsXE MCP", resource_metadata="${resourceMetadata}", scope="mcp"${error}, error_description="${description}"`,
		...CORS_HEADERS,
	});
	res.end(
		JSON.stringify({ error: "unauthorized", error_description: description }),
	);
}
