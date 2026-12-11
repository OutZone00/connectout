# Feature support matrix

**Status: capability matrix. Only the explicitly implemented pairing slice has been tested; most entries remain planned.**

### Legend

- **Planned**: intended for the named roadmap phase; not implemented.
- **Conditional**: technically possible only with a user permission/OS role, provider support, and store-policy approval.
- **Official app**: launch the vendor's official app/site; ConnectOut does not mirror or intercept its private APIs/traffic.
- **Unsupported**: no public/supported API for the requested behavior; do not expose an enabled control.
- **Desktop client**: feature is rendered/controlled on the named desktop OS once the paired phone plugin supplies it.
- **Implemented**: browser-based pairing and device management; see `docs/STATUS.md` for test evidence.
- **Planned**: intended for the named roadmap phase; not implemented.

| Capability | Android phone | iOS phone | Linux desktop | Windows desktop | macOS desktop |
|---|---|---|---|---|---|
| Pairing and device identity | Browser companion pairing implemented; native app planned | Browser companion pairing implemented; native app planned; real iOS device not verified | Web dashboard pairing implemented | Web dashboard pairing implemented | Web dashboard pairing implemented |
| Notification mirror (WhatsApp, Telegram, Signal, Messenger, Instagram, RCS, SMS app alerts) | Conditional: user-enabled `NotificationListenerService`; only exposed notification fields | Unsupported: no public system-wide notification listener | Desktop inbox and notifications, via paired phone plugin | Desktop inbox and notifications, via paired phone plugin | Desktop inbox and notifications, via paired phone plugin |
| Notification quick reply | Conditional: only when source notification supplies a valid `RemoteInput`/`PendingIntent`; explicit send result | Unsupported through ConnectOut; open official app | Send request and display phone-confirmed outcome | Same | Same |
| Full WhatsApp history/media/calls | Official WhatsApp Desktop/Web launcher only; no unofficial bridge | Official WhatsApp app/site launcher only | Official WhatsApp Desktop/Web launcher only | Official WhatsApp Desktop app/official web launcher | Official WhatsApp Desktop/Web launcher only |
| Other closed-messenger history/calls | Official app launcher; no traffic interception | Official app launcher; no notification mirror | Official desktop/web app launcher | Official desktop/web app launcher | Official desktop/web app launcher |
| SMS inbox and send | Conditional: default-SMS role or policy-approved Telephony Provider/`SmsManager` API; scope and Play eligibility review required | Unsupported | Desktop view/control only if Android plugin is granted | Same | Same |
| RCS | Conditional and provider/device dependent; report unavailable if not exposed | Unsupported | Desktop view/control only if phone capability is ready | Same | Same |
| Mark notification read / mute | Local mirror state always; source mark-read only with a source action; per-app/contact mute is local unless OS supports sync | Unsupported for mirrored system notifications | Local inbox state/preferences | Same | Same |
| Do Not Disturb | ConnectOut setting sync; changing Android system DND requires separate policy/permission review | ConnectOut setting sync only | Local DND and desktop notification suppression | Same | Same |
| Incoming cellular-call alerts | Conditional Telecom integration and role/API/store review | Unsupported as a general call-log/alert service | Display phone-provided events | Display phone-provided events | Display phone-provided events |
| Answer/reject/mute cellular call | Conditional; `READ_PHONE_STATE`/`ANSWER_PHONE_CALLS` and full `InCallService` may require default-dialer role | Unsupported | Request supported action on phone; never claim if role absent | Same | Same |
| Place cellular call | Conditional phone dialer/SMS capability | User-initiated `tel:` handoff only | Contacts/dial UI may request phone action | Same | Same |
| Cellular-call audio on computer | Conditional Bluetooth HFP routing; device and role restrictions apply | Unsupported by ConnectOut | OS audio routing if supported by paired phone | OS audio routing if supported by paired phone | OS audio routing if supported by paired phone |
| ConnectOut-native voice/video calls | Planned WebRTC client; camera/mic consent | Planned WebRTC client; camera/mic consent | Planned WebRTC endpoint | Planned WebRTC endpoint | Planned WebRTC endpoint |
| Screen share during a ConnectOut call | Conditional MediaProjection consent | Planned only through supported ReplayKit/user-initiated APIs and review | Planned OS capture permission | Planned OS capture permission | Planned screen recording permission |
| Phone-as-webcam | Planned Android camera stream; user-visible session | Planned only if Apple APIs/extension allow it | Conditional `v4l2loopback` install/module | Conditional signed virtual-camera driver | Conditional signed/notarized Camera Extension |
| Email (Gmail/Microsoft 365) | Official provider APIs + OAuth 2.0 PKCE | Official provider APIs + OAuth 2.0 PKCE | Planned desktop UI; OS-keychain tokens | Planned desktop UI; Credential Manager tokens | Planned desktop UI; Keychain tokens |
| Email IMAP/SMTP fallback | OAuth2/XOAUTH2 only; never raw passwords | Same | Same | Same | Same |
| Calendar | Official Google/Microsoft APIs; scoped grants | Official Google/Microsoft APIs; scoped grants | Planned desktop UI | Planned desktop UI | Planned desktop UI |
| Contacts | Explicit contacts permission / provider API | Contacts permission / provider API | Desktop contacts search from granted provider cache | Same | Same |
| File transfer | User-selected share/files; scoped storage | Share extension, Files/Photos Picker | Planned encrypted transfer | Planned encrypted transfer | Planned encrypted transfer |
| Phone gallery browser | Conditional media permission/user-selected items | User-selected Photos Picker assets | Browse only what paired phone exposes | Same | Same |
| Mounted phone filesystem | Not a phone OS filesystem server by default | Unsupported unless a supported file-provider/API is implemented | Planned SFTP/FUSE adapter | Planned WebDAV/native adapter | Planned WebDAV/native adapter |
| Clipboard | Conditional; background reads restricted by Android version | Foreground-only | Planned sync/history | Planned sync/history | Planned sync/history |
| Find my phone | Ring paired phone; requires network/OS support | Ring only if iOS app is active/reachable and Apple permits; no GPS tracking | Trigger/display phone response | Same | Same |
| Battery/storage status | User-visible data as OS exposes it | User-visible data as OS exposes it | Display paired-device values | Same | Same |
| Media remote | Conditional media-session actions | Only supported app/OS actions; otherwise unsupported | Request paired-phone actions | Same | Same |
| Touchpad/keyboard/presentation remote to desktop | Planned paired input to desktop | Planned paired input to desktop using ordinary app controls; no control of iOS itself | Desktop receives explicitly authorized input | Same | Same |
| Run command from phone | Conditional: explicit allowlist/consent on desktop; never arbitrary shell by default | Same | Daemon allowlist and per-command consent | Same | Same |
| Android screen mirror/control | Conditional MediaProjection; control separately gated and store-policy reviewed | Unsupported unless Apple provides an approved scoped API | Planned desktop renderer/input | Planned desktop renderer/input | Planned desktop renderer/input |
| Launch Gmail/Outlook/Maps/Drive/Notion/Slack/Teams | Official deep link/app launch; availability varies | Official deep link/app launch; availability varies | Open official web/desktop target | Same | Same |

## Capability label requirements

Every surface must distinguish:

1. **Available**: endpoint advertised support, required grant active.
2. **Needs permission**: explain which permission/role and why before linking to OS settings.
3. **Temporarily unavailable**: known supported capability is offline/reconnecting.
4. **Unsupported on this platform**: name the limitation and, where useful, offer the official app/deep link.
5. **Not implemented yet**: development status only; never present as a working control.

The current React UI reads actual paired-device and presence data from the API. Other capability screens are explicitly marked as coming soon; the broader capability negotiation in the proposed protocol is not implemented.
