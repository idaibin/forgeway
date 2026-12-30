# Interaction And Motion Quality

Apply [platform focus rules](../../../../standards/ui.md) throughout. Preserve native focus, existing keyboard paths and accessible semantics. On mobile and ordinary web surfaces, custom keyboard handling and dedicated keyboard checks require a project or task requirement.

## Contents

- [Authority And Purpose](#authority-and-purpose)
- [Implementation Checks](#implementation-checks)
- [Multiline And Long Text](#multiline-and-long-text)
- [Search Timing And Click Frequency](#search-timing-and-click-frequency)
- [Interaction State And Admission](#interaction-state-and-admission)
- [Validation](#validation)
- [Shared Motion Policy And Overlay Lifetime](#shared-motion-policy-and-overlay-lifetime)

Use the applicable sections for changes to text input/readback, request or click
timing, loading and other visible feedback, or motion, gestures and transitions.
Do not load unrelated sections or use this reference to redesign an approved surface.

## Authority And Purpose

1. Read applicable product/UI guidance and actual component/feedback owners. Read
   `DESIGN.md`, state specifications, or motion tokens where adopted; missing optional
   documents do not create a requirement for a new specification or state.
2. State the communication purpose: state indication, action feedback, spatial
   relationship, change explanation, or prevention of a jarring transition. Remove or
   omit motion with no purpose unless an approved contract explicitly requires it.
3. Match motion cost to interaction frequency and familiarity. Keep keyboard-driven
   and high-frequency actions immediate; do not add decorative delay to routine work.
4. Preserve the repository's established motion vocabulary. Do not introduce a new
   library, timing scale, easing system, or visual style for one local change.

## Implementation Checks

- Provide immediate, unambiguous feedback for loading, success, failure, selection,
  expansion, dismissal, and disabled actions that the changed flow materially uses.
- Specify transitioned properties; do not introduce `transition: all`. Do not expand
  the task merely to remove unchanged occurrences outside the authorized scope.
- Prefer the shortest duration and least movement that communicate the change. Exact
  timing, easing, spring, scale, and displacement values come from repository contracts
  or task evidence, not a universal personal preference.
- Prefer transform or opacity when they preserve the required layout and semantics;
  do not rewrite necessary layout behavior merely to satisfy that preference.
- Keep rapid, reversible, or gesture-driven interactions interruptible so a new input
  can take control without waiting for a stale sequence to finish.
- Respect reduced-motion preferences when movement is material, preserve focus and
  keyboard behavior, and gate hover-only effects on devices that support hover.
  When reduced-motion overrides affect measured or positioned overlays, inspect the
  effective transition properties and verify actual geometry and interaction lifecycle
  with motion disabled. A near-zero global duration may still animate synchronous
  positioning writes; choose the correction at the existing owner rather than assuming
  shorter duration is equivalent to no transition.
- Avoid animation-only wrappers when an existing semantic or state-owning element can
  own the same effect without changing layout, accessibility, or reuse boundaries.

When loading or request feedback is applicable, reuse the project's public component
and approved copy, placement and behavior for the relevant scope: whole page, region,
or initiating action. Do not add a second spinner, overlay, wrapper or disabled state
without an accepted need. Keep unrelated controls available unless the approved flow
blocks them. Terminate pending state on the matching success, empty, failure or
cancellation path; older work must not alter a newer request's feedback.

## Multiline And Long Text

- For each affected text field, use the project-owned input or textarea that matches
  the accepted single-line or multiline behavior. Confirm limits and counting units
  with the native contract; distinguish character, grapheme and byte limits where
  they differ. Cover paste and IME composition; do not submit, search, count final
  input or cut a composing character prematurely. Retain allowed line breaks and
  spacing through edit, validation and save/readback. For unsupported content or excess
  input, follow the approved handling and preserve recoverable input; do not silently
  trim meaningful text or invent a limit.
- Define display separately for each consumer. Detail and edit must keep all information
  the task requires. Dense lists/cards may use approved wrapping, clamping or ellipsis;
  specify where the full value can be reached when it is needed, including on touch
  and keyboard. Do not depend on hover alone or truncate stored/transmitted values
  to fit a preview. Check long unbroken strings and multiple lines at narrow widths
  and large text sizes; avoid hiding adjacent actions or creating page overflow.

## Search Timing And Click Frequency

- Debounce typing-driven searches only where request cost or noise warrants it.
  Use project timing and trigger rules; keep input echo immediate and honor the
  approved explicit Search/Enter and clear behavior. Cancel or invalidate queued work
  on clear or exit. Cancel or ignore older requests so neither a late result nor
  a late error or loading transition can replace the current query's state.
- Use click throttling only for an action whose repeated invocation is harmful;
  keep its first valid activation immediate and scope it to that action/target.
  Unrelated controls and legitimate independent actions remain usable. For writes,
  use the shared synchronous admission guard described below and native idempotency
  where required; a timer or loading appearance alone cannot prevent duplicate writes.

## Interaction State And Admission

For affected controls, distinguish transient hover/press, visible keyboard focus,
persistent selection, business-disabled, and request-pending states. Preserve the
existing component/library state owner and applicable semantics; a palette override
or pointer cursor does not establish complete feedback across its variants.

- Follow the accepted submit behavior for validation, enablement, feedback, and recovery. For a flow that validates on click, keep the authorized submit action reachable before validation. Prevent duplicate writes where overlap has side effects. Use the original request identity for any approved retry or status readback after an uncertain write.
- Trace every reachable activation path for an async write: click, native form submit,
  keyboard activation, and alternate retry/action entrypoints. When overlap would
  duplicate a side effect, admit synchronously at the shared handler owner before
  awaiting work, release on terminal success/failure, and keep retry reachable. Reuse
  an equivalent existing guard; do not add locks to harmless synchronous controls.
- Keep business-disabled confirmation separate from request-pending interaction.
  Apply the accepted pending-dismissal policy at the actual dialog/Drawer owner,
  including Close, Escape, mask, Cancel and nested paths, not merely a footer button.
  An unavailable business action does not itself justify trapping dismissal.
- When a keyboard action opens or replaces a focused surface, trace originating
  keydown/default activation through focus transfer and the resulting click/submit.
  Prevent an evidenced unintended default at its owner; preserve legitimate Enter,
  Space, form submission and library keyboard behavior rather than blanket blocking.
- Verify field labels reach the rendered control's accessible name, including
  controlled fields outside automatic form registration. Use the stack's existing
  association mechanism, with unique control IDs when explicit label binding is needed.
- On failure, preserve useful input, expose recoverable feedback and release admission;
  distinguish retry from close/reopen reset. Verify focus after the actual close
  transition settles before introducing custom restoration or trapping code.

## Validation

Source inspection proves declarations and ownership only. For changed interaction
families, exercise the applicable variant × state × surface/theme combinations on
rendered maintained components; include selected+focused and pressed states when
reachable. A passing solid-primary control does not prove outlined, link, danger,
menu or elevated-surface variants. Use focused dispatch/readback assertions for
reentrant actions; loading/disabled appearance alone does not prove single admission.

Source inspection alone does not prove runtime behavior. Exercise the affected states
and rapid repeated input at the relevant viewport when timing, interruption, spatial
continuity, hover capability, or perceived feedback is part of acceptance. Record
reduced-motion behavior when applicable. If runtime evidence is unavailable, report
the affected behavior `Not verified`; do not claim interaction or motion quality from
build, lint, typecheck, or static CSS alone.

## Shared Motion Policy And Overlay Lifetime

For an authorized motion-unification change, resolve one application-level policy
from the accepted preference, system setting, page configuration and capability rules.
Keep their precedence in the project contract. Do not copy another project's modes,
frame thresholds, sampling windows, cache lifetimes or durations as defaults. An
adaptive policy needs its actual measurement capability before accepting a cached
result; capability absence and sampling cancellation must preserve the contracted
fallback rather than manufacture frame evidence.

Trace consumers beyond route transitions: application-root state, body/teleported
library overlays, feedback, collapse/scroll behavior, and JavaScript-driven charts or
scrolling. Keep meaningful loading/wait indicators, positioning, triggers and business
requests intact. Test the entering and leaving first frames: a near-zero duration may
still leave opacity, transforms, height, delay or hit-testing in a transitional state.

Treat reusable code and an open form as different lifetimes. A cached module or shell
may survive; each opening still needs its own target, draft and request generation.
Invalidate the closing session at the actual close/deactivation boundary, retain any
required leaving snapshot, and release the parent's open intent at the contracted
completion event. Inspect the library's real close/closed/model-update order. Old
completion callbacks and late imports/responses must not close, populate or reopen a
new session. Cover both animated and immediate-close modes, including close during
load, rapid reopen and KeepAlive departure/return.
