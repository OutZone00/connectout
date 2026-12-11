#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

exec 9>"$ROOT_DIR/.connectout-phone.lock"
if ! flock -n 9; then
  echo "ConnectOut phone mode is already running. Stop the existing npm run phone process before starting another." >&2
  exit 1
fi

ENV_FILE="$ROOT_DIR/.env"
LOCAL_ENV_FILE="$ROOT_DIR/.env.local"
SERVER_LOG="$ROOT_DIR/.connectout-server.log"
TUNNEL_LOG="$ROOT_DIR/.cloudflared.log"
SERVER_PID=""
TUNNEL_PID=""
APP_MODE="local"
COMPOSE=()

read_setting() {
  local name="$1"
  local file="$2"
  if [[ -f "$file" ]]; then
    sed -nE "s/^[[:space:]]*${name}[[:space:]]*=[[:space:]]*([^[:space:]#]*).*$/\\1/p" "$file" | tail -n 1
  fi
}

update_setting() {
  local file="$1"
  local name="$2"
  local value="$3"
  local temporary
  temporary="$(mktemp "${file}.XXXXXX")"
  if [[ -f "$file" ]]; then
    awk -v key="$name" '$0 !~ "^[[:space:]]*" key "[[:space:]]*=" { print }' "$file" > "$temporary"
  fi
  printf '%s=%s\n' "$name" "$value" >> "$temporary"
  mv "$temporary" "$file"
}

PORT="${PORT:-$(read_setting PORT "$LOCAL_ENV_FILE")}"
PORT="${PORT:-$(read_setting PORT "$ENV_FILE")}"
PORT="${PORT:-4173}"
HOST="${HOST:-0.0.0.0}"
TUNNEL_TARGET_HOST="${TUNNEL_TARGET_HOST:-0.0.0.0}"

if [[ ! "$PORT" =~ ^[0-9]+$ ]] || (( PORT < 1 || PORT > 65535 )); then
  echo "PORT must be an integer between 1 and 65535." >&2
  exit 1
fi

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing .env. Create it from the supplied template first:" >&2
  echo "  cp .env.example .env" >&2
  exit 1
fi

ensure_cloudflared() {
  if command -v cloudflared >/dev/null 2>&1; then
    return
  fi

  local architecture binary_dir download_url temporary_binary
  binary_dir="$HOME/.local/bin"
  if [[ -x "$binary_dir/cloudflared" ]]; then
    PATH="$binary_dir:$PATH"
    export PATH
    return
  fi

  case "$(uname -m)" in
    x86_64) architecture="amd64" ;;
    aarch64|arm64) architecture="arm64" ;;
    *)
      echo "Unsupported CPU architecture for automatic cloudflared install: $(uname -m)" >&2
      exit 1
      ;;
  esac

  mkdir -p "$binary_dir"
  temporary_binary="$binary_dir/cloudflared.tmp"
  download_url="https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${architecture}"
  echo "Installing the official cloudflared binary to $binary_dir"
  curl --fail --location --silent --show-error "$download_url" --output "$temporary_binary"
  chmod 0755 "$temporary_binary"
  mv "$temporary_binary" "$binary_dir/cloudflared"
  PATH="$binary_dir:$PATH"
  export PATH
}

detect_compose() {
  if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
    COMPOSE=(docker compose)
  elif command -v podman >/dev/null 2>&1 && podman compose version >/dev/null 2>&1; then
    COMPOSE=(podman compose)
  fi
}

start_app() {
  if [[ "$APP_MODE" == "compose" ]]; then
    "${COMPOSE[@]}" up -d --build postgres redis app
    return
  fi

  npm run build
  PUBLIC_BASE_URL="" HOST="$HOST" PORT="$PORT" node dist-server/server/index.js >"$SERVER_LOG" 2>&1 &
  SERVER_PID=$!
}

restart_app_with_url() {
  local url="$1"
  update_setting "$ENV_FILE" PUBLIC_BASE_URL "$url"
  update_setting "$LOCAL_ENV_FILE" PUBLIC_BASE_URL "$url"
  export PUBLIC_BASE_URL="$url"

  if [[ "$APP_MODE" == "compose" ]]; then
    "${COMPOSE[@]}" up -d --no-deps --force-recreate app
  else
    stop_server
    PUBLIC_BASE_URL="$url" HOST="$HOST" PORT="$PORT" node dist-server/server/index.js >"$SERVER_LOG" 2>&1 &
    SERVER_PID=$!
  fi

  for _ in $(seq 1 60); do
    if [[ "$APP_MODE" == "local" ]] && ! kill -0 "$SERVER_PID" 2>/dev/null; then
      cat "$SERVER_LOG" >&2
      echo "The ConnectOut server exited after receiving the public URL." >&2
      exit 1
    fi
    if curl --fail --silent --show-error "http://${TUNNEL_TARGET_HOST}:${PORT}/health" >/dev/null 2>&1; then
      return
    fi
    sleep 0.5
  done

  if command -v firewall-cmd >/dev/null 2>&1 && firewall-cmd --state >/dev/null 2>&1; then
    echo "The app did not become reachable through its local tunnel target." >&2
    echo "If you are intentionally testing over the LAN instead of this tunnel, Fedora can open the port with:" >&2
    echo "  sudo firewall-cmd --add-port=${PORT}/tcp" >&2
  fi
  echo "ConnectOut did not become healthy. See $SERVER_LOG." >&2
  exit 1
}

stop_server() {
  if [[ -n "$SERVER_PID" ]] && kill -0 "$SERVER_PID" 2>/dev/null; then
    kill "$SERVER_PID"
    wait "$SERVER_PID" 2>/dev/null || true
  fi
  SERVER_PID=""
}

stop_tunnel() {
  if [[ -n "$TUNNEL_PID" ]] && kill -0 "$TUNNEL_PID" 2>/dev/null; then
    kill "$TUNNEL_PID"
    wait "$TUNNEL_PID" 2>/dev/null || true
  fi
  TUNNEL_PID=""
}

hostname_resolves() {
  local response
  if getent ahosts "$1" >/dev/null 2>&1; then
    return 0
  fi

  response="$(curl --fail --silent --show-error --max-time 5 \
    --header 'accept: application/dns-json' \
    "https://cloudflare-dns.com/dns-query?name=$1&type=A" 2>/dev/null || true)"
  if [[ -z "$response" ]]; then
    return 1
  fi
  printf '%s' "$response" | node --input-type=module -e '
    let input = "";
    for await (const chunk of process.stdin) input += chunk;
    try {
      const answer = JSON.parse(input);
      process.exit(answer.Status === 0 && answer.Answer?.some((record) => record.type === 1) ? 0 : 1);
    } catch {
      process.exit(1);
    }
  '
}

check_public_health() {
  local url="$1"
  if ((SYSTEM_DNS_READY == 1)); then
    curl --fail --silent --show-error --retry 10 --retry-connrefused --retry-delay 1 \
      "${url}/health" >/dev/null
  else
    curl --doh-url "https://cloudflare-dns.com/dns-query" \
      --fail --silent --show-error --retry 10 --retry-connrefused --retry-delay 1 \
      "${url}/health" >/dev/null
  fi
}

cleanup() {
  stop_tunnel
  stop_server
  if [[ "$APP_MODE" == "compose" ]]; then
    "${COMPOSE[@]}" stop app >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

ensure_cloudflared
detect_compose
if ((${#COMPOSE[@]})); then
  APP_MODE="compose"
else
  echo "Docker Compose or Podman Compose was not found; starting the Node server directly."
  echo "Direct mode needs reachable DATABASE_URL and REDIS_URL values in .env or .env.local."
fi

if [[ "$APP_MODE" == "local" ]] && curl --fail --silent --show-error \
  "http://${TUNNEL_TARGET_HOST}:${PORT}/health" >/dev/null 2>&1; then
  echo "A ConnectOut server is already responding on port $PORT. Stop the existing app before starting phone mode." >&2
  exit 1
fi

start_app
echo "Waiting for the real ConnectOut server..."
ready=0
for _ in $(seq 1 60); do
  if [[ "$APP_MODE" == "local" ]] && ! kill -0 "$SERVER_PID" 2>/dev/null; then
    cat "$SERVER_LOG" >&2
    echo "The ConnectOut server exited before becoming healthy." >&2
    exit 1
  fi
  if curl --fail --silent --show-error "http://${TUNNEL_TARGET_HOST}:${PORT}/health" >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 0.5
done
if ((ready == 0)); then
  echo "The ConnectOut server did not become healthy. Check the database, Redis and $SERVER_LOG." >&2
  exit 1
fi

start_tunnel() {
  : > "$TUNNEL_LOG"
  cloudflared tunnel --no-autoupdate --url "http://${TUNNEL_TARGET_HOST}:${PORT}" --logfile "$TUNNEL_LOG" &
  TUNNEL_PID=$!
}

while true; do
  echo "Starting Cloudflare Quick Tunnel..."
  start_tunnel
  PUBLIC_URL=""
  for _ in $(seq 1 100); do
    if ! kill -0 "$TUNNEL_PID" 2>/dev/null; then
      break
    fi
    PUBLIC_URL="$(sed -nE 's#.*(https://[a-zA-Z0-9-]+\.trycloudflare\.com).*#\1#p' "$TUNNEL_LOG" 2>/dev/null | head -n 1 || true)"
    if [[ -n "$PUBLIC_URL" ]]; then
      break
    fi
    sleep 0.5
  done

  if [[ -z "$PUBLIC_URL" ]]; then
    cat "$TUNNEL_LOG" >&2
    echo "Cloudflare did not provide a Quick Tunnel URL. Retrying shortly..." >&2
    stop_tunnel
    sleep 3
    continue
  fi

  HOSTNAME="${PUBLIC_URL#https://}"
  DNS_READY=0
  SYSTEM_DNS_READY=0
  for _ in $(seq 1 90); do
    if getent ahosts "$HOSTNAME" >/dev/null 2>&1; then
      DNS_READY=1
      SYSTEM_DNS_READY=1
      break
    fi
    if hostname_resolves "$HOSTNAME"; then
      DNS_READY=1
      break
    fi
    if ! kill -0 "$TUNNEL_PID" 2>/dev/null; then
      break
    fi
    sleep 1
  done
  if ((DNS_READY == 0)); then
    echo "The new tunnel hostname $HOSTNAME did not resolve through system DNS or Cloudflare DNS." >&2
    echo "This can be DNS propagation or a network resolver issue; requesting a fresh temporary hostname." >&2
    stop_tunnel
    sleep 3
    continue
  fi
  if ((SYSTEM_DNS_READY == 0)); then
    echo "The system resolver cannot resolve $HOSTNAME, but Cloudflare DNS confirms its public record."
    echo "Keeping the Cloudflare tunnel; checking it through DNS-over-HTTPS. The phone must use a network that can resolve this public hostname."
  fi

  if ! check_public_health "$PUBLIC_URL"; then
    echo "The tunnel hostname resolves publicly, but its health check did not succeed. See $TUNNEL_LOG; retrying." >&2
    stop_tunnel
    sleep 3
    continue
  fi

  restart_app_with_url "$PUBLIC_URL"
  echo
  echo "ConnectOut pairing server is available at:"
  echo "  $PUBLIC_URL"
  echo
  echo "Scan this QR code or open the companion page on your phone:"
  node "$ROOT_DIR/scripts/print-qr.mjs" "$PUBLIC_URL/companion"
  echo
  echo "This Quick Tunnel URL is temporary and changes on a later run."
  echo "Logs: $SERVER_LOG and $TUNNEL_LOG"
  echo "Press Ctrl+C to stop the server and tunnel."

  wait "$TUNNEL_PID" || true
  TUNNEL_PID=""
  echo "The tunnel stopped. Restarting it with a new temporary URL..." >&2
  sleep 2
done
