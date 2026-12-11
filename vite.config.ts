import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const repositoryName = process.env.GITHUB_REPOSITORY?.split("/")[1] || "connectout";
  const base = mode === "github-pages" ? `/${repositoryName}/` : "/";
  const host = env.HOST?.trim() || "0.0.0.0";
  const port = env.PORT?.trim() ? Number(env.PORT) : undefined;

  if (port !== undefined && (!Number.isInteger(port) || port < 1 || port > 65535)) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }

  let publicBaseUrl = "";
  if (env.PUBLIC_BASE_URL?.trim()) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(env.PUBLIC_BASE_URL.trim());
    } catch {
      throw new Error("PUBLIC_BASE_URL must be a valid HTTPS URL.");
    }
    const developmentHttp = (process.env.NODE_ENV ?? mode) !== "production" && parsedUrl.protocol === "http:";
    if ((!developmentHttp && parsedUrl.protocol !== "https:") || parsedUrl.username || parsedUrl.password) {
      throw new Error("PUBLIC_BASE_URL must use HTTPS outside development and must not contain credentials.");
    }
    publicBaseUrl = parsedUrl.origin;
  }

  const origins = new Set(
    (env.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  );
  if (publicBaseUrl) origins.add(publicBaseUrl);

  const allowedHosts = new Set(
    (env.ALLOWED_HOSTS ?? "")
      .split(",")
      .map((allowedHost) => allowedHost.trim())
      .filter(Boolean),
  );
  if (publicBaseUrl) allowedHosts.add(new URL(publicBaseUrl).hostname);

  const serverOptions = {
    host,
    ...(port === undefined ? {} : { port, strictPort: true }),
    cors: origins.size ? { origin: [...origins] } : false,
    allowedHosts: [...allowedHosts],
  };

  return {
    base,
    plugins: [react()],
    define: {
      "import.meta.env.PUBLIC_BASE_URL": JSON.stringify(publicBaseUrl),
      "import.meta.env.API_URL": JSON.stringify(env.API_URL?.trim() || ""),
      "import.meta.env.WS_URL": JSON.stringify(env.WS_URL?.trim() || ""),
    },
    server: serverOptions,
    preview: serverOptions,
  };
});
