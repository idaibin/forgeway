# UI Specification Workflow

Apply [platform focus rules](../../../../standards/ui.md) throughout. Preserve native focus, existing keyboard paths and accessible semantics. On mobile and ordinary web surfaces, custom keyboard handling and dedicated keyboard checks require a project or task requirement.

## Contents

1. Candidate or visual source gate
2. Evidence boundary
3. UI contract challenge
4. Profile gate
5. Specification pass
6. Viewport acceptance matrix
7. Artifact pass
8. Evaluation and handoff
- [Shared Motion Policy Coverage](#shared-motion-policy-coverage)

## Candidate Or Visual Source Gate

Require either a source-grounded user-directed candidate or one selected source: a
user-selected Product Design result, supplied screenshot/mockup/frame, accepted
current surface, or accepted shared-system revision. For an unapproved candidate,
load `candidate-visual-direction.md`, create only the ignored candidate pair, and stop
`Not Ready` before formal specification or implementation handoff. Route actual
alternatives, generation, redesign, critique, or prototype work to the matching host
capability; route a named external-model send to `ask-ai`.

For a selected source, record its stable identity, revision, selection/approval
status, rights status, `use`, and `ignore` rules, then continue below.

A visual source proves appearance only. It does not prove exact tokens, component ownership, product behavior, API data, accessibility, responsive behavior, or runtime state. Resolve conflicts in favor of verified product facts and accepted live owners; do not silently repair the source by invention.

## Evidence Boundary

Record confirmed product facts, available data/actions/states, current component and token owners, explicit exclusions, unresolved questions, and the source revision. Mark each specification decision `source-extracted`, `browser-computed`, `visually-inferred`, `proposed`, or `Not verified`. Keep the selected-source target, current runtime, and accepted target contract in separate fields.

Resolve component and design-library mappings from live imports, wrappers, and
consumers before naming them. Never promote a concept-only component or feature into
the candidate, selected-source target, or product scope.
For each new page or visible UI slice, name the closest accepted page when one exists
and actual public component/style owner in the existing contract or handoff; reuse them
when they fit. If none exists or an owner does not fit, record that fact and reason
without inventing a reference or blocking unrelated slices.

When several surfaces show the same discrepancy, fix one comparison basis and trace
the shared shell, overlay, motion and component owner before writing page rules.
Bind route/entrypoint, viewport, theme/locale, data, start state, input and expected
end state; map content insets, component wrappers and design-library ownership.
Record only proven page exceptions; if the shared owner conflicts with the selected
source, keep affected slices `Not Ready` until that decision is resolved.

## UI Contract Challenge

After product facts and the selected visual source are fixed, resolve repository and
source evidence before asking a question. Challenge only a remaining decision that can
change layout or ownership, component/token mapping, required states or interaction,
responsive/accessibility behavior, or an executable UI acceptance result.

Connect those remaining UI decisions to their prerequisites and ask one bounded
current-frontier question at a time. When two or three meaningful mutually exclusive
UI outcomes exist, prefer the current host mode's native structured-choice affordance;
put the recommendation first and describe the visible consequence or principal
trade-off. If that affordance is unavailable, identify the limitation at its actual
scope and use concise numbered options; do not claim that the client as a whole lacks
the capability or that this profile created a native control. Record the selected visual
outcome and its exact contract mapping before recomputing the affected frontier.

Stop when the slice passes its UI contract gates; do not traverse its product decision
tree or reopen accepted visual direction. Route behavior, permission, failure
semantics, or product acceptance to the project product owner, and route visual alternatives or
an unselected direction to Product Design.

## Profile Gate

Choose **Feature Spec** unless at least one answer is yes:

- Must a shared semantic token be added, removed, or redefined?
- Must a reusable component's meaning, public variant contract, or state vocabulary change?
- Must several surfaces adopt a changed shared rule?
- Is an accepted shared-system owner being created, extracted, maintained, or evaluated?

If not, reference existing owners and keep the specification local. If yes, resolve
the project-declared shared visual guidance, token source, component contracts and
their affected consumers, then change only the owned specification. Shared changes
do not themselves authorize migrating those owners or creating `DESIGN.md`.

Choose validation from current project guidance, accepted contracts and consumers:

- A project-native authority keeps its existing location, format and checks. Plain
  CSS variables and component documentation need no Google format or token generator.
- Explicit Google `DESIGN.md` adoption activates the format/lint/diff profile in
  [the DESIGN.md contract](design-md-contract.md). A filename alone is not adoption.
- The additional `ui-spec-design-completeness/1` profile applies only when explicitly
  adopted or required by an existing accepted consumer. Its strict source/approval
  gates remain mandatory there; Google format adoption alone does not activate it.

Record which profile applies in the existing authority disposition, without adding a
registry. When no shared authority exists and establishing one is in scope, use the
smallest project-native contract supported by accepted decisions; resolve only a
material undecided format/owner choice. Existing files show current implementation,
not automatic acceptance. Preserve settled approvals and apply the project's actual
promotion requirements to proposed changes.

## Specification Pass

Translate the selected source into implementable decisions:

- page regions, hierarchy, layout/scroll/focus ownership, dimensions, density, overflow, and target sizes;
- semantic colors, typography roles, spacing, geometry, surfaces, assets, copy, and localization behavior;
- stable page-shell regions such as header, navigation, content, and overlays, including
  their ownership and responsive/scroll behavior without imposing universal dimensions;
- current components/tokens to `reuse`, bounded adaptations, and justified new declarations;
- loading, empty, error, populated, permission, validation, success, disabled, hover, focus, and reduced-motion behavior where applicable;
- state transitions, action ownership, feedback placement, and precedence between independent async domains;
- for changed interactive controls, distinguish hover, transient press, keyboard focus,
  persistent selection, business-disabled and request-pending behavior; specify
  applicable combined states, dismissal/retry expectations and focus destinations
  in the existing slice contract, without creating another matrix or global palette;
- responsive reflow, touch/keyboard targets, contrast, semantic structure, and acceptance assertions.

When Product requires input to survive a failed action, specify how the retained
values stay visible and reachable in the failure state: feedback placement,
overlay/scroll ownership, focus destination, and the enabled recovery action.
Bind assertions to the affected viewport/state and compare entered values before
failure, after feedback, and during the permitted recovery. Follow accepted
clear-on-failure and uncertain-outcome rules; UI must not choose retention or
retry policy. Missing Product semantics blocks only the dependent UI transition,
not already confirmed layout or unrelated states.

When SVG icons apply, load `svg-icon-system.md`. Keep shared icon-family semantics in
the project-declared shared visual authority and page-local role/placement/state mapping
in the Feature Spec. Exact viewBox, stroke, size, and color values require accepted evidence; the
implementation owner, not the UI specification owner, produces the SVG source.

For the primary task, specify only applicable task-completion geometry: critical
actions, scroll and overlay ownership, intermediate-width behavior, state geometry,
long content/localization, and focus/zoom/touch behavior. Treat exact measurements as
verified only when an accepted authority provides them; otherwise mark them proposed
or `Not verified`.

Do not infer exact CSS values or behavior from pixels alone. Trace exact values to live source or an accepted contract; otherwise label them proposed and require acceptance before implementation.

For asynchronous overlays whose controls load, fail, retry or become busy, specify
focus continuity across those transitions using the existing interaction contract.
Include initial focus, applicable Tab/Shift+Tab containment, focus when a control is
disabled/replaced, and the closing destination. Derive containment from actual
modal/non-modal semantics; do not impose modal trapping on every overlay. Map Product
recovery to visible feedback and reachable controls without redefining retry policy.
Where performance acceptance applies, identify visible states for first feedback,
usability and content completion; timing thresholds and sampling are not UI defaults.

## Viewport Acceptance Matrix

When a slice has responsive behavior or an explicitly bounded visual acceptance
scope, define one matrix in that slice's Feature Spec. A viewport entry is not
coverage by size alone: it pairs a size with the environment, UI state, assertions,
and source that authorizes the acceptance requirement. If viewport-specific
acceptance does not apply, record `Not applicable` and why.

| Tier | Size and orientation | Environment | State or fixture | Acceptance assertions | Evidence source and status |
| --- | --- | --- | --- | --- | --- |
| `required` | exact CSS viewport, orientation when material | browser/client, platform, zoom, theme, locale, or other material condition | named route plus loading/error/populated/permission or interaction state | observable layout, overflow, focus, interaction, and visual assertions | user requirement, accepted product/UI contract, or verified source; mark `verified`, `extracted`, `proposed`, or `Not verified` |
| `optional` | same fields as required | same fields as required | same fields as required | useful additional confidence, not a readiness gate | same evidence requirement as required |
| `excluded` | size/range and orientation if material | relevant known environment | state if exclusion is state-specific | why this is outside the acceptance scope | authority that excludes it and status; never write this as an unsupported-device claim |

Rules:

- Current explicit user viewport requirements override older specifications. Record
  conflicts instead of silently broadening or narrowing them.
- `required` entries are acceptance gates: implementation must preserve their
  contract, and the browser operator or the desktop client operator must exercise them when runtime
  verification is authorized. A missing required run remains `Not verified`; it is
  not silently satisfied by a screenshot at another size.
- `optional` entries are exercised only when the task's agreed budget permits. State
  whether each was run, skipped, or not authorized; skipping does not block readiness
  unless another accepted contract makes it required.
- `excluded` means only that this Feature Spec does not accept or reject the viewport.
  It does not permit a deliberate regression and does not claim the product lacks
  support there.
- Keep the matrix local to the affected slice. Do not hard-code a project's desktop
  sizes as a universal rule or duplicate this schema in the frontend implementer,
  the audit profile, the browser operator, or the desktop client operator; those consumers receive this
  matrix in the handoff and apply their own stage responsibilities.

For example, an Admin surface may require `1920x1080`, make `1440x900` optional, and
exclude mobile from this acceptance slice when the current user request says so. That
is an Admin-specific contract example, not a default for other products or slices.

For every material visual difference, add an acceptance-ID delta row with
selected-source value/evidence, current-runtime value/evidence, target contract,
priority, shared-or-local owner, and runtime verification. An inspect-panel design
value outranks screenshot estimation; a browser-computed runtime value never becomes
the source target. Define product-asset ownership and isolated fallback behavior.

## Artifact Pass

| Profile | Primary artifact | Optional dependencies |
| --- | --- | --- |
| Feature Spec, one slice | the repository's existing UI-spec location; otherwise `docs/ui/<slice-id>/spec.md` as a fallback | source annotations, component/token mapping, state matrix, acceptance checklist |
| Feature Spec, multiple domains | one short shared UI index plus one independently loadable contract per confirmed domain | only shared facts and per-slice links/status in the index |
| Design System Spec | the existing project-declared shared visual contract; `<design-root>/DESIGN.md` when adopted | feature-spec references and applicable owner approvals |

For multiple surfaces, apply [the multi-surface scope gate](multi-surface.md). Produce
only what removes a real implementation ambiguity. Update each shared decision in its
existing authority; keep live token values and component APIs with their source owners.
Do not create a parallel Design System manifest.

## Lint And Diff Gates

Run the checks required by the resolved authority and changed scope. Only for explicit
Google-format adoption, apply the following format checks:

Use the existing pinned local CLI from [the DESIGN.md contract](design-md-contract.md#cli-and-version-policy);
require network authorization only for a step that downloads a package or uses the network.
Reuse existing authorization where it covers that step. Run lint for every changed
Google-format file. Run diff against the previous accepted file for an update; record
diff as `Not applicable` for the first accepted creation instead of inventing a baseline.
If a required tool cannot run, mark the gate `Not verified` and keep the readiness result `Not Ready`
for dependent slices.

Official lint proves format only. Run the package completeness checker only for the
explicitly adopted `ui-spec-design-completeness/1` policy or an accepted consumer that
requires it. Preserve all of that profile's source, section, token and independent
approval gates; a local adopted check is not trusted approval. Other projects record
the policy as `Not applicable`, not as passed. A missing required check remains
`Not verified` and blocks only the dependent readiness claim.

## Evaluation And Handoff

Evaluate the supplied accepted contract against the requested assertions before
proposing changes. When it already satisfies them, return a bounded no-change
result. Missing implementation evidence does not erase clauses supplied in that
contract. Keep UI contract readiness, artifact publication, and runtime validation
separate: a preview or an untested browser state is not itself a UI contract
blocker. Name the specific missing contract evidence, such as an unresolved
component mapping, and mark actual file readback or runtime behavior `Not verified`
when it was not exercised.

Run per-slice gates for selected-source identity, revision, selection, approval, rights,
`use`, and `ignore`; product truth; required state; mapping; responsive and viewport
matrix; accessibility; overflow; and implementation budget. Use the evaluation
rubric's checklist for the full readiness criteria. When SVG icons apply, also run
icon owner, rights, family consistency,
render/state, safety, accessibility, fallback, and gallery-acceptance gates. Then
compare source fidelity, task completion, information structure,
interaction completeness, engineering fit, and evidence completeness. Emit one
readiness verdict per slice and derive the multi-surface result from the
[readiness checklist](evaluation-rubric.md#end-of-work-readiness-checklist).
Hand the unchanged per-slice viewport matrix, accepted artifacts, and unresolved gaps
to the frontend implementer, the audit profile, and the appropriate browser or desktop client operator; include traceability
and asset gates, and request runtime evidence from the operations owner after
implementation.

## Shared Motion Policy Coverage

When unifying motion, retain the project's accepted precedence among explicit user
choice, automatic assessment, system preference and page configuration. Specify the
unconfirmed/capability-missing state and which current or subsequent transition a new
assessment affects. Thresholds, durations and cache policy remain project decisions.
Map one policy owner to route content, teleported overlays and applicable scripted
animation consumers; record external embedded surfaces as separate owners.

For affected overlays, specify shell/mask/content readiness and entering/leaving first
frames, interaction availability, hit-testing and focus. Define close, close-complete,
deactivation and reopen outcomes independently of animation duration, preserving
loading indicators, dismissal confirmation and any required leaving snapshot.
