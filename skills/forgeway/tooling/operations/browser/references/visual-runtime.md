# Implementation and runtime comparison

[Visual evidence protocol](frontend-visual-evidence.md) · Map each requirement to its owner before editing. Use the applicable comparison and coverage gates after implementation.

## Delta And Implementation Mapping

The UI contract must include a delta table with one row per material difference:

| Field | Requirement |
| --- | --- |
| `acceptance_id` | Stable ID shared by spec, implementation, evidence, and review. |
| selected source | Value plus traceable evidence IDs. |
| current runtime | Value plus traceable evidence IDs or `Not verified`. |
| target contract | Exact accepted value or explicitly `proposed` value with approval. |
| priority | P0-P3 from user impact and blocking order. |
| owner | Project-declared shared design/token owner or page/component-local owner. |
| validation | Observable comparison, computed check, state, and viewport. |

Keep selected-source target and current-runtime values in separate columns even when
they happen to match. Never summarize current dimensions as an "already aligned" or
"safe to preserve" design target until independent selected-source evidence supports
the same value.

Do not change shared tokens for a single-page adaptation. Use shared
authority only when shared semantics, reusable component contracts, or cross-surface
rules actually change.

Before editing, the frontend implementer must map each applicable `acceptance_id` to:

- owner file and component/symbol;
- `reuse`, `extend`, `wrap`, or justified `new`;
- affected asset/data owner;
- focused static check and runtime verification method.

Pause implementation when the selected source is unavailable, the slice verdict is
`Partial` or `Not Ready`, a P1 asset is missing without an accepted per-item fallback,
or target viewport/state is unresolved. Preserve already-correct layout and ownership;
do not replace a working page wholesale to close local visual deltas.

## Runtime Comparison Gate

After implementation, complete one qualifying comparison:

Capture selected source and implementation at the same viewport/state; create a
reviewable side-by-side, overlay, or deterministic diff; read applicable computed
styles and DOM geometry; record findings and required runtime coverage. If all
applicable acceptance passes, close without repeating an unchanged comparison.

After a confirmed fix, repeat the affected capture and computed checks on the same
baseline and record the post-fix verdict. Recheck otherwise only when target/source,
runtime identity, state, or an unresolved concern invalidates existing evidence.
Preserve stricter accepted project requirements: when they require a minimum pass
count, record it as `required_comparison_passes`; omission means one. Do not invent
a higher count. An unresolved failure never becomes a pass merely by reaching a count.

Give new findings a stable `id` and reuse it across passes. An explicit ID occurs at
most once in each pass and keeps the same `acceptance_id` across passes. For compatibility with
older v1 artifacts, `id` remains optional; validators identify an ID-less finding by
its severity, acceptance ID, and stable occurrence order within each pass so two
findings on the same acceptance item cannot mask one another.

Every required runtime recheck needs new runtime evidence, not a static re-read. Keep
the design capture and implementation capture independently inspectable even when an
overlay/diff is produced. Record tool, viewport, state, zoom, scroll position, artifact
path/ID, and evidence limitations for every capture.

For screenshot comparison, also freeze the browser/client and build identity, device
pixel ratio when material, loaded fonts, locale/time zone, theme/color scheme, data or
fixture, and reduced-motion/animation state. Do not mask real product variability just
to stabilize a test. Exercise dynamic interaction separately from a static comparison,
and never update all image baselines merely to remove unexplained failures.

Whole-image RMSE, pixel similarity, perceptual distance, or another aggregate image
metric is diagnostic only. It may help locate drift but cannot independently pass or
fail the visual gate; critical states, assets, accessibility, computed styles, and
geometry require their own contract-bound checks. A numeric tolerance comes from the
accepted slice contract or baseline and is never inferred as a universal pixel rule.

## Shared Component Before And After

When a shared component changes across multiple pages, make the comparison usable
for someone who needs to locate each change on the actual page.

1. Inventory each consumer by page route and visible interaction path. Record the
   component variant and the steps needed to open any tab, drawer, or dialog. Mark
   conditional, disabled, and unreachable entries separately.
2. Pin the before revision and after source fingerprint. Use an authorized isolated
   checkout or a reversible switch that preserves local changes. When both versions
   need the same local endpoint and browser session, serve them sequentially, verify
   which source each service is running, and restore the intended working version.
3. Use the user-requested browser, profile, and login context. Read the actual
   viewport before interacting and before capturing. Use the same approved viewport,
   route, theme, and comparable data and interaction state on both sides. Record
   whether data came from the live service or fixtures, and note material drift.
4. Navigate through the actual product page and its controls. Capture the complete
   visible viewport so the reviewer can locate the component in context. Keep the
   original images and use an annotation or optional crop to locate the control.
   Component mounts can supplement isolated checks. Report them separately from
   page evidence and explain the blocker for every missing before/after pair.
5. Deliver one indexed comparison with paired full-page images, a visible locator
   for each changed control, and links to the original images. Include coverage
   counts and gaps. Check that each image exists, matches its recorded viewport,
   and shows the expected page state. Limit access to screenshots according to
   their data and account context.

## Required Runtime Coverage

Record each category as `verified`, `failed`, `Not verified`, or `not-applicable`, with
evidence IDs and a reason:

- real per-item assets and isolated fallback behavior;
- actual font inheritance and fallback, including native controls;
- truncation/wrapping/localization behavior;
- final composited foreground/background contrast;
- cross-section and main/sidebar alignment, including effective composed insets;
- card/control dimensions and hit areas; applicable scroll ownership, overflow and clipping;
- applicable hover, held press, persistent selection and visible keyboard focus;
- applicable loading, empty, error, permission, and disabled states;
- responsive behavior at the desktop target and every key breakpoint named by the
  slice contract.

Carry forward the affected acceptance IDs from the UI/implementation contract. For
nested containers, measure the composed inset and actual scroll owner; equal padding
values alone do not prove duplicate responsibility, and token use alone does not
prevent it. For affected overlays, verify their modal or non-modal contract through
Tab/Shift+Tab, Escape/dismissal, focus return, and background interaction/scrolling.
A Drawer name does not require modal focus containment or background blocking. Apply
the accepted active-overlay and dismissal rules; a static image cannot prove them.
Record geometry under the existing alignment/dimension categories and interaction
under `hover_focus` with acceptance IDs; no additional schema or all-pages matrix is
required. Unexercised applicable behavior remains `Not verified`.

For affected interaction colors, check actual component variants on their relevant
surfaces/themes, including combined states. Primary tokens may not own link, danger,
selected, outlined, or focus aliases; inspect the effective computed owner and alpha
composition. Compare text contrast with its text background, and non-text/focus
indicators with the relevant adjacent surfaces under the applicable contract. Do not
reuse one threshold for every role or treat a nominal opaque token as proof of its
rendered translucent indicator. Record sampled, inherited and unexercised coverage
separately; one component fixture or resting route capture is not a complete workflow.

The structured matrix, `capture_id`, and final-pass requirements in the next paragraph
apply only to the structured visual-completion artifact path. Focused geometry or
overlay-interaction acceptance uses the project's existing evidence format and
applicable requirements.

Freeze those required viewport/state pairs in `required_runtime_matrix` before runtime
acceptance. Each target has a stable ID and a canonical fingerprint of its viewport and
state. `responsive_breakpoints: verified` requires distinct browser-computed evidence
for every frozen target; repeating one viewport does not cover another breakpoint.
Matrix evidence must bind its target ID, viewport/state/fingerprint, and task-owned
artifact bytes. The selected-source comparison may satisfy one matrix
target; additional breakpoints use separately artifact-bound matrix evidence.
For `Complete`, each matrix evidence item must resolve by `capture_id` to a
final-pass runtime record, or its original runtime record under
[reviewed evidence reuse](visual-handoff.md#focused-correction-and-evidence-reuse), for its declared
target. The artifact locator, hashes, byte length, viewport/state, and fingerprint
must match. An unknown target cannot exempt browser-computed evidence from capture
closure.

Generic placeholders are not normal product assets. A fallback may cover one missing
or failed item only when the contract permits it; it must not replace all product
logos, thumbnails, covers, or QR codes.

Build, lint, typecheck, tests, source scans, or DESIGN.md lint do not satisfy the
runtime visual gate. They remain independent evidence.

## Degraded Evidence

When design collaboration tools block original export, local-network access, CORS, or
resource download:

1. retain the failed capability and exact limitation as evidence;
2. use only authorized visible screenshots, local exports, annotations, or supplied
   assets that remain available;
3. downgrade unsupported claims to `visually-inferred` or `Not verified`;
4. never switch silently to another visual source or call the unavailable original
   asset verified.

For a built-in browser or task-owned isolated Playwright context, choose the
applicable viewport without asking the user to choose dimensions, within verified
host control authority. For an existing local user browser, use its current viewport;
do not resize or block ordinary inspection merely to match a fallback size. An
explicit responsive or exact-viewport requirement still needs matching evidence;
otherwise mark only that dependent claim `Not verified`. Do not silently substitute
another surface for a user-fixed local route. Source/runtime comparison still needs
matching actual viewport/state and all required coverage.

Browser work must preserve user state. Record initial tab, viewport, zoom, scroll, and
target identity. Resolve viewport control permission from the effective host policy
and user authorization before using setters or lifecycle operations. A task-owned tab
does not establish isolation from shared browser state. When changes are prohibited
or their scope is unknown, observe passively and stop operations that could change
that state. Apply restrictions only to their named surface, operation, and task
condition; verify authority separately for other surfaces rather than extending a
scoped restriction globally. Restore and close only within the verified authority; report incomplete
cleanup without enlarging permission. Leave one explicitly identified delivery
tab/artifact in an inspectable state when requested.
