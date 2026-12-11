const configuredBaseUrl = import.meta.env.PUBLIC_BASE_URL.trim();

export const runtimeConfig = {
  publicBaseUrl: configuredBaseUrl,
  apiUrl: import.meta.env.API_URL.trim() || "/api",
  wsUrl: import.meta.env.WS_URL.trim(),
};

export function getCompanionUrl(): string | null {
  if (!runtimeConfig.publicBaseUrl) return null;
  return new URL("/companion", runtimeConfig.publicBaseUrl).toString();
}

export function getWebSocketUrl(): string {
  if (runtimeConfig.wsUrl) {
    const url = new URL(runtimeConfig.wsUrl, window.location.origin);
    if (url.protocol === "https:") url.protocol = "wss:";
    if (url.protocol === "http:") url.protocol = "ws:";
    return url.toString();
  }

  const url = new URL("/ws", window.location.href);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}
