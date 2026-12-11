# ConnectOut protocol additions

**Status: proposed schema additions; not a frozen wire specification.**

The protocol carries control and sync between trusted devices. Application payloads are end-to-end protected before transport. Relays forward opaque frames and must never receive plaintext message/email/media content. Crypto algorithms, canonical encoding, signing, key rotation and session ratchets require a separate reviewed design before implementation.

## Compatibility rules

- Every frame has a protocol major/minor version. A major mismatch fails closed with an actionable upgrade error; a minor version may add optional fields or event types.
- Unknown optional fields are ignored. Unknown required capabilities or message types receive `unsupported`, not a silent success.
- Capability negotiation is bilateral and per-device. A feature is usable only if both endpoints advertise it, local policy permits it, and required user/OS grants are active.
- Content is UTF-8 and size-bounded before encryption. Binary content uses chunked transfer with explicit lengths, hashes and per-chunk integrity validation.
- `sent_at` is advisory; monotonic sequence and idempotency identifiers govern ordering/replay protection.

## Authenticated encrypted frame

Logical shape before the reviewed binary/canonical encoding is selected:

```json
{
  "protocol": "connectout",
  "major": 1,
  "minor": 0,
  "session_id": "opaque-session-id",
  "message_id": "unique-id",
  "sender_device_id": "device-id",
  "recipient_device_id": "device-id",
  "sequence": 428,
  "kind": "plugin.request",
  "plugin": "messaging",
  "created_at": "2026-01-01T12:00:00Z",
  "expires_at": "2026-01-01T12:05:00Z",
  "idempotency_key": "unique-operation-id",
  "ciphertext": "base64url-sealed-payload"
}
```

The example is illustrative, not a cryptographic prescription. Production transport authenticates device identity, binds the frame header as authenticated data, enforces replay windows and expiration, and prevents ciphertext substitution across devices/plugins. The relay may route by opaque device/session IDs but may not inspect the decrypted plugin payload.

## Capability negotiation

Each device advertises capabilities with a platform label and implementation state:

```json
{
  "type": "capabilities.advertise",
  "device_id": "device-id",
  "platform": { "family": "android", "api_level": 35, "app_version": "x.y.z" },
  "capabilities": [
    {
      "id": "messaging.notification_mirror",
      "version": 1,
      "state": "ready",
      "permissions": ["android.notification_listener"],
      "limits": { "history": "notifications-only", "max_text_bytes": 8192 }
    },
    {
      "id": "messaging.sms",
      "version": 1,
      "state": "permission_required",
      "permissions": ["android.default_sms_role"]
    }
  ]
}
```

`state` is one of `ready`, `permission_required`, `unsupported`, `temporarily_unavailable`, or `policy_blocked`. An iOS device explicitly advertises notification mirroring, SMS, call logs and call-answer as `unsupported`; it must not omit them in a way that suggests silent support. A desktop advertises its OS-specific integrations separately.

Grants use a device ID, capability ID, grant state, scope, timestamp and policy version. They must not contain content. Revocation increments the grant revision and denies subsequent operations immediately.

## Plugin envelope

Decrypted request/response payloads share this logical envelope:

```json
{
  "request_id": "unique-id",
  "plugin": "messaging",
  "operation": "reply",
  "device_id": "paired-phone-id",
  "capability": "messaging.notification_reply",
  "grant_revision": 12,
  "payload": {}
}
```

Responses have `status` (`ok`, `accepted`, `unsupported`, `permission_required`, `denied`, `expired`, `not_found`, `temporarily_unavailable`, `failed`) and an optional stable error code plus a user-safe message. Never encode a failed operation as `ok`. Sensitive details belong only in the local diagnostic log and must be redacted.

## Messaging events and reply contract

### Mirrored notification event

`messaging.notification.upsert` contains:

- Opaque `notification_id`, `source_app_id`, `conversation_id` and source event ID for deduplication.
- `observed_at`, title/body text as provided by Android, optional bounded `MessagingStyle` messages, optional sender display label, and `is_group`.
- `actions`: safe labels and opaque, phone-local action references; never a `PendingIntent`, serialized `RemoteInput`, package token, or executable object.
- `reply_supported`, `mark_read_supported`, and source/platform capability state.

No full history is inferred. If a notification is removed, emit `messaging.notification.removed`. The local inbox may mark an item read without claiming that the source app was marked read. Only advertise source mark-read if an actual app-provided action exists.

### Reply request

Desktop sends an encrypted request containing `notification_id`, opaque `action_id`, bounded `text`, and unique `idempotency_key`. The phone:

1. Confirms the device grant and that the notification/action reference is still live.
2. Locates the stored native `RemoteInput` and associated `PendingIntent`.
3. Creates an intent for the exact action and calls Android `RemoteInput.addResultsToIntent(...)` with the reply result.
4. Calls `PendingIntent.send(...)` and reports the result.
5. Clears the transient action reference when removed/expired and never writes it to the database or wire payload.

Response states are `sent`, `expired`, `action_unavailable`, `permission_denied`, `send_failed`, or `unsupported`. Desktop shows "Sent" only after a `sent` response. Retries reuse the idempotency key and must not send twice. If the phone is offline, queue only when the action expiry permits; otherwise return `expired` and offer the official-app launcher.

### SMS/RCS

SMS operations use a distinct capability and schema from notification mirroring. The phone reports the granted access mode (`default_sms_role` or approved API permission) and limitations. RCS coverage is provider/device dependent; report unavailable when the OS/provider does not expose it. Do not promise universal RCS history or delivery receipts.

## Telephony and RTC events

Telephony payloads are separate from messaging and do not contain call audio:

- `telephony.incoming`: opaque call ID, caller display data only when OS exposes it, capability/action availability, expiry.
- `telephony.action`: `answer`, `reject`, `mute`, or a supported reject message; response is an explicit state, not an optimistic UI update.
- `telephony.dial`: user-requested number/contact reference and an explicit "open phone dialer" or approved call operation.
- iOS advertises only the supported `tel:` handoff capability; it never advertises call-answer, call-log or audio-routing APIs.

ConnectOut-native RTC signaling includes call ID, peer device IDs, offer/answer/ICE payloads and expiry inside the end-to-end protected channel. WebRTC media uses DTLS-SRTP. TURN sees encrypted packets and traffic metadata only. Third-party app audio/call traffic is never intercepted.

## Sync, acknowledgements and backpressure

- Every durable event has a stable event ID, source device, per-device sequence, created time and expiration/retention classification.
- `sync.ack` acknowledges accepted event IDs and highest contiguous sequence. Acknowledgement means durably accepted, not necessarily displayed or delivered to a third-party app.
- `sync.reject` returns a typed error and preserves the event locally for user-visible resolution when possible.
- Retry uses bounded exponential backoff with jitter and an operation-specific deadline. Requests have unique IDs and idempotency keys.
- Queue depth/bytes are bounded per plugin. On limits, pause large transfers first, preserve small control/reply events, surface storage/backpressure errors, and never silently delete message content.
- Merge policy: message events are append/dedupe; transfer status follows valid state transitions; settings use revision plus explicit conflict result. Avoid last-write-wins for message/reply/call actions.
- Retention and deletion requests propagate tombstones to paired devices where they can be delivered. A disconnected device may retain data until it reconnects; the UI explains this.

## Relay contract

The relay may store only expiring opaque encrypted frames and routing metadata needed for delivery. It must:

- Reject plaintext plugin bodies, reject oversized frames, enforce per-device rate/size quotas and TTL.
- Never retain attachment/media bytes unless those bytes are independently encrypted end-to-end and an approved relay-storage design explicitly permits them.
- Avoid request/body logging; redact identifiers as far as operationally practical.
- Publish exactly what metadata it observes and retention duration.

## Versioning and error codes

Stable error-code namespace examples: `CAPABILITY_UNSUPPORTED`, `PERMISSION_REQUIRED`, `GRANT_REVOKED`, `ACTION_EXPIRED`, `ACTION_UNAVAILABLE`, `DUPLICATE_REQUEST`, `FRAME_TOO_LARGE`, `QUEUE_FULL`, `DEVICE_OFFLINE`, `PROVIDER_REAUTH_REQUIRED`, and `POLICY_BLOCKED`. Add codes only with a documented user-facing recovery action and test.
