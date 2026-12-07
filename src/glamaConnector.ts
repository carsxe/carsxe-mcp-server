/**
 * Glama connector claim file. Public and unauthenticated on purpose:
 * Glama fetches it to verify ownership of this MCP connector.
 */

export const GLAMA_CONNECTOR_PATHS = ["/mcp/.well-known/glama.json", "/.well-known/glama.json"];

export const GLAMA_CONNECTOR_CLAIM = {
	$schema: "https://glama.ai/mcp/schemas/connector.json",
	claim: "glama_claim_M0GwyssUo6kj142Z9HTKkMkBh1ODiyLz",
};

export const GLAMA_CONNECTOR_BODY = JSON.stringify(GLAMA_CONNECTOR_CLAIM, null, 2);

/** True for a GET or HEAD request to one of the claim file paths. */
export function isGlamaConnectorRequest(method: string | undefined, pathname: string): boolean {
	return (method === "GET" || method === "HEAD") && GLAMA_CONNECTOR_PATHS.includes(pathname);
}

/** Cloudflare Worker: returns the claim file response, or null if the request is not for it. */
export function glamaConnectorResponse(request: Request): Response | null {
	if (!isGlamaConnectorRequest(request.method, new URL(request.url).pathname)) return null;
	return new Response(request.method === "HEAD" ? null : GLAMA_CONNECTOR_BODY, {
		headers: { "Content-Type": "application/json" },
	});
}
