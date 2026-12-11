# ConnectOut Phone Hub roadmap

**Status: proposed sequence; implementation begins only after architecture approval and repository reconciliation.**

Each feature ships as a complete vertical slice: native permission flow, capability negotiation, encrypted transport/storage, desktop UI, visible failures, platform disclosure, and automated tests. Do not start the next slice until the current slice passes its acceptance gates.

## MVP: trustworthy Android messaging

### Foundation

- Reconcile the missing Rust/Tauri/Android/iOS source with the intended existing project, or approve creating those foundations here.
- Establish paired identity, reviewed cryptographic design, protocol versioning, capability negotiation, device revocation, per-plugin grants and local encrypted storage.
- Implement Rust daemon, narrow Tauri IPC and Android Compose companion; keep unsupported platforms visibly unsupported.
- Add explicit retention, deletion, reconnect, durable queue and error reporting before storing real message content.
- Add threat model, data-handling document and permission onboarding.

### Messaging slice

- Android `NotificationListenerService` onboarding and live `MessagingStyle` mirror.
- Unified local conversation view for notification-backed messages, search over retained local content, unread state, per-app/contact mute, desktop notifications and DND within ConnectOut.
- Reply only through the notification's own `RemoteInput` and `PendingIntent`, including `RemoteInput.addResultsToIntent`; confirm send/failure to desktop.
- Notification removal, expired actions, permission revoked, offline phone, malformed notification and duplicate event behavior.
- Official WhatsApp and other closed-app launchers; no login bridge or history/call claims.
- iOS capability negotiation labels unsupported notification mirroring and SMS; supported share/file/foreground clipboard surfaces are described accurately.
- Decide whether SMS/default-SMS role is part of MVP or follows store/role review. Do not defer the decision silently.

### MVP acceptance gates

- A simulated phone and one physical Android device can pair, mirror a notification, reply through its native action, receive the actual send result, reconnect after offline, and revoke pairing.
- Unit/integration/E2E tests cover `RemoteInput`, canceled/expired `PendingIntent`, duplicate/retry, malformed payloads, permissions revoked, and unsupported iOS capability.
- No cleartext content in relay fixtures, logs, telemetry, or crash reports; SQLCipher/keychain tests pass; retention/deletion is verified.
- Android store-policy review for notification listener and any SMS role is complete before public distribution.

## V1: calls, native ConnectOut calls, mail and calendar

Ship these as ordered sub-slices, with sign-off between each.

### V1-A: telephony

- Android incoming call notification, caller display data when available, answer/reject/mute/reject-with-message only with the supported Telecom role/API.
- Place-call flow through phone dialer, contacts search and dial pad.
- Make role-independent fallback explicit. Decide whether to request default-dialer role after Play-policy review.
- HFP/audio-device routing is a separate opt-in feature with permission and device compatibility tests.
- iOS `tel:` handoff only; no iOS answer/reject/call-log/audio claims.

**Exit:** physical-device tests cover roles granted/denied, calls arriving while desktop is offline, idempotent actions, audio device disconnect, and OS/version matrix.

### V1-B: ConnectOut-native RTC

- WebRTC peer calls between ConnectOut phone/desktop clients, authenticated signaling, DTLS-SRTP, camera/mic selection, mute, screen sharing and optional TURN.
- Relay receives opaque signaling only; TURN's metadata visibility is disclosed.
- No interception, wrapping, or audio/video capture of third-party calls.
- Phone-as-webcam remains a separately gated OS-driver workstream.

**Exit:** calls complete peer-to-peer and through TURN; tests cover permissions denied, relay outage, renegotiation, packet loss, device changes, call teardown, and no-media-content relay inspection.

### V1-C: mail, calendar and contacts

- Gmail API and Microsoft Graph with OAuth2 authorization-code + PKCE; optional IMAP/SMTP only with OAuth2/XOAUTH2.
- Inbox, read, compose, reply, search, labels, attachments; calendar events/reminders; provider contacts, each with minimal delegated scopes and independent revoke.
- Tokens in platform credential stores; encrypted local cache with retention and explicit provider disconnect.
- Offline changes have conflict reporting and provider-safe retry semantics.

**Exit:** OAuth token refresh/revocation, scope denial, provider throttling, duplicate delivery, offline queue and deletion are integration-tested for each provider before advertising that provider.

## V2: broader daily-driver integrations

- Two-way file/photo transfer, resumable queues, integrity validation and safe destination/overwrite controls.
- Gallery browser through user-selected/scoped media; filesystem adapters (Linux FUSE/SFTP, Windows/macOS documented provider/WebDAV approach) as separate OS-specific milestones.
- Clipboard, shared links/text, battery/storage, media remote, remote touchpad/keyboard/presentation clicker, and allowlisted run-command.
- Android-first screen mirroring with MediaProjection; remote input only after API, permission and store-policy approval. No equivalent iOS control claim.
- App launcher to official web/desktop equivalents for Gmail, Outlook, Maps, Drive, Notion, Slack and Teams.
- Optional signed/notarized phone-as-webcam implementations per OS, only after extension/driver installation review.
- Complete Flatpak, AppImage, deb/rpm, signed Windows, notarized macOS and store package pipelines with signed updates.

## Cross-cutting readiness gates

Before public daily-driver claims:

- Threat model review, third-party security review, parser fuzzing, dependency/SBOM audit and secure update review.
- Unit, integration, end-to-end and simulated-phone harness; performance budgets for daemon idle CPU, battery, sync latency, memory and disk usage.
- Accessibility AA checks, keyboard/focus/reduced-motion coverage, localization and compatibility table.
- Privacy policy, terms, selected open-source license, data-handling/permission doc, user guide, FAQ, developer docs and public roadmap.
- Crash reporting remains opt-in; telemetry remains absent unless explicitly approved and disclosed.
- Store/OAuth verification and role-permission review completed per platform/provider.

## Release discipline

Maintain [STATUS.md](./STATUS.md) at every slice. If a platform API, store rule, provider API, or user consent is unavailable, mark the capability unsupported or blocked and provide a supported fallback; never replace it with a silent stub.
