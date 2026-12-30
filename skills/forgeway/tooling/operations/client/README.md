# Client Operations

## Entry Gate

Operate a named desktop client only after confirming target process/window/build, adapter capability, screen-session state, foreground constraints, allowed side effects, and evidence boundary. Installation, process, window, menu, and runtime behavior are separate claims.
For an app-owned session protocol, bind the executable/protocol/workspace/session
instead of requiring a native window; keep backend state and desktop presentation separate.
Prefer a non-activating route that supports execution and result readback while locked. Apply the host’s foreground and screen-session constraints to every operation, including monitoring.

Reuse existing task authority for requested local client acceptance. An implementation
handoff does not require renewed approval; installs, account changes, external writes,
and destructive actions still require their own applicable authority.

## Route Map

| Request condition | Read | Result |
| --- | --- | --- |
| Launch/inspect/interact/capture a client | [usage](references/usage.md) | Verified client-layer evidence or safe stop |
| Background or focus-preserving operation, including capability qualification | [background operations](references/background-operations.md), plus the applicable platform in usage | Per-operation capability, result, non-interference and cleanup evidence |
| App-owned protocol, task delegation, progress query or result readback | [session protocols](references/session-protocols.md) and [background operations](references/background-operations.md) | Bound session, scoped tools, reconciled submission and progress/result evidence |
| CLI or app-server protocol selected | [ZCode CLI](references/zcode-cli-example.md) or [app-server](references/app-server-example.md) | Account, session, submission and readback example |

## Invariants

- For client acceptance, bind the current case result and matching screenshot before
  capture. Update that result on rerun. Keep raw dumps in expiring scratch and
  verify cleanup when the result has been read back.
- Do not substitute browser, build, process, or menu evidence for real native-window acceptance.
- Verify project navigation, text entry, submission and capture as separate requested operations. A failed capture blocks visual acceptance, while independently authorized semantic controls remain eligible for verification. Confirm navigation through application state such as a selected-project menu mark; require accepted text before testing submission.
- A named GUI action does not imply permission to activate or raise a window. Use existing explicit foreground permission only within its scope. Launch, restart, another app or broader input require their own authority.
- Background operation bypasses focus-dependent input. A writable attribute, advertised action, permission preflight or successful API return is not proof of application acceptance or uninterrupted foreground continuity. Never silently fall back to activation, global input or clipboard paste.
- Route mobile physical-device, emulator and simulator operations to the device profile.
  A desktop client's embedded WebView remains client-owned; browser methods may
  supply bounded Web-content evidence after the real client is identified.
- Attempt the user-named app before aliasing; report checked sources rather than declaring machine-wide absence.
- Keep diagnostics, source fixes, browser behavior, and Git mutation with their owners; clean disposable probes.

## Output Map

Return client executable/build and applicable process/window or protocol/session identity, authorized actions, direct evidence, cleanup, and `Not verified` claims.
For background work, separate capability discovery, actual state change, foreground/input continuity, capture and restoration; report each requested operation at the level directly observed.
