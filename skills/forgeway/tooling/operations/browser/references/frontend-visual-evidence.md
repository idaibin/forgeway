# Frontend Visual Evidence Protocol

Use this protocol when a selected visual source materially controls frontend
appearance or when a review claims visual completion. It joins specification,
implementation, browser evidence, audit, and fixed-basis review without changing
their owners or mutation boundaries.

For focused geometry or overlay-interaction acceptance without a selected visual
source, use only the applicable [runtime coverage](#required-runtime-coverage)
items and the existing project evidence format. That path does not require a
selected-source comparison or the structured visual-completion artifact below.

This reusable protocol, its schema, validator, and committed examples are
project-neutral: they contain no project, brand, page, domain-field,
design-platform, or business defaults. Real source identities, paths, component
names, URLs, copy, data roles, measurements, and approval facts belong only in a
task artifact. A validating example demonstrates structure and evidence semantics;
it never supplies a reusable target contract for a project.

## Contents

- [Owner Gates](#owner-gates)
- [Evidence Levels](#evidence-levels)
- [Selected-Source Freeze](#selected-source-freeze)
- [Delta And Implementation Mapping](#delta-and-implementation-mapping)
- [Runtime Comparison Gate](#runtime-comparison-gate)
- [Shared Component Before And After](#shared-component-before-and-after)
- [Required Runtime Coverage](#required-runtime-coverage)
- [Degraded Evidence](#degraded-evidence)
- [Handoff Artifact](#handoff-artifact)
- [Focused Correction And Evidence Reuse](#focused-correction-and-evidence-reuse)
- [Capture Closure And Restoration](#capture-closure-and-restoration)
- [Completion Rule](#completion-rule)

## Owner Gates

- The UI specification owner fixes the selected source, evidence limits, target viewport/state,
  traceable deltas, local-versus-shared ownership, acceptance, and readiness.
- The frontend implementer maps every applicable acceptance item to source ownership and a
  verification method before editing, preserves correct structure, implements P1
  structure/assets/typography/alignment before P2 polish, and closes the applicable
  runtime comparison and any required correction recheck.
- The browser profile captures source/runtime evidence and computed DOM/CSS facts at the
  requested viewport and state. It does not approve a source, change a spec, edit
  code, or decide the final verdict.
- The current-surface auditor uses this evidence for a bounded current-surface visual audit and
  leads with P0-P3 findings. It remains read-only and does not attribute findings to
  a change basis.
- The change reviewer checks the handoff and reachable implementation on its selected
  Worktree or immutable basis, attributes findings to that basis, and decides
  whether a visual-completion claim is supported.

## Evidence Levels

Use exactly these labels:

| Level | Meaning | Allowed claim |
| --- | --- | --- |
| `source-extracted` | Value comes from inspectable design metadata, annotation, local export, or accepted source file. | Exact only with source identifier and location. |
| `browser-computed` | Value comes from rendered DOM geometry, computed style, accessibility tree, or final color calculation at a recorded viewport/state. | Exact for that captured runtime only. |
| `visually-inferred` | Value is estimated from a visible image or side-by-side observation. | Directional comparison, never an exact verified token. |
| `proposed` | Value is a target adaptation not proven by the selected source or current runtime. | Contract candidate requiring named owner approval before implementation. |
| `Not verified` | Required fact or state was not observed with fit evidence. | Gap only; never completion proof. |

Every exact value must cite one or more evidence IDs. A screenshot alone cannot prove
exact CSS, font fallback, contrast, hidden state, responsive behavior, or component
ownership. A source file or SCSS declaration cannot prove the final rendered value.
For design targets, prefer a design tool's selected-element inspect/style panel or an
equivalent source annotation over visual measurement. Current runtime computed styles
prove only the current runtime and must never be copied into the selected-source or
target-contract column merely because the page looks close.

## Selected-Source Freeze

Before a visual contract or implementation starts, record:

- stable source identity, revision or image/frame ID, approval state and approver;
- rights/use boundary, redistribution status, explicit `use` and `ignore` scopes;
- target viewport dimensions, page/component state, locale, theme, zoom, and any
  scroll position that changes the visible comparison;
- available design evidence and its limitations;
- current runtime URL/surface and matching state when a runtime already exists.

Capture the selected source and current runtime in the same evidence round whenever
both exist. They must use the same target viewport and state for comparison. A crop
or scaled browser screenshot must record its transform and cannot silently become a
same-viewport artifact.

If the source cannot be viewed, approval is absent, a material state/viewport is
uncertain, or rights are insufficient, stop the affected visual slice. Do not
implement from a prose summary alone.

When a design element cannot be selected or inspected, a 200% visual check may help
compare alignment and hierarchy. Record it as `visually-inferred`; keep exact values
`proposed` or `Not verified`. Zooming a screenshot does not promote it to
`source-extracted` evidence.

### Fidelity for user-provided designs

Declare `selected_source.origin: user-provided-design` and prepare the
`design_fidelity.targets` checklist at specification time, including for new
pages that have no runtime yet. Use one target per required viewport and state
of the selected page. Each checklist target references its
`required_runtime_matrix` ID. Set `minimum_percent` only when the approved
threshold is stricter than 90%. Freeze row IDs, criteria, weights and critical
flags. Record outcomes and referenced final-pass browser evidence during review.
An approved noncritical exclusion needs an `exclusion_reason`; critical rows
must pass. The validator checks each target independently and counts passing
weight only when it has matching browser evidence. Existing handoffs without
a user-provided design remain readable.

For a Complete verdict, pass the separately retained approved spec-ready artifact
as `--approved-spec`; take it from the original approval/handoff, not from the
final report or a copy reconstructed by its author. Do not drop a known
user-design basis when the submitted record omits its origin. The validator
compares task, selected source and its usage rights, approved target contract
values, viewport/state matrix, threshold and checklist definitions. The final
report cannot lower the approved minimum comparison count. An approved exclusion
stays excluded with the same reason: neither excluding a new row nor scoring
an excluded row is allowed without renewed approval. On
browser-computed evidence, record `fidelity_target_id` and `fidelity_row_ids`
for the actual assertions covered. One evidence record may cover multiple rows
only when it demonstrates each one. The binding is mechanically checked;
the reviewer must still confirm the underlying browser evidence and approval.

When a user supplies a selected Lanhu frame or equivalent UI design, require at
least 90% design fidelity for each required page/state. Honor stricter project
requirements. Before implementation, the UI spec freezes source ID/version, target
CSS viewport, state and a finite checklist of the expected regions, order,
assets, geometry, copy and interactions. Each row has a stable ID, observable
criterion, weight and critical flag. Default to equal weights unless the selected
contract already fixes weights. Count repeated instances of one design pattern
as one row, exercising the applicable variants within that row.

Use passed weight divided by required weight, without rounding up. Failed,
missing and unverified rows remain in the denominator. Accept documented
not-applicable rows only when the source or approved scope supports them.
All critical rows must pass independently, including required regions, region
order and primary or explicitly depicted interactions. Record component reuse
separately and require each page to cite its approved public component,
asset and token owners. Extend an existing owner when suitable.

Mock and service data use the same page structure and component owners.
An API response fills the accepted regions; its grouping does not silently
change the hierarchy. Compare the actual handoff page with the selected source
at the same viewport and state after connecting the real data path, and repeat
affected comparisons whenever the data source changes the rendered structure.
Verify design states that require fixtures separately; do not substitute their
results for the real integration observation. Missing evidence leaves the
corresponding surface unverified and prevents a fidelity pass.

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
[reviewed evidence reuse](#focused-correction-and-evidence-reuse), for its declared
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

## Handoff Artifact

Use `frontend-visual-evidence/v1`. The package-local
`assets/frontend-visual-evidence.schema.json` is the machine-checkable contract. The
artifact is task evidence and defaults to a verified ignored
`.codex/artifacts/ui-<slice-id>/` location. Do not link it from durable UI indexes or
commit it under formal docs merely because it validates. Durable publication needs a
named team consumer, accessible source artifacts, schema/validator, drift policy,
revalidation owner, and retirement condition. Capture timestamps remain valid inside
the evidence artifact; they do not require dates or date-based versions in the UI
spec. The
artifact has a required `stage` and advances without inventing future evidence:

| Stage | Producer and allowed closure |
| --- | --- |
| `spec-ready` | the UI specification owner: selected source, evidence, deltas, and readiness only. No implementation/runtime/final fields. |
| `mapped` | the frontend implementer before editing: adds complete implementation mapping. No visual-review/final fields. |
| `pass-1` | the frontend implementer plus the browser profile: adds exactly one qualifying comparison pass. No runtime-coverage/final verdict. |
| `final` | the frontend implementer: adds qualifying comparisons, runtime coverage, and final verdict for review; a passing first comparison may go directly here. |

`Ready` requires an approved selected source and an empty blocker list. `Partial`
or `Not Ready` requires at least one explicit blocker and may exist only at
`spec-ready`; `mapped`, `pass-1`, and `final` require `Ready`. A producer must not
self-declare readiness to bypass pending, rejected, or unverified source approval.

Across its stages the artifact contains:

- selected-source freeze and evidence inventory;
- traceable delta rows;
- acceptance-to-owner implementation mapping;
- one or more runtime reviews, including any required correction or project rechecks;
- required runtime coverage;
- findings, fixed items, remaining gaps, `Not verified`, and final verdict.

Validate from an installed package without network or third-party Python modules:

```bash
python3 scripts/validate-frontend-visual-evidence.py <artifact.json> --artifact-root <runner-artifact-root>
```

When the original request or handoff establishes a user-provided design, a reviewer
validating a final verdict uses both artifacts:

```bash
python3 scripts/validate-frontend-visual-evidence.py final.json --artifact-root ./runner-artifacts --approved-spec approved-spec-ready.json
```

If the original approved file is unavailable, report the design closure as
not verified. Do not remove the option to obtain a passing result.

The package-local validator applies the JSON Schema plus cross-reference, stage,
viewport/state, evidence-level, and completion semantics. Validity does not prove the
truth of evidence or UI quality. Reviewers must still inspect cited artifacts and
reachable source.

Every delta comparison value must cite evidence matching its declared evidence level.
Directional `visually-inferred` observations may remain in the delta table with their
limits; they do not establish a comparison-pass finding or verified runtime coverage.
Each comparison-pass finding requires browser-computed evidence from the same pass,
viewport and state. Keep observations without that evidence directional or `Not verified`.
The selected-source and target-contract columns cannot cite `browser-computed` evidence as
their authority. Each computed check must cite browser evidence from its own pass. Each `verified`
runtime coverage record must cite final-pass browser evidence or explicitly reviewed
retained evidence under the rules below, tagged with the same runtime category,
viewport, and state. One geometry observation cannot satisfy assets, font, contrast, focus, states,
or responsive coverage.

## Focused Correction And Evidence Reuse

After a correction, recheck affected categories and runtime-matrix targets only.
Unchanged observations can close `final` coverage through optional `evidence_reuse`,
without recapturing them or changing their original pass, capture, category, bytes,
or bindings. Without this opt-in proof, the final-pass requirement still applies.
This is within-task reuse across recorded comparison rounds, not reuse across tasks,
unrecorded changes, target-contract revisions, or unknown runtime environments.

For each reused evidence ID, record `evidence_sha256` (canonical SHA-256 of the
entire original evidence object), the actual final `through_pass`, and a concrete
reason. It must remain cited by verified runtime coverage. A non-matrix observation
must have its original category-specific computed check; evidence of an open
finding cannot become a passing observation through reuse. Independent matrix reuse
is limited to `responsive_breakpoints`, with the original declared target and capture.

Every comparison from the observation's source pass through the final pass records
`reviewed_basis` with:

- `implementation_sha256`: a digest of the actual tested implementation snapshot,
  including relevant dirty patches, assets, dependency/build inputs and loaded-code
  identity. A branch name, version label, or clean HEAD alone is insufficient when
  the tested artifact differs.
- `contract_sha256`: canonical SHA-256 of the object containing exactly
  `selected_source`, `delta_table`, `implementation_mapping`, and
  `required_runtime_matrix` from this artifact. All rounds must match this contract.
- `environment_sha256`: a digest of the observed runtime inputs other than the
  implementation itself, including browser/runtime configuration, data, state and
  font availability. Relevant environment changes invalidate reuse.

Each later round additionally records `change_impact` for its immediately preceding
round, never just the first and final snapshots. It contains `from_pass`, canonical
hashes of both complete `reviewed_basis` objects (`before_basis_sha256` and
`after_basis_sha256`), and the reviewed source-diff bytes as a task-owned
`diff_artifact` with `diff_sha256`. Resolve those nonempty bytes through
`capture_closure.artifact_contents`, preserving relevant dirty/untracked and
artifact/build changes, not just the committed Git diff. For a genuine no-change
transition, retain an explicit comparison result identifying both equal snapshots.

The reviewer must inspect this complete actual change scope and its dependencies,
then set `scope_complete: true`, list all `affected_categories` and
`affected_matrix_target_ids`, and explain the impact in `reason`. Include indirect
shared-token, layout, asset, font, state/data and responsive effects. Empty affected
lists are permitted only for a justified no-impact comparison. Unknown or incomplete
scope is not an empty list: collect the missing basis or rerun the dependent checks.
If a category or target was affected in any intervening round, its old evidence is
ineligible even if a later round leaves it unchanged. Recheck it after its last
invalidation. Other independently unaffected evidence can still be retained.

Reusing font evidence while correcting local desktop card geometry therefore needs
fresh geometry evidence, a complete impact review excluding fonts for every change,
and original font evidence/capture closure. Reusing an unchanged mobile target also
needs its own original runtime capture and target fingerprint. Neither exception
replaces the final primary comparison or its canonical final restoration receipt.

The validator checks references, adjacent basis bindings, canonical hashes, retained
capture bytes, target/category exclusions and all intervening reviews. It does not
independently prove that a submitted diff is complete, that an impact judgment is
correct, or that source/environment digests describe the actual tested runtime.
Reviewers must inspect those facts before accepting reuse. Do not relabel old
observations or manufacture a fresh pass to satisfy the validator.

## Capture Closure And Restoration

Before capture, identify each assertion's existing result row and matching
screenshot. Reruns update only those rows, with one current result per case,
basis dimension, and evidence layer. Reuse identical screenshots by reference.
Do not persist duplicate per-run matrices, full JSON result exports, or raw DOM
and network dumps. Route any required raw diagnostic to owned expiring scratch.
Read back updated rows and screenshots before reclaiming superseded output.

`Complete` additionally requires `capture_closure`. It is a generic evidence
closure, not a product, page, or design-platform schema. For every design and
runtime capture in every comparison pass, it records the capture ID, pass, role,
artifact locator, manifest SHA-256, content-summary SHA-256, viewport, state, and
target fingerprint. Capture IDs are globally unique. Each review selects its
primary design/runtime records by capture ID, with matching pass and role; its
capture fields and non-matrix browser-computed evidence MUST match those records
exactly. Matrix evidence instead binds its declared target's runtime record in the
actual final review pass, or its unchanged original pass under reviewed evidence reuse. An additional matrix capture does not require another
comparison or a separate design capture.

Each closure record carries an embedded canonical `capture_manifest` and
`content_summary`; their SHA-256 values are computed from UTF-8 JSON with sorted
keys and compact separators, not accepted as caller-supplied labels. The manifest
must restate the capture ID/pass/role/artifact/artifact SHA-256/byte length/
viewport/state/target fingerprint; the summary must restate the capture ID,
artifact, artifact SHA-256, and byte length. The visual-review capture and its
browser-computed evidence MUST repeat their record's hashes and byte length;
matrix evidence repeats its own runtime record's fields. The canonical final
restoration receipt binds the review-selected final primary runtime, never an
additional matrix record chosen by capture-list order. Artifact locators MUST use
the task-owned `artifact://task/<task_id>/...` namespace. This protocol does not
read arbitrary local paths from evidence: missing or inconsistent records fail closed.
The target fingerprint is the same canonical SHA-256 computation over exactly
`viewport` and `state`, so a changed target with an old fingerprint is invalid.

For `Complete`, the project test runner owns the current result and the
screenshots it links. the browser profile executes the requested observation and returns
it to that runner without maintaining a second store. For new records,
`artifact_contents` lists each task-owned locator and its `sha256`. The test
runner runs the validator with `--artifact-root` pointing to its test-owned
directory. Files are addressed by the lowercase digest alone, without the
`sha256:` prefix or filename extension. Identical bytes are stored once per root.
The validator reads each distinct regular file and verifies its hash and length
without copying it or embedding bytes in JSON. Persist the current case results
and the files needed to validate them at the project's evidence owner. A source
diff required to revalidate accepted reuse remains with that receipt for its
lifetime. Keep other diagnostic files in expiring scratch. If the required
diff cannot be retained, collect fresh evidence for the affected case.
Carry the result and artifact locations through the runner's versioned receipt;
consumers follow the declared paths.
Legacy inline Base64 packages remain readable without `--artifact-root`.
A changed screenshot still invalidates its manifest, summary and receipt.

The closure target viewport, state, and fingerprint MUST match every primary
comparison capture. An additional capture is allowed only as a runtime record
actually referenced by valid final-pass or reviewed retained matrix evidence for a declared target;
its viewport, state, and fingerprint MUST match that target, with the same
artifact-byte, canonical manifest, and content-summary checks. Additional design
or unreferenced records do not qualify for this matrix exception.
A stale or substituted screenshot, structured evidence record, document,
or content summary therefore cannot be combined with another pass to claim
completion. Reviewed reuse retains its original pass and bindings rather than
pretending an old capture belongs to a newer pass. A target viewport/state/fingerprint mismatch is a closure failure, not
a visual exception.

`restoration_receipts` preserves prior restoration records as `superseded` when
needed, but exactly one receipt may have status `final`. Its ID MUST equal
`canonical_final_receipt_id` and it MUST bind the final runtime capture's pass,
target fingerprint, manifest SHA-256, and content-summary SHA-256. Old or
conflicting final receipts cannot jointly establish a final state.
The canonical final receipt also binds a non-empty operation ID, the raw
pre-capture browser state (`tab_id`, URL, viewport, and scroll), explicitly
authorized restoration actions, and a post-operation readback in that same
structure. The post-operation browser state MUST equal `before_state` exactly. Do not
change the compared browser state merely to manufacture matching readback. A mismatch
leaves the dependent restoration claim `Not verified`; any authorized corrective
action requires its own operation record and fresh readback. The capture
target viewport/state is evidence context, not the restoration target.
Its canonical SHA-256 is recomputed after excluding the hash field itself; a
receipt cannot establish finality by merely repeating a pass number.

## Completion Rule

Visual completion requires all of:

1. accepted source identity and traceable target contract;
2. complete implementation mapping for applicable acceptance items;
3. one qualifying same-viewport/state runtime comparison, plus any correction or accepted project rechecks;
4. computed geometry/style evidence for applicable exact claims;
5. desktop target plus every specified key breakpoint exercised;
6. no unresolved P0/P1 finding and no required category marked `failed` or
   `Not verified`.

A `Complete` artifact additionally requires an approved source, `Ready` readiness,
final-pass or explicitly reviewed retained `browser-computed` evidence matching the
applicable viewport/state for every verified runtime category, a passing final review, empty remaining-gap and
`not_verified` lists, closure of every P0/P1 finding, a consistent capture closure,
and one canonical final restoration receipt.

Otherwise report `Partial` or `Not Ready`. Final reporting lists fixed items, remaining
deltas, `Not verified`, changed files, evidence artifacts, validation, branch/commit,
and Worktree state.
