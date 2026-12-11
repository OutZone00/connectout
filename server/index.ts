import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import websocket from "@fastify/websocket";
import { Redis } from "ioredis";
import { z } from "zod";
import { WebSocket } from "ws";
import { config } from "./env.js";
import { pool, runMigrations } from "./db.js";

const COOKIE_NAME = "connectout_session";
const SESSION_TTL_MS = config.sessionTtlDays * 24 * 60 * 60 * 1000;
const PRESENCE_TTL_MS = 30_000;
const redis = new Redis(config.redisUrl, { maxRetriesPerRequest: 3 });
const redisSubscriber = new Redis(config.redisUrl, { maxRetriesPerRequest: 3 });
const app = Fastify({ logger: true, bodyLimit: 1024 * 1024 });
const isVercel = process.env.VERCEL === "1";
const eventChannelPrefix = "connectout:user:";
const socketsByUser = new Map<string, Set<WebSocket>>();
const socketsByDevice = new Map<string, Set<WebSocket>>();
const pendingBackgroundTasks = new Set<Promise<void>>();

export { app };

interface Session {
  id: string;
  user_id: string;
}

interface PairingRow {
  id: string;
  user_id: string;
  host_device_id: string;
  host_session_id: string | null;
  code: string;
  token_hash: string;
  host_public_key: string;
  phone_session_id: string | null;
  phone_device_id: string | null;
  phone_name: string | null;
  phone_platform: "Android" | "iOS" | null;
  phone_public_key: string | null;
  fingerprint: string | null;
  status: "waiting" | "claimed" | "paired" | "rejected" | "expired";
  expires_at: Date;
}

const startPairingSchema = z.object({
  deviceId: z.string().uuid(),
  name: z.string().trim().min(1).max(64),
  publicKey: z.string().min(80).max(100),
});

const claimPairingSchema = z.object({
  code: z.string().optional(),
  token: z.string().optional(),
  deviceId: z.string().uuid(),
  name: z.string().trim().min(1).max(64),
  platform: z.enum(["Android", "iOS"]),
  publicKey: z.string().min(80).max(100),
}).refine((value) => Boolean(value.code || value.token), "Enter a pairing code or scan the pairing QR.");

const approvePairingSchema = z.object({
  fingerprint: z.string().min(1).max(128),
  name: z.string().trim().min(1).max(64).optional(),
});

const deviceIdSchema = z.string().uuid();

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function validPublicKey(value: string): boolean {
  try {
    const decoded = Buffer.from(value, "base64url");
    return decoded.length === 65 && decoded[0] === 4;
  } catch {
    return false;
  }
}

function fingerprintFor(first: string, second: string): string {
  const fingerprint = createHash("sha256")
    .update([first, second].sort().join(":"))
    .digest("hex")
    .toUpperCase();
  return fingerprint.match(/.{1,4}/g)?.join(" ") ?? fingerprint;
}

function pairingUrl(token: string): string {
  if (!config.publicBaseUrl) {
    throw new Error("PUBLIC_BASE_URL is required before pairing can be started.");
  }
  const url = new URL("/companion", config.publicBaseUrl);
  url.hash = new URLSearchParams({ pair: token }).toString();
  return url.toString();
}

async function findSession(request: FastifyRequest): Promise<Session | null> {
  const token = request.cookies[COOKIE_NAME];
  if (!token) return null;

  const result = await pool.query<Session>(
    `SELECT id, user_id
     FROM sessions
     WHERE token_hash = $1 AND expires_at > NOW()`,
    [hash(token)],
  );
  return result.rows[0] ?? null;
}

async function requireSession(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<Session | null> {
  const session = await findSession(request);
  if (!session) {
    await reply.code(401).send({ error: "A browser session is required. Reload the page to create one." });
    return null;
  }
  return session;
}

function setSessionCookie(reply: FastifyReply, token: string): void {
  reply.setCookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: config.publicBaseUrl.startsWith("https:"),
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

function trackBackgroundTask(task: Promise<unknown>, onError: (error: unknown) => void): void {
  let tracked: Promise<void>;
  tracked = task
    .then(() => undefined)
    .catch(onError)
    .finally(() => pendingBackgroundTasks.delete(tracked));
  pendingBackgroundTasks.add(tracked);
}

function broadcast(userId: string, message: Record<string, unknown>): void {
  trackBackgroundTask(
    redis.publish(`${eventChannelPrefix}${userId}`, JSON.stringify(message)),
    (error) => app.log.error({ err: error, userId }, "WebSocket event publish failed"),
  );
}

function dispatchUserEvent(userId: string, message: Record<string, unknown>): void {
  if (message.type === "device.revoked" && typeof message.deviceId === "string") {
    for (const socket of socketsByDevice.get(message.deviceId) ?? []) {
      socket.close(1008, "Device was revoked.");
    }
  }
  const sockets = socketsByUser.get(userId);
  if (!sockets) return;
  const payload = JSON.stringify(message);
  for (const socket of sockets) {
    if (socket.readyState === WebSocket.OPEN) socket.send(payload);
  }
}

async function updatePresence(deviceId: string, connectionId: string): Promise<void> {
  const key = `presence:device:${deviceId}`;
  const now = Date.now();
  await redis.multi()
    .zremrangebyscore(key, "-inf", now)
    .zadd(key, now + PRESENCE_TTL_MS, connectionId)
    .pexpire(key, PRESENCE_TTL_MS * 2)
    .exec();
}

async function hasPresence(deviceId: string): Promise<boolean> {
  const key = `presence:device:${deviceId}`;
  await redis.zremrangebyscore(key, "-inf", Date.now());
  return (await redis.zcard(key)) > 0;
}

function removeSocketFromMap(map: Map<string, Set<WebSocket>>, key: string, socket: WebSocket): void {
  const sockets = map.get(key);
  if (!sockets) return;
  sockets.delete(socket);
  if (sockets.size === 0) map.delete(key);
}

async function validatePairingCodeOrToken(input: z.infer<typeof claimPairingSchema>): Promise<string | null> {
  if (input.token) {
    return redis.get(`pairing:token:${input.token}`);
  }
  const code = input.code?.replace(/\s/g, "");
  if (!code || !/^\d{6}$/.test(code)) return null;
  return redis.get(`pairing:code:${code}`);
}

await app.register(cookie);
await app.register(rateLimit, { global: true, max: 120, timeWindow: "1 minute" });
await app.register(websocket);

app.addHook("preHandler", async (request, reply) => {
  if (!request.url.startsWith("/api/") || !["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) return;
  const origin = request.headers.origin;
  const expectedOrigin = `${request.protocol}://${request.headers.host}`;
  if (!origin || !new Set([expectedOrigin, config.publicBaseUrl, ...config.allowedOrigins].filter(Boolean)).has(origin)) {
    return reply.code(403).send({ error: "This request origin is not allowed." });
  }
});

async function healthCheck(_request: FastifyRequest, reply: FastifyReply) {
  try {
    await pool.query("SELECT 1");
    await redis.ping();
    return { status: "ok", database: "ok", redis: "ok" };
  } catch (error) {
    app.log.error({ err: error }, "Health check dependency failed");
    return reply.code(503).send({ status: "error", database: "unknown", redis: "unknown" });
  }
}

app.get("/health", healthCheck);
if (isVercel) app.get("/api/health", healthCheck);

app.get("/api/config", async () => ({
  publicBaseUrl: config.publicBaseUrl,
  pairingTtlSeconds: config.pairingTtlSeconds,
}));

app.get("/api/session", async (request, reply) => {
  const existing = await findSession(request);
  if (existing) return { userId: existing.user_id };

  const userId = randomUUID();
  const sessionId = randomUUID();
  const token = randomBytes(32).toString("base64url");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("INSERT INTO users(id) VALUES ($1)", [userId]);
    await client.query(
      "INSERT INTO sessions(id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)",
      [sessionId, userId, hash(token), new Date(Date.now() + SESSION_TTL_MS)],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  setSessionCookie(reply, token);
  return { userId };
});

app.get("/api/devices", async (request, reply) => {
  const session = await requireSession(request, reply);
  if (!session) return;

  const result = await pool.query(
    `SELECT id, name, platform, kind, public_key AS "publicKey", fingerprint,
            paired_at AS "pairedAt", last_seen_at AS "lastSeenAt"
     FROM devices
     WHERE user_id = $1 AND kind = 'phone' AND revoked_at IS NULL
     ORDER BY paired_at DESC`,
    [session.user_id],
  );
  const devices = await Promise.all(result.rows.map(async (device) => ({
    ...device,
    state: await hasPresence(device.id) ? "connected" : "disconnected",
  })));
  return { devices };
});

app.post("/api/pairings", async (request, reply) => {
  const session = await requireSession(request, reply);
  if (!session) return;

  const parsed = startPairingSchema.safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? "Invalid pairing request." });
  if (!validPublicKey(parsed.data.publicKey)) return reply.code(400).send({ error: "The desktop public key is invalid." });
  if (!config.publicBaseUrl) return reply.code(503).send({ error: "PUBLIC_BASE_URL is not configured; pairing is unavailable." });

  const { deviceId, name, publicKey } = parsed.data;
  const currentDevice = await pool.query<{ user_id: string }>("SELECT user_id FROM devices WHERE id = $1", [deviceId]);
  if (currentDevice.rows[0] && currentDevice.rows[0].user_id !== session.user_id) {
    return reply.code(409).send({ error: "This desktop identity belongs to another account." });
  }

  await pool.query(
    `INSERT INTO devices(id, user_id, name, platform, kind, public_key, last_seen_at)
     VALUES ($1, $2, $3, 'Desktop', 'desktop', $4, NOW())
     ON CONFLICT (id) DO UPDATE
       SET name = EXCLUDED.name, public_key = EXCLUDED.public_key,
           last_seen_at = NOW(), revoked_at = NULL, updated_at = NOW()`,
    [deviceId, session.user_id, name, publicKey],
  );

  const id = randomUUID();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + config.pairingTtlSeconds * 1000);
  let code = "";
  let codeReserved = false;
  for (let attempt = 0; attempt < 20 && !codeReserved; attempt += 1) {
    code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    codeReserved = (await redis.set(`pairing:code:${code}`, id, "EX", config.pairingTtlSeconds, "NX")) === "OK";
  }
  if (!codeReserved) return reply.code(503).send({ error: "Could not reserve a pairing code. Please retry." });
  const tokenReserved = await redis.set(`pairing:token:${token}`, id, "EX", config.pairingTtlSeconds, "NX");
  if (tokenReserved !== "OK") {
    await redis.del(`pairing:code:${code}`);
    return reply.code(503).send({ error: "Could not reserve a pairing token. Please retry." });
  }

  try {
    await pool.query(
      `INSERT INTO pairing_sessions
       (id, user_id, host_device_id, host_session_id, code, token_hash, host_public_key, status, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'waiting', $8)`,
      [id, session.user_id, deviceId, session.id, code, hash(token), publicKey, expiresAt],
    );
  } catch (error) {
    await redis.del(`pairing:code:${code}`, `pairing:token:${token}`);
    throw error;
  }

  return reply.code(201).send({
    id,
    code,
    pairingUrl: pairingUrl(token),
    expiresAt: expiresAt.toISOString(),
    ttlSeconds: config.pairingTtlSeconds,
    hostPublicKey: publicKey,
  });
});

app.post("/api/pairings/claim", {
  config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
}, async (request, reply) => {
  const session = await requireSession(request, reply);
  if (!session) return;

  const parsed = claimPairingSchema.safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? "Invalid pairing request." });
  if (!validPublicKey(parsed.data.publicKey)) return reply.code(400).send({ error: "The phone public key is invalid." });

  const pairingId = await validatePairingCodeOrToken(parsed.data);
  if (!pairingId) return reply.code(404).send({ error: "That pairing code or QR token is invalid or expired." });

  const client = await pool.connect();
  let pairing: PairingRow;
  let fingerprint: string;
  try {
    await client.query("BEGIN");
    const result = await client.query<PairingRow>(
      "SELECT * FROM pairing_sessions WHERE id = $1 FOR UPDATE",
      [pairingId],
    );
    pairing = result.rows[0];
    if (!pairing || pairing.status !== "waiting" || pairing.expires_at <= new Date()) {
      await client.query("ROLLBACK");
      return reply.code(409).send({ error: "This pairing session is no longer available. Ask the desktop to create a new code." });
    }
    if (pairing.host_session_id === session.id) {
      await client.query("ROLLBACK");
      return reply.code(400).send({ error: "Open the code on a different device or browser profile." });
    }
    fingerprint = fingerprintFor(pairing.host_public_key, parsed.data.publicKey);
    await client.query(
      `UPDATE pairing_sessions
       SET status = 'claimed', phone_session_id = $2, phone_device_id = $3,
           phone_name = $4, phone_platform = $5, phone_public_key = $6,
           fingerprint = $7, updated_at = NOW()
       WHERE id = $1`,
      [pairingId, session.id, parsed.data.deviceId, parsed.data.name, parsed.data.platform, parsed.data.publicKey, fingerprint],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  broadcast(pairing.user_id, {
    type: "pairing.claimed",
    pairingId,
    phone: { id: parsed.data.deviceId, name: parsed.data.name, platform: parsed.data.platform },
    fingerprint,
    phonePublicKey: parsed.data.publicKey,
    hostPublicKey: pairing.host_public_key,
  });
  return {
    pairingId,
    status: "claimed",
    phone: { name: parsed.data.name, platform: parsed.data.platform },
    fingerprint,
    hostPublicKey: pairing.host_public_key,
  };
});

app.get<{ Params: { pairingId: string } }>("/api/pairings/:pairingId/status", async (request, reply) => {
  const session = await requireSession(request, reply);
  if (!session) return;

  const result = await pool.query<PairingRow>(
    `SELECT * FROM pairing_sessions WHERE id = $1`,
    [request.params.pairingId],
  );
  const pairing = result.rows[0];
  if (!pairing) return reply.code(404).send({ error: "Pairing session not found." });

  const allowed = pairing.user_id === session.user_id || pairing.phone_session_id === session.id;
  if (!allowed) return reply.code(403).send({ error: "This browser is not part of that pairing session." });
  if (pairing.status === "waiting" && pairing.expires_at <= new Date()) {
    await pool.query(
      "UPDATE pairing_sessions SET status = 'expired', updated_at = NOW() WHERE id = $1 AND status = 'waiting'",
      [pairing.id],
    );
    return { id: pairing.id, status: "expired" };
  }
  return {
    id: pairing.id,
    status: pairing.status,
    expiresAt: pairing.expires_at.toISOString(),
    fingerprint: pairing.fingerprint,
    phone: pairing.phone_name && pairing.phone_platform
      ? {
          id: pairing.phone_device_id,
          name: pairing.phone_name,
          platform: pairing.phone_platform,
          publicKey: pairing.phone_public_key,
        }
      : null,
  };
});

app.post<{ Params: { pairingId: string } }>("/api/pairings/:pairingId/approve", async (request, reply) => {
  const session = await requireSession(request, reply);
  if (!session) return;

  const parsed = approvePairingSchema.safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: "Confirm the fingerprint shown on both devices." });

  const client = await pool.connect();
  let pairing: PairingRow;
  try {
    await client.query("BEGIN");
    const result = await client.query<PairingRow>(
      "SELECT * FROM pairing_sessions WHERE id = $1 FOR UPDATE",
      [request.params.pairingId],
    );
    pairing = result.rows[0];
    if (!pairing || pairing.user_id !== session.user_id) {
      await client.query("ROLLBACK");
      return reply.code(404).send({ error: "Pairing session not found." });
    }
    if (pairing.status !== "claimed" || !pairing.phone_session_id || !pairing.phone_device_id
        || !pairing.phone_name || !pairing.phone_platform || !pairing.phone_public_key || !pairing.fingerprint) {
      await client.query("ROLLBACK");
      return reply.code(409).send({ error: "A phone has not claimed this pairing session." });
    }
    if (pairing.expires_at <= new Date()) {
      await client.query(
        "UPDATE pairing_sessions SET status = 'expired', updated_at = NOW() WHERE id = $1",
        [pairing.id],
      );
      await client.query("COMMIT");
      return reply.code(410).send({ error: "The pairing code expired. Create a new code." });
    }
    if (parsed.data.fingerprint !== pairing.fingerprint) {
      await client.query("ROLLBACK");
      return reply.code(409).send({ error: "Fingerprints do not match. Do not approve this device." });
    }
    const phoneName = parsed.data.name ?? pairing.phone_name;

    const existingPhone = await client.query<{ user_id: string }>(
      "SELECT user_id FROM devices WHERE id = $1",
      [pairing.phone_device_id],
    );
    if (existingPhone.rows[0] && existingPhone.rows[0].user_id !== session.user_id) {
      await client.query("ROLLBACK");
      return reply.code(409).send({ error: "This phone identity is already registered elsewhere." });
    }
    await client.query(
      `INSERT INTO devices(id, user_id, name, platform, kind, public_key, fingerprint, paired_at, last_seen_at)
       VALUES ($1, $2, $3, $4, 'phone', $5, $6, NOW(), NOW())
       ON CONFLICT (id) DO UPDATE
         SET name = EXCLUDED.name, platform = EXCLUDED.platform,
             public_key = EXCLUDED.public_key, fingerprint = EXCLUDED.fingerprint, paired_at = NOW(),
             revoked_at = NULL, updated_at = NOW()`,
      [pairing.phone_device_id, session.user_id, phoneName, pairing.phone_platform,
        pairing.phone_public_key, pairing.fingerprint],
    );
    await client.query(
      "UPDATE sessions SET user_id = $1 WHERE id = $2",
      [session.user_id, pairing.phone_session_id],
    );
    await client.query(
      "UPDATE pairing_sessions SET status = 'paired', phone_name = $2, approved_at = NOW(), updated_at = NOW() WHERE id = $1",
      [pairing.id, phoneName],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  await redis.del(`pairing:code:${pairing.code}`);
  broadcast(session.user_id, { type: "pairing.paired", pairingId: pairing.id, fingerprint: pairing.fingerprint });
  broadcast(session.user_id, { type: "devices.updated" });
  return { status: "paired", fingerprint: pairing.fingerprint, phone: { name: parsed.data.name ?? pairing.phone_name } };
});

app.delete<{ Params: { deviceId: string } }>("/api/devices/:deviceId", async (request, reply) => {
  const session = await requireSession(request, reply);
  if (!session) return;
  if (!deviceIdSchema.safeParse(request.params.deviceId).success) {
    return reply.code(400).send({ error: "The device identifier is invalid." });
  }

  const result = await pool.query(
    `UPDATE devices
     SET revoked_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND user_id = $2 AND kind = 'phone' AND revoked_at IS NULL
     RETURNING id`,
    [request.params.deviceId, session.user_id],
  );
  if (!result.rowCount) return reply.code(404).send({ error: "Paired device not found." });
  await redis.del(`presence:device:${request.params.deviceId}`);
  broadcast(session.user_id, { type: "device.revoked", deviceId: request.params.deviceId });
  broadcast(session.user_id, { type: "devices.updated" });
  return reply.code(204).send();
});

function registerSocketRoute(path: string): void {
  app.get<{ Querystring: { deviceId?: string } }>(path, { websocket: true }, (socket, request) => {
    void (async () => {
      const origin = request.headers.origin;
      if (origin) {
        const requestOrigin = `${request.protocol}://${request.headers.host}`;
        const allowed = new Set([requestOrigin, config.publicBaseUrl, ...config.allowedOrigins].filter(Boolean));
        if (!allowed.has(origin)) {
          socket.close(1008, "Origin is not allowed.");
          return;
        }
      }
      const session = await findSession(request);
      if (!session) {
        socket.close(1008, "A browser session is required.");
        return;
      }
      const deviceId = request.query.deviceId;
      if (!deviceId || !deviceIdSchema.safeParse(deviceId).success) {
        socket.close(1008, "Register this device before connecting.");
        return;
      }
      const device = await pool.query(
        "SELECT id FROM devices WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL",
        [deviceId, session.user_id],
      );
      if (!device.rowCount) {
        socket.close(1008, "This device is not registered.");
        return;
      }

      const connectionId = randomUUID();
      const userSockets = socketsByUser.get(session.user_id) ?? new Set<WebSocket>();
      userSockets.add(socket);
      socketsByUser.set(session.user_id, userSockets);
      const deviceSockets = socketsByDevice.get(deviceId) ?? new Set<WebSocket>();
      deviceSockets.add(socket);
      socketsByDevice.set(deviceId, deviceSockets);
      await updatePresence(deviceId, connectionId);
      await pool.query("UPDATE devices SET last_seen_at = NOW() WHERE id = $1", [deviceId]);
      socket.send(JSON.stringify({ type: "ready", deviceId }));
      broadcast(session.user_id, { type: "devices.updated" });

      const heartbeat = setInterval(() => {
        void updatePresence(deviceId, connectionId).catch((error: unknown) => app.log.error({ err: error }, "Presence refresh failed"));
      }, 10_000);
      socket.on("message", (raw) => {
        try {
          const message = JSON.parse(raw.toString()) as { type?: string };
          if (message.type !== "ping") {
            socket.send(JSON.stringify({ type: "error", error: "Unsupported event." }));
            return;
          }
          void updatePresence(deviceId, connectionId).catch((error: unknown) => app.log.error({ err: error }, "Presence refresh failed"));
        } catch {
          socket.send(JSON.stringify({ type: "error", error: "Invalid WebSocket message." }));
        }
      });
      socket.on("close", () => {
        clearInterval(heartbeat);
        removeSocketFromMap(socketsByUser, session.user_id, socket);
        removeSocketFromMap(socketsByDevice, deviceId, socket);
        trackBackgroundTask(
          redis.zrem(`presence:device:${deviceId}`, connectionId)
            .then(() => broadcast(session.user_id, { type: "devices.updated" })),
          (error) => app.log.error({ err: error }, "Presence cleanup failed"),
        );
      });
      socket.on("error", (error) => app.log.error({ err: error, deviceId }, "WebSocket error"));
    })().catch((error: unknown) => {
      app.log.error({ err: error }, "WebSocket setup failed");
      socket.close(1011, "Unable to initialize the connection.");
    });
  });
}

registerSocketRoute("/ws");
if (isVercel) registerSocketRoute("/api/ws");

if (!isVercel) {
  await app.register(fastifyStatic, {
    root: resolve(process.cwd(), "dist"),
    prefix: "/",
    wildcard: false,
  });
}

app.setNotFoundHandler((request, reply) => {
  if (request.method !== "GET") return reply.code(404).send({ error: "Not found." });
  if (request.url.startsWith("/api/") || request.url === "/api" || request.url === "/ws") {
    return reply.code(404).send({ error: "Not found." });
  }
  if (isVercel) return reply.code(404).send({ error: "Not found." });
  return reply.type("text/html").sendFile("index.html");
});

const expiryTimer = isVercel ? undefined : setInterval(() => {
  void pool.query(
    `UPDATE pairing_sessions SET status = 'expired', updated_at = NOW()
     WHERE status IN ('waiting', 'claimed') AND expires_at <= NOW()`,
  ).catch((error: unknown) => app.log.error({ err: error }, "Pairing expiry cleanup failed"));
}, 30_000);

async function close(): Promise<void> {
  if (expiryTimer) clearInterval(expiryTimer);
  await app.close();
}

app.addHook("onClose", async () => {
  if (expiryTimer) clearInterval(expiryTimer);
  while (pendingBackgroundTasks.size) await Promise.all([...pendingBackgroundTasks]);
  await redis.quit();
  await redisSubscriber.quit();
  await pool.end();
});

async function initialize(): Promise<void> {
  await runMigrations();
  await redis.ping();
  redisSubscriber.on("pmessage", (pattern, channel, payload) => {
    if (!channel.startsWith(eventChannelPrefix)) return;
    const userId = channel.slice(eventChannelPrefix.length);
    try {
      dispatchUserEvent(userId, JSON.parse(payload) as Record<string, unknown>);
    } catch (error) {
      app.log.error({ err: error, pattern, channel }, "Invalid Redis WebSocket event");
    }
  });
  await redisSubscriber.psubscribe(`${eventChannelPrefix}*`);
  await app.ready();
}

async function start(): Promise<void> {
  await initialize();
  await app.listen({ host: config.host, port: config.port });
}

if (isVercel) {
  await initialize();
} else {
  process.once("SIGINT", () => { void close().then(() => process.exit(0)); });
  process.once("SIGTERM", () => { void close().then(() => process.exit(0)); });

  start().catch(async (error: unknown) => {
    app.log.error({ err: error }, "ConnectOut server failed to start");
    await close().catch((closeError: unknown) => app.log.error({ err: closeError }, "Shutdown failed"));
    process.exitCode = 1;
  });
}
