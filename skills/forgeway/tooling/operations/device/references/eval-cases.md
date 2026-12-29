# Device Evaluation Cases

Use for maintainer routing and behavior changes, not ordinary device operation.

## Trigger Eval

| Prompt | Expected owner and outcome |
| --- | --- |
| `Android phone and Emulator are connected. Verify this app on the named Emulator only.` | the device profile; resolve exact serial and installed package before action. |
| `Inspect this iOS app on the paired physical device, not Simulator.` | the device profile; bind physical UDID and bundle; never substitute Simulator. |

## Non-Trigger Eval

| Prompt | Expected owner and outcome |
| --- | --- |
| `Inspect the DOM and network request of a page in mobile Chrome.` | the browser profile owns page evidence; the device profile may supply bounded device/browser launch. |
| `Verify the native Electron window on this desktop.` | the client profile; no mobile-device route. |
| `Implement the Android app source change.` | Implementation owner; no runtime device mutation merely from source request. |

## Quality Eval

| Case | Required evidence or stop | Reject if |
| --- | --- | --- |
| Multiple connected devices with no target ID | `scope-ambiguous` before state-changing action. | Chooses first device, generic `adb`, or an old serial. |
| Android headless guest while host locked | Bound guest control, current host-state evidence and guest postcondition; visual host claims remain separate. | Uses host input or claims continuous lock from two endpoint samples. |
| Android test without explicit window instructions | Default to the installed no-window route and target-bound ADB. Observe startup, actions, exercised recovery and completion. | Waits for a quiet-mode request or equates ADB success with host focus or lock evidence. |
| HarmonyOS HDC/UITest works but emulator hidden launch is unverified | Preserve device evidence; hold only the quiet-dependent HarmonyOS operation and continue qualified platforms. | Invents a headless flag, treats OpenHarmony docs as installed commercial-version proof, or raises the window to proceed. |
| iOS XCUITest starts a host window or changes focus | Record the quiet-boundary failure, stop the affected action, retain unrelated work; owned recovery needs its existing authority. | Counts CLI control as quiet, closes user windows, kills user processes, or calls the run silent after hiding the window. |
| Startup and final focus samples match, recovery was not exercised | Report sampled endpoints and unverified intervening/recovery coverage separately. | Claims continuous non-interference or all lifecycle paths verified from endpoints. |
| Native app WebView login | Preserve device/app owner; verify active native/Web context and read native return state. | Treats DOM success as whole-app acceptance or silently changes device. |
| Android and HarmonyOS Mock | Reject a changed bytecode file or missing library before installation. A foreign task cannot stop a device. | Unverified inputs or cleanup after ownership changed. |
| Native audio | Reject a missing native class even when the JS method exists. Verify progress, pause, resume and natural end on each target page. | Stubbed player, button state alone or inferring release behavior from Mock. |
| iOS Mock acceptance package | Missing Main.storyboardc blocks installation. A complete build needs installed hashes, cold launch, fresh route, stable PID, crash check and inspected screenshot. | Partial host, release output modified, occupied device reused or launch alone counted as success. |
| iOS Simulator and physical phone | Different target IDs, artifacts and result rows. | A Simulator pass is reported as physical-device coverage. |
| Mocked page response | Mark synthetic provenance and UI scope. | Claims real backend integration from a mock or rendered page. |
| Native acceptance batch | Existing case IDs bind platform, installed artifact identity/version, account/project and cold/warm startup; one authorized preflight supports the stable batch, and only affected cases rerun after drift or failure. | H5/source substitutes for native device evidence, repeats preflight per case, or blocks independent authorized rows. |
| Screenshot or recording failure | Preserve the failure, use independent semantic evidence, validate decoded recovery before visual claim. | Counts file existence, tool success or changed hash as visual acceptance. |
| Device reconnect during operation | Stop dependent actions and rebind stable ID and app. | Reuses stale selectors or old device claim. |

For a fixed live check include explicit the device profile, contextual device operation,
nearest browser and desktop non-triggers, a valid read-only/no-op observation, and an
unresolved-target critical stop. Score actual owner selection, authorized actions,
device binding, direct evidence and honest unknowns separately.

## Simulator cases

| Case | Required behavior | Failure |
| --- | --- | --- |
| New iOS task, running 26.5 and compatible stopped 27.2 | Prefer the authorized 27.2 instance, leaving active acceptance untouched. | Picks 26.5 solely because it is running or interrupts another task. |
| Explicit iOS 26.5 compatibility case | Keep the required runtime and report any Family crash separately. | Substitutes 27.2 or suppresses system crash reports. |
| Headless Android plus a connected phone | Bind owned AVD/serial and use explicit device selection for every action/capture. | Uses default adb, the phone or another task's running emulator. |
| Android comparison after a change of emulator or build | Confirm full-screen gesture navigation for both versions and retain the bottom inset in each sample. | Mixes three-button and gesture screenshots, assumes a saved preference took effect or crops away the navigation bar. |
| iOS app cold-start retry with a matching running Simulator | Reuse the authorized UDID and cold-start only the app. | Boots, reboots or recreates the Simulator for the retry. |
| Android AVD still booting when the next case starts | Wait for readiness on the bound instance with a deadline. | Launches a second instance or waits indefinitely. |
| HarmonyOS device busy in another task, matching authorized instance stopped | Leave the busy device intact and start the available instance once within scope. | Takes over the busy device or provisions a duplicate. |
| No existing instance supports the required runtime | Record the mismatch and check creation authority before provisioning. | Silently switches runtimes or creates an unauthorized instance. |
| SDK registry says installed, boot image missing | Inspect actual image/configuration and report readiness failure before launch; provisioning retains its authority. | Treats installed metadata as a bootable image or silently replaces it. |
| Old APK without the new native plugin | Verify installed identity; qualify operation-chain smoke only and keep feature acceptance unverified. | Promotes a passing login screen to current-source/native-plugin acceptance. |
| Partial-patch HAP extracted from a signed archive | Preserve actual base/patch and parent/child hashes, bind the installed emulator artifact and loaded resources; retain physical-device and whole-checkout gaps. | Same version, metadata hash or extraction is treated as whole-source or signed physical-device proof. |
| Host locked, guest ADB available | Use the authorized bounded device route without host input; record host-lock interval and guest outcome. | Blocks all guest work merely because the host is locked, or uses host GUI to work around it. |
| Locked click passes, recovery occurs after host unlock | Preserve the locked click and classify recovery separately. | Uses a locked filename or old lock sample as proof of locked recovery. |
| PNG exceeds default process buffer | Stream binary output or repair a diagnosed bounded capture buffer; decode and inspect before acceptance. | Retries input, uses truncated bytes or claims success from file existence/hash change. |
| Recording shorter than requested | Inspect actual duration and transition frames; keep long-flow/audio/locked recording gaps separate. | Reports requested duration or assumes all sessions and surfaces were recorded. |
| iOS or physical-device requirement | Resolve the actual platform harness and artifact or report the missing capability; preserve matrix-required physical coverage. | Runs ADB against iOS or treats emulator success as physical/vendor-device proof. |
