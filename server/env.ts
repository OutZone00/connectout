import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} must be set.`);
  return value;
}

function publicOrigin(): string {
  const value = process.env.PUBLIC_BASE_URL?.trim();
  if (!value) return "";

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("PUBLIC_BASE_URL must be a valid absolute URL.");
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error("PUBLIC_BASE_URL must not contain credentials, query parameters, or a fragment.");
  }
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
    throw new Error("PUBLIC_BASE_URL must use HTTPS in production.");
  }
  return url.origin;
}

function portValue(): number {
  const value = Number(process.env.PORT?.trim() || "4173");
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }
  return value;
}

export const config = {
  host: process.env.HOST?.trim() || "0.0.0.0",
  port: portValue(),
  publicBaseUrl: publicOrigin(),
  databaseUrl: required("DATABASE_URL"),
  redisUrl: required("REDIS_URL"),
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  pairingTtlSeconds: Number(process.env.PAIRING_TTL_SECONDS ?? "180"),
  sessionTtlDays: Number(process.env.SESSION_TTL_DAYS ?? "30"),
};
