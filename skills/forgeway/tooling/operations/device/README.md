# Device Operations

## Entry Gate

Use this profile when the requested result depends on a mobile device, its guest OS,
installed app, permissions, lifecycle, or device-scoped capture. Bind the exact device
and app before changing state. A device listing, visible simulator window, or available
tool does not establish task ownership, authorization, or app acceptance.

## Route Map

| Request condition | Read | Result |
| --- | --- | --- |
| Any mobile device operation | [usage](references/usage.md) | Target, authority, capability and evidence boundary |
| Android, iOS, HarmonyOS or other virtual device | [simulator operations](references/simulator-operations.md) | Guest-bound controls and qualified host/guest result |
| Physical mobile device | [physical devices](references/physical-devices.md) | Bound device/app operation with direct postcondition |
| Android collection, guarded device plan or short recording | [Android runner](references/android-debug-runner.md) | Explicit serial and bounded device evidence; no quiet-lifecycle certification |
| Physical-phone app/store handoff diagnosis | [phone debugging](references/phone-debugging.md) | Device action and observed destination, separate from page acceptance |
| Native base, resource bundle or plugin/runtime drift | [hybrid runtime debugging](references/hybrid-mobile-debugging.md) | Layered artifact/runtime evidence without implicit install or transport |
| App WebView or mobile browser crosses native/Web context | [hybrid surfaces](references/hybrid-surfaces.md) | Stable owner and explicit context handoff |

## Invariants

- Before capture, bind the case ID, device kind, verified app state and current
  result. Update that result and its matching screenshot on rerun. Reuse identical
  evidence by reference. Keep full trees and logs in owned, expiring scratch and
  verify their removal after readback.
- Choose the owner from the result being verified, then choose an available authorized
  tool that can produce that evidence. Codex native computer controls, a device MCP,
  CLI, ADB, and a platform test harness are possible adapters, not permanent Skill
  boundaries. Preflight the actual adapter and its target support.
- Pin the device identifier and app/package identity for every state-changing or
  capture operation. Rebind after reconnect, restart, context switch, or identity
  drift. Stop a dependent operation when more than one target remains plausible.
- Observe current state, perform only the authorized action, and read back its
  postcondition. Keep device state, app state, UI, network, mock, screenshot and
  recording evidence separate; unavailable capture blocks only visual claims.
- Device control does not grant browser-session control, source edits, installation,
  account changes, external writes, or destructive cleanup. Route browser-page
  inspection to the browser profile with the bound device context; preserve this profile's
  ownership of mobile app containers, including embedded WebViews. Desktop
  WebViews belong to the client profile. The caller owns the acceptance criteria and
  final verdict. Return device observations against its existing cases.

## Output Map

Return device kind and stable ID, OS/runtime and installed app identity, selected
adapter and supported actions, authorized effects, direct before/after evidence,
capture validity, cleanup ownership, and each `Not verified` claim. Distinguish
simulator from physical-device and host state from guest state.
