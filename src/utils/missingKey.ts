/** Tool result for a call without an API key. */
export function missingKey() {
  return {
    content: [
      {
        type: "text" as const,
        text: "❌ API key not provided. Please ensure X-API-Key header is set.",
      },
    ],
  };
}
