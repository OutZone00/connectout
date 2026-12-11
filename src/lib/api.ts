import { getWebSocketUrl, runtimeConfig } from "./runtime-config";

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = runtimeConfig.apiUrl.startsWith("http")
    ? new URL(path, runtimeConfig.apiUrl).toString()
    : `${runtimeConfig.apiUrl.replace(/\/$/, "")}${path}`;
  const response = await fetch(url, {
    ...init,
    credentials: "same-origin",
    headers: {
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...init.headers,
    },
  });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}.`;
    try {
      const body = await response.json() as { error?: string };
      if (body.error) message = body.error;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
    throw new Error(message);
  }

  const text = await response.text();
  return text ? JSON.parse(text) as T : undefined as T;
}

export interface ServerEvent {
  type: string;
  [key: string]: unknown;
}

export type SocketState = "connecting" | "connected" | "disconnected" | "error";

export function connectDeviceSocket(
  deviceId: string,
  onEvent: (event: ServerEvent) => void,
  onState: (state: SocketState) => void,
): () => void {
  let socket: WebSocket | null = null;
  let reconnectTimer = 0;
  let heartbeatTimer = 0;
  let retryCount = 0;
  let closed = false;

  const connect = () => {
    if (closed) return;
    onState(retryCount ? "connecting" : "connecting");
    const url = new URL(getWebSocketUrl());
    url.searchParams.set("deviceId", deviceId);
    socket = new WebSocket(url);

    socket.addEventListener("open", () => {
      retryCount = 0;
      onState("connected");
      heartbeatTimer = window.setInterval(() => {
        if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "ping" }));
      }, 10_000);
    });
    socket.addEventListener("message", (message) => {
      try {
        const event = JSON.parse(String(message.data)) as ServerEvent;
        if (event.type === "devices.updated") {
          window.dispatchEvent(new CustomEvent("connectout:devices-updated"));
        }
        onEvent(event);
      } catch (error) {
        console.error("Could not parse a server WebSocket event.", error);
        onState("error");
      }
    });
    socket.addEventListener("error", () => onState("error"));
    socket.addEventListener("close", (event) => {
      window.clearInterval(heartbeatTimer);
      onState("disconnected");
      if (closed || event.code === 1008) return;
      const delay = Math.min(30_000, 500 * (2 ** retryCount)) + Math.floor(Math.random() * 300);
      retryCount += 1;
      reconnectTimer = window.setTimeout(connect, delay);
    });
  };

  connect();
  return () => {
    closed = true;
    window.clearTimeout(reconnectTimer);
    window.clearInterval(heartbeatTimer);
    socket?.close(1000, "Client closed connection.");
  };
}

export function createDeviceId(storageKey: string): string {
  const saved = localStorage.getItem(storageKey);
  if (saved) return saved;

  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  localStorage.setItem(storageKey, id);
  return id;
}

interface IdentityRecord {
  publicKey: string;
  keyPair: CryptoKeyPair;
}

function openIdentityDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("connectout-device-identities", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("identities");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open the local identity store."));
    request.onblocked = () => reject(new Error("The local identity store is blocked by another browser tab."));
  });
}

async function readIdentity(database: IDBDatabase, storageKey: string): Promise<IdentityRecord | undefined> {
  return new Promise((resolve, reject) => {
    const request = database.transaction("identities", "readonly").objectStore("identities").get(storageKey);
    request.onsuccess = () => resolve(request.result as IdentityRecord | undefined);
    request.onerror = () => reject(request.error ?? new Error("Could not read the local device identity."));
  });
}

async function saveIdentity(database: IDBDatabase, storageKey: string, identity: IdentityRecord): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("identities", "readwrite");
    transaction.objectStore("identities").put(identity, storageKey);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not save the local device identity."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Saving the local device identity was aborted."));
  });
}

export async function createPublicKey(storageKey: string): Promise<string> {
  const database = await openIdentityDatabase();
  try {
    const existing = await readIdentity(database, storageKey);
    if (existing) return existing.publicKey;

    const keyPair = await crypto.subtle.generateKey(
      { name: "ECDH", namedCurve: "P-256" },
      false,
      ["deriveBits"],
    );
    const rawPublicKey = await crypto.subtle.exportKey("raw", keyPair.publicKey);
    const identity = {
      publicKey: toBase64Url(new Uint8Array(rawPublicKey)),
      keyPair,
    };
    await saveIdentity(database, storageKey, identity);
    return identity.publicKey;
  } finally {
    database.close();
  }
}

export async function fingerprintFor(first: string, second: string): Promise<string> {
  const canonical = [first, second].sort().join(":");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()
    .match(/.{1,4}/g)!
    .join(" ");
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
