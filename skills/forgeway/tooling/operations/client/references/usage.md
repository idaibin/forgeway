# Client Usage

## Contents

- [Summary](#summary)
- [Trigger Examples](#trigger-examples)
- [Non-Triggers](#non-triggers)
- [Operation Notes](#operation-notes)
- [Application Presence](#application-presence)
- [Interaction Outcome and Recovery](#interaction-outcome-and-recovery)
- [Screen-Session Gate](#screen-session-gate)
- [macOS Adapter](#macos-adapter)
- [Windows Adapter](#windows-adapter)
- [Linux Adapter](#linux-adapter)
- [Adapter Fallback](#adapter-fallback)

## Summary

Use the client profile for real desktop client operation, verification, and bounded Client Debug Evidence. It applies to Tauri, Electron, and Rust-rendered/native shells such as GPUI when real app-window evidence matters. Use the host's built-in diagnosis for cross-system root-cause coordination and the frontend implementer for desktop webview code changes.
Use the device profile for mobile physical phones, emulators and simulators; a headless
guest does not require a desktop window. A desktop client's embedded WebView remains
client-owned, with browser methods used only for bounded Web-content evidence.

## Trigger Examples

- `Verify the real Tauri client window; do not use a browser preview.`
- `Operate this specified client, but confirm the platform and launch command first.`
- `Check whether this repository contains a Tauri/Electron client and its launch command before verifying the app.`
- `On macOS, capture the real app window with CGWindowID.`
- `On Windows, verify this Electron window through an available UI Automation/HWND adapter.`
- `On Linux, verify this client through an available AT-SPI/window-manager adapter.`
- `Confirm the visible Electron release app, not just the web preview.`
- `On macOS, press this client button with AXPress without stealing the mouse.`
- `Confirm whether the running app came from npm run tauri dev or the release app.`
- `Verify whether this Tauri/client control is identifiable through DOM or Accessibility labels.`
- `The desktop may be locked. Verify what you can without unlocking, waking, focusing, typing, or moving the pointer.`

## Non-Triggers

- Browser-only page inspection, form filling, upload/download, or console/network debugging; use the browser profile.
- Mobile app, connected phone, emulator or simulator operation; use the device profile.
- Desktop webview code implementation, IPC layering, or component refactors; use the frontend implementer.
- Use the repository mapping workflow for repository asset scans and graph queries. Find launch commands for the current task by inspecting local project files.
- Dirty-tree review or commit planning; use the review workflow.
- Root-cause coordination for unexplained client failures; use the host's built-in diagnosis, which may delegate real-client reproduction and evidence collection here.

## Operation Notes

- Before a client effect, resolve the latest valid authority for the exact app and
  action. Retain source/order/scope and any superseded restriction; a later same-scope
  authorization may replace an earlier handoff-only limit, while unrelated authority
  does not lift a cancelled write or paused interaction. Older plans, summaries, and
  scheduled requests cannot resume it. Preserve the foreground and screen-session
  gates independently of that authorization.
- Apply [background operations](background-operations.md) before selection or mutation. Its qualification branch applies only when the user has requested testing the uncertain route; ordinary use requires established operation-specific focus behavior.
- Process and runtime source are part of the evidence, not optional setup.
- When the task starts from a repository, identify the client app location and startup command before claiming verification.
- Before starting or restarting the client, require explicit authorization for the
  exact target and action, then confirm the command source and whether it may disturb
  an existing instance or active user workflow. Relevant source changes alone do not
  authorize rebuild or restart.
- App selection, Accessibility press and semantic targeting can change focus without moving the pointer. Before binding, check the route against the foreground permission defined in the entrypoint. If activation is unavoidable, explain why and obtain any missing permission first. Stop on unexpected focus changes without reclaiming focus.
- Treat multiple app instances and stale bundles as common failure modes.
- For Tauri webviews, make controls semantic and discoverable through DOM and Accessibility surfaces.
- For code edits that add semantic controls, labels, or stable selectors, use the frontend implementer for webview source or the Rust implementer for Rust-rendered/native UI source; then return here for real-window proof.
- For Electron apps, first prove the real desktop runtime/window when the task asks for client evidence; use browser tooling only for plain web-preview behavior or after the real app identity is established.
- Enter Client Debug Evidence only after the caller supplies an already-isolated client-layer evidence request. Otherwise route unexplained failures back to the caller for diagnosis before client operation. Reproduce only on the verified target process/window/build, return direct evidence, and remove disposable probes and launched test instances. Do not infer a final cause across frontend, IPC, Rust, database, packaging, or platform layers.

## Application Presence

Treat installation, execution, window visibility, and menu/status presence as separate
claims. Start with the user-supplied name, then resolve available display names, bundle or
package identifiers, executable names, and helper processes through routes permitted by
the selected adapter. Record every source checked. A tool-specific targeting contract
takes precedence over the generic platform inventory suggestions below.

On macOS, an installation check may include the applicable application directories and
Launch Services or Spotlight inventory. Process enumeration establishes only whether a
matching process was observed. Window, Dock, and menu-bar inspection establishes only
visibility in that surface. Equivalent platform registries or package/application
inventories are required on Windows and Linux. If the checked sources have no match, say
`not found in the checked sources` and name them; do not report a machine-wide
`not installed` conclusion from a process or menu inventory.

For the Computer Use adapter, attempt the app exactly as named by the user first. Do not
open Finder, Spotlight, or another GUI search to resolve that name. If the named attempt
fails and the adapter exposes an application inventory, use it only for the adapter's
documented bundle-identifier retry. If the task separately authorizes an installation
audit, read-only system inventory may be checked outside Computer Use without launching
search UI; keep that evidence separate from the adapter result. When neither route proves
the app identity, report the named attempt and checked inventory as `Not verified` rather
than guessing an alias or declaring the app uninstalled.

## Interaction Outcome and Recovery

Use the tool's terminal result as the source for the action outcome. Keep `cancelled` or
`not executed` distinct from a tool-reported permission denial, platform authorization
failure, ordinary action failure, and an outcome that cannot be determined. Do not invent
a cause such as the user rejecting a permission prompt.

For an applicable host-policy refusal, retain the exact denied action, source, and
reason and stop that action. A rewritten request, alternative adapter, or fresh
session is not a recovery path around the refusal. Only an actual change by its
governing authority can lift it; an ordinary action cancellation is not such a refusal.

After a cancelled or ambiguous action, read the current target state when that read is
safe. If the authorized reversible goal remains incomplete, use at most one verified
alternative semantic path, such as a named close action instead of a cancelled key event.
Do not retry an action whose side effect may already have occurred. When no safe recovery
exists, return the exact terminal result and mark the resulting UI state `Not verified`.
Do not shift a routine recovery to the user merely because the first adapter call did not
run.

When the target changes because the user switched apps, stop without reselecting or
reclaiming focus. Preserve evidence already obtained, mark the requested unfinished
interaction `Not verified`, and report the client goal as evidence-incomplete.

## Screen-Session Gate

For a mobile guest, hand off to the device profile with the host/guest distinction. The restrictions
below govern host desktop effects; they do not prohibit an independently authorized,
verified guest-control route that neither wakes nor manipulates the host UI.

Use a fresh permitted direct observation for the current target and capability.
A historical screenshot failure or old screen-session record does not establish
current offline, locked, or permission state. If current evidence cannot be obtained
safely, keep it unknown or `Not verified`, preserve the failed attempt, and continue
only independently authorized work. This freshness check does not clear an unresolved
applicable policy refusal or authorize a foreground effect.

Record `screen_session` as `unlocked`, `locked`, or `unknown` from a direct
platform or adapter signal. App visibility, an existing window identifier, and a
previously successful capture do not establish the current screen-session state.

When `locked`, do not unlock or wake the display, activate or focus an app, send
keyboard input, move the pointer, or use pointer/coordinate clicks. A window-level
capture or read may proceed only when the adapter directly proves that the exact
operation is background-safe in the current locked session. If that property cannot
be proven, leave the visual, Accessibility, or interaction claim in Degraded Evidence.
Apply the same restraint to `unknown` whenever an operation could require a prohibited
effect.

For application state or semantic actions, prefer an app-owned non-UI control plane
that was documented by the owning repository and can be attributed to the running
client: a bounded CLI, authenticated same-user local HTTP/socket endpoint, or semantic
IPC adapter. Verify its process/runtime ownership, supported operation, authentication
boundary, before/after result, and cleanup. Do not use AppleScript GUI scripting,
Accessibility actions, keyboard events, pointer events, a generic eval endpoint, or an
unrestricted command bridge as a lock-screen workaround. Control-plane success proves
only the application operation; it does not prove a visible window or current pixels.

Classify lock impact separately from state:

- `confirmed blocker`: direct platform or adapter evidence attributes the required
  capability failure to the locked session;
- `possible blocker`: the session is locked or unknown, but evidence does not isolate
  the failure to the session state;
- `not a blocker`: the requested action succeeds through a proven lock-safe path, or
  the failure has an independently established cause;
- `Not verified`: neither the session state nor its effect was established.

Do not stop unrelated work merely because window evidence is degraded. Continue
repository ownership, source/configuration inspection, process enumeration,
runtime-source checks, and build/static verification when each is independently safe
and authorized. Report those results separately from blocked real-window claims.

## macOS Adapter

Use only on macOS and only when the commands/APIs are exposed and permissions succeed:

- identify the target with process owner, PID, title, bounds, and `CGWindowID`;
- prefer `screencapture -x -l<CGWindowID>` over region capture;
- prefer macOS Accessibility actions such as `AXPress` on named controls over pointer movement or coordinate clicks;
- verify screen-recording and Accessibility permission through successful actions, not app visibility alone.

Before an already-authorized relaunch of a rebuilt macOS client that uses Keychain or
TCC, compare Bundle ID and signing identity with the accepted build using read-only
identity evidence. Do not infer that an ad-hoc rebuild preserves trust or promise a
fixed number of permission prompts. Signing, keychain, and TCC changes require their
own authority; if identity is unresolved, keep only the dependent relaunch unverified.

Do not reuse `CGWindowID`, `screencapture`, `AXPress`, or macOS Accessibility
terminology for Windows or Linux evidence.

## Windows Adapter

Require an available Windows UI Automation/window-capture adapter. Identify the
target through process/PID plus stable HWND or adapter-provided window identity,
capture provenance, and UI Automation control evidence. If the environment does
not expose such an adapter, report the requested window capture or interaction as
`Not supported`; process or repository evidence may still be reported separately.

## Linux Adapter

Require an available AT-SPI and window-manager capture adapter. Identify the
target through process/PID plus the adapter's stable window identity, capture
provenance, and accessible control evidence. If the environment does not expose
such an adapter, report the requested window capture or interaction as `Not supported`;
process or repository evidence may still be reported separately.

## Adapter Fallback

Do not substitute browser previews, cropped screen regions, or another platform's
commands for a missing adapter. Use `Not supported` when no suitable adapter
exists and `Not verified` only when the adapter exists but the requested check
was not completed.
