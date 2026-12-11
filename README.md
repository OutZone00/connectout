# ConnectOut

ConnectOut currently implements real browser-to-browser device pairing. The desktop dashboard creates a short-lived QR/code; the phone companion claims it, both screens compare a P-256 public-key fingerprint, and the desktop approves or revokes the device.

Clipboard, files, remote control, phone notifications, calls, WebRTC and push are **not implemented**. They are marked “Coming soon” in the UI and tracked in [`docs/STATUS.md`](./docs/STATUS.md). The current pairing milestone does not provide end-to-end encryption for device data.

## Run locally

Requirements: Node.js 22+, npm and Docker Compose.

```bash
npm ci
cp .env.example .env
```

Set a unique `POSTGRES_PASSWORD` in `.env`, then start the app and its database services:

```bash
docker compose up -d --build
```

Open the app at `http://127.0.0.1:4173`. The server binds to `0.0.0.0` inside its container; Compose publishes the local development port only on the host loopback interface.

## GitHub Pages preview

The GitHub Pages workflow publishes a public entry point at
`https://outzone00.github.io/connectout/` after a push to `main`. Set the
repository Actions variable `CONNECTOUT_PUBLIC_ORIGIN` to the running server's
HTTPS origin to forward the Pages URL to the full app. Without that variable,
Pages can only serve a static preview; it cannot host the Fastify API,
PostgreSQL, or Redis. A temporary tunnel origin stops working when its host or
tunnel goes offline.

## Pair with a real phone

On Fedora or another Linux host:

```bash
npm run phone
```

The script builds and starts the real Fastify server, starts Cloudflare Quick Tunnel, writes its HTTPS origin into `.env` and `.env.local`, restarts the server with that origin, and prints the URL plus a terminal QR code. The app dashboard also displays a one-time pairing QR and six-digit code.

1. Keep `npm run phone` running.
2. Open the printed HTTPS URL on the desktop.
3. On the phone, scan the pairing QR or open `/companion` and enter the six-digit code.
4. Compare the fingerprint on both screens; approve on the desktop only if they match.

The Quick Tunnel hostname is temporary, public to anyone who obtains it, and changes on a later run. Press `Ctrl+C` to stop it. Do not use the temporary tunnel for sensitive information. If Fedora's firewall blocks a direct LAN test, the script prints the relevant `firewall-cmd` command; the outbound Quick Tunnel itself does not require opening an inbound port.

## Run browser tests

Install the Playwright browser once:

```bash
npx playwright install chromium
```

For a local two-browser test, set a loopback origin for the desktop contexts and recreate the app:

```bash
PUBLIC_BASE_URL=http://127.0.0.1:4173 docker compose up -d --build
E2E_BASE_URL=http://127.0.0.1:4173 E2E_EXTERNAL=true npm run test:e2e:run
```

The automated tests use separate desktop and mobile-profile browser contexts and exercise code pairing, QR-token URL claiming, fingerprint comparison, approval, live presence and device revocation.

For CI or a local host-run server with `DATABASE_URL` and `REDIS_URL` set:

```bash
npm run test:e2e
```

To run those pairing checks against a live HTTPS URL:

```bash
PUBLIC_BASE_URL=https://your-temporary-or-deployed-host npm run smoke
```

## Phone PWA notes

The `/companion` route has a web manifest, cached offline shell and a user-initiated camera QR scanner. Camera access requires HTTPS (or a browser-trusted local origin). On iOS, install from Safari's Share menu; iOS limits background execution and APIs. Real iPhone installation and scanning have not yet been verified.

## Architecture and support

- One Fastify process serves the built React frontend, REST API, health endpoint and WebSocket endpoint on one origin.
- PostgreSQL stores anonymous browser sessions, paired devices and pairing metadata; Redis stores short-lived codes/tokens and presence.
- See [`docs/STATUS.md`](./docs/STATUS.md), [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md), [`docs/PROTOCOL.md`](./docs/PROTOCOL.md), and [`docs/SUPPORT_MATRIX.md`](./docs/SUPPORT_MATRIX.md) for what is implemented versus planned.
