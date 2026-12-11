# ConnectOut implementation status

**Last updated:** 2026-12-11  
**Current milestone:** Pairing with Vercel deployment preparation

## Done and verified

- One Fastify process serves the built React app, REST API, health endpoint and WebSocket endpoint on the same origin.
- PostgreSQL migrations create anonymous users/sessions, paired devices and pairing sessions. Redis stores short-lived codes/tokens and device presence.
- Desktop pairing creates a six-digit code and a QR URL based on `PUBLIC_BASE_URL`. QR tokens are in the URL fragment so normal HTTP request logs do not include them.
- Phone companion accepts the six-digit code, automatically claims a QR token, creates a non-extractable P-256 identity key in IndexedDB and verifies the same fingerprint as the desktop.
- The desktop can approve only the matching fingerprint, name the phone, see the device appear/update over WebSocket and revoke it. Presence reconnects after an approved device refreshes its WebSocket.
- The phone companion has a web manifest, offline shell and `getUserMedia` QR scanner. Camera access is user-initiated.
- Non-pairing dashboard screens show “Coming soon” or explicit browser/platform limits. Seeded mock data and simulated success feeds were removed.
- `docker-compose.yml` and `Dockerfile` provide the app, PostgreSQL and Redis for local pairing development. `npm run phone` starts the built server and a temporary HTTPS Cloudflare Quick Tunnel; it retries DNS propagation and restarts the server with the generated public origin.
- Docker Compose can be configured to use a Supabase Transaction Pooler URL via `SUPABASE_DATABASE_URL`; local PostgreSQL remains the default.
- Vercel configuration now targets a Node.js function with SPA/API rewrites, Fluid Compute, a packaged Fastify WebSocket server, and Redis Pub/Sub for cross-instance device events. PostgreSQL migrations serialize with a transaction advisory lock, and the function uses a one-connection pool.

## Verification evidence

- `npm run build`: passed after adding the Vercel handler and serverless migration changes.
- Fresh two-context pairing verification: `NODE_ENV=development PUBLIC_BASE_URL=http://127.0.0.1:4174 PORT=4174 E2E_BASE_URL=http://127.0.0.1:4174 npm run test:e2e` passed 2/2 Playwright tests against the Fastify/PostgreSQL/Redis stack. Separate desktop and mobile-profile contexts completed six-digit pairing and QR-token claiming, verified matching fingerprints, approved the phone, observed live connected status, and revoked it.
- Vercel-mode local adapter check passed `/api/health`, session creation, pairing setup, WebSocket upgrade, and independent Redis presence leases for two connections to the same device. This is local adapter evidence, not a deployed Vercel test.
- Public pairing E2E through the localhost.run fallback: failed 0/2; both tests exceeded 30 seconds, and the provider logged up to 50 seconds of request throttling. The tunnel script now keeps Cloudflare when DoH confirms the hostname and checks public health through DoH instead of switching to the throttled provider. Current Cloudflare `/health` and `/api/config` both returned 200/valid configuration through DoH; this host's browser/system resolver reports `ERR_NAME_NOT_RESOLVED`, so public browser E2E and real-phone pairing remain unverified.
- No real physical phone or iOS Safari has been tested yet.
- Vercel deployment, Supabase connectivity, cross-instance Redis Pub/Sub, and WebSocket behavior on Vercel are not verified: no linked Vercel project or provider credentials are available. Follow [VERCEL.md](./VERCEL.md) to provision and deploy.
- No Supabase project is configured yet, so the application still uses local PostgreSQL. Follow [SUPABASE.md](./SUPABASE.md) to connect a project; do not claim Supabase connectivity until `/health` confirms it.

## Partial or not implemented

- The P-256 keypair is stored locally and its public key fingerprint is compared, but pairing does not yet prove private-key possession cryptographically. No paired-data channel or end-to-end encryption is implemented.
- The WebSocket currently carries pairing/presence events only. There is no clipboard, file, remote-input, audio/video or push payload transport.
- Browser sessions are anonymous, cookie-based sessions, not email/passwordless accounts. Clearing session cookies can orphan the device list.
- The PWA shell is implemented, but iOS home-screen installation and camera scanning are not verified on a real iPhone. Browser background execution is limited, especially on iOS.
- The Compose stack currently contains the app, PostgreSQL and Redis only. coturn, Caddy, permanent VPS deployment, backup automation and production operations are not part of this pairing milestone.
- `connectout.py` is a separate experimental LAN-only script; the Fastify app and `npm run phone` do not start or use it. It is not integrated or covered by tests and is not evidence that the app's clipboard, file-transfer, or remote-input features work.

## Coming soon / unsupported in this build

- Clipboard history/sync; file/photo transfer; remote input; OS desktop helper; find-phone alert/location; battery/network status.
- WebRTC calls, coturn signalling, Web Push and notification mirroring.
- Notifications, SMS/RCS, call logs, call actions and contacts from a phone browser. Android notification mirroring requires a later native Android app; iOS does not expose a public system-wide notification/SMS/call-log API.
- Email/calendar OAuth, native Android/iOS applications, desktop installers, capability negotiation, encrypted-at-rest content storage, sync queues, fuzzing, legal/release documents and third-party security review.

## Use the pairing test

1. Copy `.env.example` to `.env` and set a unique `POSTGRES_PASSWORD`.
2. Run `npm run phone` and leave it running.
3. Open the printed HTTPS URL on the desktop, then scan its pairing QR from the phone or enter the six-digit code at `/companion`.
4. Compare the fingerprint on both screens and approve on the desktop.

The Quick Tunnel hostname is temporary, public to anyone who obtains it, and changes on a later run. Do not use it for sensitive data.
