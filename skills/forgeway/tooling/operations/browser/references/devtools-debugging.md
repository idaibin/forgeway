# DevTools Debugging

## Contents

- [Request Readiness](#request-readiness)
- [Codex In-App Browser Debug Profile](#codex-in-app-browser-debug-profile)
- [Capability And Evidence Selection](#capability-and-evidence-selection)
- [Runtime Ownership And Non-Interrupting Operation](#runtime-ownership-and-non-interrupting-operation)
- [Readiness Then Red/Green Loop](#readiness-then-redgreen-loop)
- [State Safety And Cleanup](#state-safety-and-cleanup)
- [Return Contract](#return-contract)

Use Browser Debug Evidence only for a specified browser-layer failure on
localhost, a LAN development address, a test environment, a public page, or a
production page the user is authorized to inspect.

## Request Readiness

Fix these fields before operating:

- exact URL and environment;
- reproducible action sequence;
- expected behavior and observed symptom;
- relevant viewport, account, storage, cache, or input state;
- requested evidence and the red/green decision it supports;
- allowed state changes and explicit stop conditions.

Resolve required viewports in this order: exact user-supplied dimensions; an
accepted viewport matrix; an explicit repository convention; then one minimal
representative value for each category the user named (for example, one mobile
and one desktop value). Record that final choice as an assumption. Do not add
an unmentioned category or breakpoint coverage because it seems customary.

Route an unexplained or cross-system symptom back to the host diagnosis flow.
Do not use exploratory browser activity to invent a frontend, API, backend, or
database root cause.

## Codex In-App Browser Debug Profile

Apply [surface choice](local-browser-workspaces.md#surface-choice) first. This profile applies only to the selected in-app Browser.

Build the smallest debug plan from capabilities the active Browser actually
exposes:

1. establish the exact URL, route, viewport, and settled-page readiness state;
2. capture a before state using any exposed screenshot, DOM/accessibility, or
   route evidence;
3. inspect only the requested surfaces: DOM/accessibility; computed CSS, box
   geometry, layout, overflow, and clipping; Console; Network and loaded or
   failed resources; route/navigation; redacted cookies or storage/auth
   presence and scope; screenshot and viewport;
4. perform the exact authorized interaction once and capture the corresponding
   after state;
5. state one falsifiable hypothesis, run one deterministic observation or one
   separately authorized safe variable change, and classify the result red,
   green, persistent red, or inconclusive.

If the active Browser does not expose a requested surface, do not replace it
with a screenshot or inference. Mark the claim `Not verified`, record the
missing capability, and name the smallest additional evidence needed. Do not
switch to controlled Chrome, Computer Use, or system accessibility/coordinate
automation merely to fill a gap; those are distinct routes with separate state
and non-interruption requirements.

For performance capture, preflight the requested timeline/metric surface and record
browser/tool version, capture boundaries, frame/process ownership, sample identity,
observer overhead and dropped/truncated events when exposed. Return raw observations
and limitations against the testing owner's plan, not a budget verdict. Screenshots
cannot replace unavailable timing evidence. Network/CPU changes require verified
isolation and authority; effective host viewport policy still applies. Missing measurement
capability blocks only dependent claims.

## Capability And Evidence Selection

Preflight only the surfaces needed by the request:

| Surface | Direct claims it can support |
| --- | --- |
| DOM/accessibility | rendered elements, semantics, attributes, state, and deterministic selectors |
| CSS/layout | computed styles, box geometry, stacking, clipping, and responsive state |
| Console | client exceptions, warnings, logs, and browser policy errors |
| Network | request URL/method/status/timing, exposed headers, payload, response, and initiator |
| Cookies/storage/auth | browser-visible cookie and local/session storage presence, scope, and changes without exposing secrets; current auth only when directly bound to the active target |
| Route/resources/cache | navigation, redirects, loaded or failed assets, cache behavior, and browser-enforced CORS |
| Screenshot/viewport | visible state at the recorded viewport and time |
| Upload/download | selected source or resulting artifact and browser-visible transfer state |

If the active browser cannot expose a requested surface, mark that claim `Not
verified` and name the exact trace, HAR, console export, screenshot, or manual
inspection needed. A screenshot does not prove network, storage, or backend
state.

For repeated DOM/style observations, select the elements and properties required by
the current assertion. Capture one representative sample and report its byte volume
before scaling across routes or scroll positions. A full snapshot is justified by a
specific diagnostic need; avoid repeatedly serializing unchanged trees or embedding
the same full response in every observation. Preserve raw values needed for the
claim, and report capture limits to the testing owner without changing its oracle.

## Runtime Ownership And Non-Interrupting Operation

When this task starts a local runtime, create a small task ledger before launch:

- exact launch command, working directory, and task identifier;
- parent PID and any discovered child PIDs that belong to that launch, plus
  each process start time, executable or command, working directory when
  observable, and parent-child source;
- exact bound port or socket, when observable;
- task-specific browser profile and evidence/artifact paths.

Check the actual operation against host policy and user authority. Unknown or prohibited shared-state effects block the affected operation.
For controlled Chrome, Computer Use, system accessibility/coordinate automation,
or another visible/user-owned route, do not claim background safety from
headless terminology alone: require direct `background_safe` evidence or use
supported non-browser evidence and stop. Do not focus, move, resize, or reuse a
user-owned window as a fallback.

Before sending a signal, re-observe every candidate process and compare its PID,
start time, executable or command, working directory, and recorded parent-child
source with the ledger. A mismatch can indicate PID reuse, a detached orphan,
or another task's process: do not signal it and report it as not cleaned. A
port proves only that a listener is present or absent; never select a kill
target by port or a broad name/port scan. At completion, stop or remove only
identity-matched ledger-owned processes, profiles, and artifacts, then verify
their exact PIDs and recorded ports are gone when the tool can observe them. If
the caller started or owns the runtime, return the launch/cleanup responsibility
and any observed runtime identifiers to that caller instead of stopping it.

## Readiness Then Red/Green Loop

Keep setup readiness distinct from the requested product behavior:

1. Check the minimum readiness condition needed to run the stated reproduction,
   such as a listener, route response, or required rendered control.
2. If readiness is absent, record the direct setup fact. Retry only that
   readiness check a bounded number of times when it has no external side effect
   and no user-owned state is touched.
3. Once ready, run the product behavior sequence once per authorized attempt;
   a failed behavior assertion is red evidence, not a reason to repeat setup or
   action blindly.

Then run the red/green loop:

1. Reproduce the symptom without changing unrelated state.
2. Wait for the relevant hydrated, loaded, or settled page state.
3. Capture the smallest evidence set that proves the red condition, including
   the before state for any interaction under test.
4. State one falsifiable browser hypothesis.
5. Change one safe variable or run one deterministic observation.
6. Repeat the same steps and capture the corresponding after state plus green,
   persistent red, or inconclusive evidence.
7. Return direct browser facts, inference labels, missing evidence, and the next owner.

Prefer deterministic DOM, Console, or Network checks and a short repeatable
sequence over exploratory clicking. If reproduction fails, report the attempted
states and missing artifact instead of guessing.

For keyboard/focus symptoms, capture the event and focus sequence through the actual
transition settlement; an early locator becoming hidden does not prove restoration
failed. Distinguish focus moving to a background application control from the document
losing focus to browser chrome. When attribution is uncertain, a small native-control
comparison can test the hypothesis without changing product source. Keep such evidence
bounded to the observed browser, input sequence and runtime basis.

Separate source declarations, library defaults, isolated/stubbed component behavior,
real-route behavior and real API/persistence evidence. Bind captures to the actually
served build when stale assets could change the result. Record which previous checks
remain inherited and which changed states were rerun; route counts do not equal
workflow counts. Correct a demonstrated harness assumption before proposing a product
fix, and retain unresolved coverage as `Not verified`.

## State Safety And Cleanup

- Treat reload, cache/storage clearing, cookie edits, account or environment
  switching, form actions, uploads, downloads, and production data changes as
  separate operations; perform them only when required and authorized.
- Never reveal cookies, tokens, credentials, private payloads, or unrelated
  account data in retained evidence. Redact sensitive values while preserving
  the facts needed for diagnosis.
- Tag task-only probes, filters, screenshots, traces, tabs, runtime ledger, and
  temporary browser profile with a task-specific identifier. Remove disposable
  state when safe.
- Retain referenced evidence until it is embedded, archived, transferred, or
  accepted by the caller; then report retained and removed artifacts separately.

## Return Contract

Return the target/environment, Capability Snapshot ID, reproduction steps,
expected and observed behavior, selected evidence surfaces, red/green result,
one-variable experiment, direct browser facts, explicitly labeled inferences,
`Not verified` gaps, state changes, sensitive-data handling, artifact paths or
identifiers, runtime ownership/ledger, cleanup verification, and the caller-owned
next decision.

## Cached Portal Navigation And Timing

For a requested rapid-navigation/resize/cache acceptance, use a task-owned page and verify that viewport/network/debug controls are tab-scoped. Task ownership does not grant shared viewport control; apply effective host policy and verified user authority. Browser-wide viewport control is not safe isolation by itself. If independent isolation cannot be established, leave the affected resize check Not verified.

Capture the Network cursor before actions and read through complete event pages using consistent filters. Record endpoint, request identity, page/filter/page-size, status/terminal and truncation; redact proof/auth values and business content. A size-changing return may require a list refresh without repeating rankings; same-context return should be judged against its actual cache contract.

Exercise first entry, rapid departure, return after effective size change, pagination and same-URL cached return. Inspect visible list, page number and selected state together with request counts. Distinguish leaving before queued initialization from leaving after the request started. If browser automation reached only the second case, the first remains Not verified; do not replace it with a mock or script result. Browser back to a saved page query and a navigation button that resets the query are different operations.

When inspecting storage, read only the authorized key and report shape/count/restoration rather than secrets or raw records. Runtime encrypted-mode validation, actual logout and API writes require their own authorized operational boundary; source/Store tests are separate evidence.

For responsiveness capture, report first visible feedback, handler/queue/main-thread work and animation/presentation evidence separately. A fixed animation duration, 60 fps target or recording fps cannot prove smooth input. Compare traces with profiler overhead, frame/process ownership and deployed source identified; do not infer an embedded page is the AI widget from its URL alone.
