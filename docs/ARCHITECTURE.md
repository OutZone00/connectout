# ConnectOut Phone Hub: proposed architecture

**Status: target architecture for future product slices; the browser-based pairing milestone is implemented separately and tracked in `STATUS.md`.**

## Repository baseline

The current checkout contains a Python LAN-control prototype and a React/Vite frontend with a Fastify/PostgreSQL/Redis pairing service. It does **not** contain the Rust core/daemon, Tauri shell, Android app, iOS app, relay or a production wire protocol described in the product brief. The architecture below is a target design, not a description of those modules already existing in code.

The pairing flow is a real browser-to-browser flow with automated test coverage. It is not a secure data-sync channel: mock device content was removed, and notifications, transfers, calls and end-to-end encryption must not be presented as implemented.

## Goals and non-goals

### Goals

- One paired-device product with clear, negotiated capabilities rather than platform-dependent promises.
- Desktop UI on Linux, Windows, and macOS; Android and iOS companion apps using their supported APIs.
- End-to-end protected device traffic, encrypted local caches, explicit user permissions, and no message content on the relay.
- Vertically shipped features with a working phone-to-desktop path, tests, privacy text, and truthful limitations before each release.

### Non-goals

- Connecting to private APIs or intercepting traffic of WhatsApp, Telegram, Signal, Instagram, Teams, Zoom, or other closed apps.
- Reading iOS notifications, SMS, call history, or arbitrary background clipboard contents.
- Recovering a full third-party messenger history from notification previews.
- Replacing a platform dialer or messenger, silently enabling OS permissions, or claiming unsupported behavior.

## System overview

```text
Android companion ─┐                         ┌─ Tauri 2 desktop UI
                   ├─ authenticated, E2E ───┤
iOS companion ─────┘   device sessions       └─ Rust daemon / plugin host
                           │                          ├─ SQLCipher cache + sync queue
                           │                          ├─ OS keychain adapter
                           └─ optional opaque relay ──┴─ optional STUN/TURN
```

The desktop UI is a presentation layer. The Rust daemon is the policy and data boundary: it owns identity, pairing, capability negotiation, encrypted storage, plugin grants, synchronization, OAuth token access, and OS integration. The phone apps are separate trusted endpoints with native permission flows. The optional relay forwards encrypted signaling and queued opaque frames only; it is not an application-data service.

### Desktop

- Tauri 2 shell with the current React/TypeScript UI migrated into the Tauri frontend.
- UI invokes a narrow, typed Tauri command/event API. It does not open arbitrary daemon ports or access the database directly.
- Rust daemon/core owns network sessions, platform adapters, local encrypted storage, sync and plugin policy.
- Linux, Windows and macOS adapters expose only capabilities supported by that OS. A capability is hidden or shown as unsupported rather than rendered as a non-functional control.
- Linux release targets should be selected explicitly (Wayland/X11 and portal requirements); Windows/macOS integrations must use signed, documented platform APIs.

### Android

- Kotlin/Compose companion with a user-visible foreground service while reliable background pairing is enabled.
- `NotificationListenerService` is opt-in in Android Settings. It mirrors only notifications the OS exposes and stores reply `PendingIntent`/`RemoteInput` handles locally on the phone.
- Replies are requested by an opaque notification/action reference. The phone calls `RemoteInput.addResultsToIntent`, then sends the associated `PendingIntent`; the desktop never receives or serializes a `PendingIntent`.
- SMS/RCS inbox access is a separate, optional capability requiring the default-SMS role or permitted Telephony Provider/`SmsManager` APIs and all current Play policy checks. A notification mirror is not an SMS database.
- Call control is a separate opt-in capability. Use `READ_PHONE_STATE` and `ANSWER_PHONE_CALLS` only where needed; full `InCallService` behavior can require becoming the user's default dialer. Role and Play eligibility must be verified before a release commitment.
- Screen capture uses `MediaProjection` with the OS consent flow and a foreground notification. Device control is separately gated and only implemented through APIs/policies approved for the distribution channel.

### iOS

- Swift/SwiftUI companion. It uses only supported APIs: Shortcuts/App Intents, share extension, user-selected file/photo access, foreground clipboard, and official email/calendar APIs.
- No notification listener, SMS/RCS mirror, call-log reader, call-answer API, or background clipboard polling.
- A `tel:` handoff can ask the system to open the Phone app; ConnectOut cannot answer/reject or route native iPhone calls through itself.
- Unsupported capabilities are included in negotiation and explained in the UI with a reason and a supported alternative.

## Rust plugin and permission model

Use a versioned Rust plugin interface for `messaging`, `telephony`, `rtc`, `mail`, `calendar`, `contacts`, `filesystem`, and `screen`. Each plugin declares:

- Required host APIs and permissions.
- Supported phone and desktop platform/version ranges.
- Data categories, directions, persistence needs, and user-visible actions.
- Whether a capability is unavailable, permission-denied, temporarily unavailable, or ready.

The core evaluates every operation against a per-device, per-capability grant. A UI toggle is not itself an OS permission. Native permission prompts remain in the native platform flow. The daemon denies ungranted operations, reports a typed error, and records grant/revocation metadata without message content.

First-party plugins may be hosted in the daemon behind this API. Third-party plugins should be isolated in a separate process with a restricted IPC contract before they are supported; do not treat an in-process plugin as a security sandbox.

## Pairing, identity, and transport

1. Pairing uses a short-lived QR or six-digit code to bind a new device to an already trusted device. Codes expire, are single-use, and are rate-limited.
2. Both devices display a stable fingerprint for out-of-band verification. Native clients protect identity keys with the OS keystore/keychain; the current browser pairing milestone stores a non-extractable P-256 key in IndexedDB and does not yet prove private-key possession or encrypt paired data.
3. Capability exchange is authenticated and bound to the paired identity. Grants are per device and revocable.
4. Direct local transport is preferred. The optional relay forwards sealed payloads and short-lived signaling only. It must not log plaintext, notification previews, email content, filenames, OAuth tokens, or media.
5. STUN/TURN may observe network addresses, timing, and traffic volume. TURN relays encrypted WebRTC packets but cannot be described as hiding all metadata. Relay use is optional and disclosed.
6. Revocation invalidates the device's authorization at the remaining trusted endpoints and removes its key from local trust state. A relay may receive a revocation tombstone, never a message archive.

The cipher suite, key ratchet, signed transcript format, canonical serialization, and key-rotation/recovery rules require a reviewed security design before wire compatibility is frozen. Do not invent cryptography or ship a home-grown cipher.

## Local data and sync

- SQLCipher-backed SQLite stores messages, mail/calendar cache records, transfer metadata, plugin grants, and a durable sync queue. Encrypt the database key with the OS secret store; never store the key beside the database.
- Cache and retention are per data category, visible in Settings, and deletion removes cached rows and attachment files. No cloud backup is implied.
- Message/notification content is append-only with source-scoped IDs and deduplication. Reply delivery is a separate state transition, never optimistic success.
- Outbound operations use durable IDs, idempotency keys, bounded retries with jitter, explicit expiry, and acknowledgement. Retried operations must not send a reply or call twice.
- Settings use revisioned writes; concurrently received message events are deduplicated and ordered by per-device sequence where possible. Do not silently drop events when offline or under backpressure.
- Queue limits, disk-pressure behavior, and attachment policies must fail visibly with retry/export guidance.

## Feature slices

### Messaging

Android notification messages are mirrored from `NotificationListenerService`, including only fields exposed by the app/OS. Parse `MessagingStyle` defensively. A reply is offered only when the notification contains a valid `RemoteInput` action. A response is marked sent only after the phone reports the `PendingIntent.send` outcome. Expired, canceled, or unsupported actions return a typed failure and offer "Open official app."

Android SMS/RCS is separately permissioned. For a first-SMS implementation, prefer the permitted default-SMS role path and clearly explain the role's responsibilities. Notification history cannot be presented as complete conversation history. iOS shows the capability as unsupported, not as empty or disconnected.

WhatsApp, Telegram, Signal and similar closed apps are supported only through user-authorized notification mirroring where the platform allows it, plus a launcher to the official desktop/web app. Never use unofficial WhatsApp Web clients, QR-login bridges, or traffic interception.

### Calls

Android call notifications/actions are implemented only through Telecom role/API combinations allowed by Android and store policy. If the user does not grant the required role, show a notification/deep-link fallback. Desktop call controls call the phone plugin; they never manipulate a third-party app's network traffic.

Calling audio is an explicit, separate capability. Prefer OS Bluetooth HFP routing where supported; WebRTC audio is a ConnectOut-native call path, not a way to capture WhatsApp/Meet/Teams audio. Ask for microphone/device permissions at the point of use and expose audio-device selection.

iOS supports a user-initiated `tel:` handoff only. It has no ConnectOut answer/reject, call-log, or call-audio claim.

### ConnectOut video/voice

Native ConnectOut calls use WebRTC with authenticated device identity, DTLS-SRTP media, and encrypted/authenticated signaling. The relay sees signaling envelope and network metadata only; it receives no call content. TURN fallback is optional. Camera/microphone selection, mute, screen share, and permissions are independent controls.

Phone-as-webcam is a later OS integration: Linux `v4l2loopback`, Windows virtual-camera driver, and macOS Camera Extension/system-extension work each require platform-specific installation, consent, signing and testing. It is not a baseline camera feature.

### Email, calendar, contacts

- Gmail uses the official Gmail API; Microsoft uses Microsoft Graph. Request delegated, least-privilege scopes with OAuth 2.0 authorization-code + PKCE.
- IMAP/SMTP fallback must use OAuth2/XOAUTH2 only. Never collect raw mailbox passwords.
- Refresh tokens are stored in the OS credential store. Access tokens are short-lived and scoped. Revoking a provider disconnects and purges its tokens.
- Calendar and contacts use provider APIs or CardDAV with supported authentication. Contacts access is a distinct grant.
- Provider push is optional and must be designed not to deliver content to ConnectOut servers. Local polling is the privacy-preserving fallback; its battery/network budget is a release gate.

### Files, clipboard, remote, screen

- File transfer streams between trusted peers with encryption, resumable chunks, integrity checks, explicit destination and overwrite behavior.
- Phone gallery access uses user selection (Android permissions where required; iOS Photos Picker). Filesystem mounts are OS-specific adapters: FUSE/SFTP on Linux, and documented WebDAV or native file-provider approaches on Windows/macOS. Mount availability is not assumed to be cross-platform identical.
- Android clipboard synchronization is constrained by background clipboard policy. iOS clipboard is foreground-only. The UI shows the last available sync time and never promises silent background iOS sync.
- Remote touchpad/keyboard is a user-triggered paired-device capability with a visible indicator and immediate stop. Android screen mirror is consented, foreground and time-bounded; control is separately permissioned. iOS screen capture/control is unsupported unless an Apple-supported API explicitly permits a scoped feature.

## OAuth and secret handling

Use OS-backed secret stores: libsecret or an equivalent supported desktop keyring on Linux, Keychain on macOS/iOS, and Credential Manager/DPAPI-backed storage on Windows. Android uses Android Keystore. Store refresh tokens and database keys only in these facilities; no tokens in React storage, preferences, logs, crash reports, or relay messages.

OAuth uses authorization code + PKCE, exact registered redirect URIs, state/nonce validation where applicable, minimal scopes, refresh-token rotation handling, and explicit disconnect/revoke controls. Never ask for raw passwords.

## Threat model and security gates

Protect against a compromised/untrusted paired device, LAN attacker, malicious notification or file payload, relay compromise, local account compromise, token leakage, parser denial-of-service, and accidental permission overreach.

Required controls before a public beta:

- Reviewed key agreement, identity binding, revocation and key-rotation design.
- Authenticated pairing, rate limits, short-lived codes, replay protection, bounded frame sizes and schemas.
- SQLCipher and OS-keystore integration tests; sensitive-content redaction in logs and opt-in crash reports.
- Fuzzing for notification/protocol/file parsers; dependency/SBOM audits; SAST and third-party security review checklist.
- Explicit permission onboarding and per-plugin grants; OS roles validated against store rules.
- Independent security review before a claim of production-grade end-to-end encryption.

This threat model is a starting point, not a security certification.

## Product and release boundaries

Keep data-handling documentation, privacy policy, terms, license, compatibility matrix, user guide, developer guide and public roadmap synchronized with shipped capabilities. Distribution packages must be signed/notarized as required and updates must verify signatures. Crash reporting is off by default and opt-in.

See [PROTOCOL.md](./PROTOCOL.md), [SUPPORT_MATRIX.md](./SUPPORT_MATRIX.md), [ROADMAP.md](./ROADMAP.md), and [STATUS.md](./STATUS.md).

## Decisions for future native and sync slices

The following are release decisions, not blockers to browser pairing:

1. **Messaging baseline:** decide whether the first native release also assumes default-SMS role eligibility or ships notification-only until policy review is complete.
2. **Telephony:** decide whether ConnectOut may request Android's default-dialer role for full call actions or ships only a role-independent fallback.
3. **Relay operations:** choose user-hosted relay only, a ConnectOut-operated optional relay, or both.
4. **Retention defaults:** proposed defaults are 30 days for message/mail metadata and text, 7 days for downloaded attachments, with per-category controls and immediate "clear now."
5. **Open-source license:** choose a license before creating `LICENSE` or accepting contributions. No license is assumed.
6. **Crypto/wire review:** complete a dedicated cryptography review before a versioned production protocol or cipher suite is frozen.
