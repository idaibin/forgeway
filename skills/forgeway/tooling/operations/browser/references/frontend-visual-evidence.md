# Frontend Visual Evidence Protocol

Use this protocol when a selected visual source materially controls frontend
appearance or when a review claims visual completion. It joins specification,
implementation, browser evidence, audit, and fixed-basis review without changing
their owners or mutation boundaries.

For focused geometry or overlay-interaction acceptance without a selected visual
source, use only the applicable [runtime coverage](visual-runtime.md#required-runtime-coverage)
items and the existing project evidence format. That path does not require a
selected-source comparison or the structured visual-completion artifact.

This reusable protocol, its schema, validator, and committed examples are
project-neutral: they contain no project, brand, page, domain-field,
design-platform, or business defaults. Real source identities, paths, component
names, URLs, copy, data roles, measurements, and approval facts belong only in a
task artifact. A validating example demonstrates structure and evidence semantics;
it never supplies a reusable target contract for a project.

## Contents

Load only the sections applicable to the current responsibility. Use the [handoff](visual-handoff.md) for structured validation and the [completion rule](visual-capture.md#completion-rule) before claiming closure.

- [Owner Gates](#owner-gates)
- [Evidence Levels](#evidence-levels)
- [Selected-Source Freeze](#selected-source-freeze)
- [Delta And Implementation Mapping](visual-runtime.md#delta-and-implementation-mapping)
- [Runtime Comparison Gate](visual-runtime.md#runtime-comparison-gate)
- [Shared Component Before And After](visual-runtime.md#shared-component-before-and-after)
- [Required Runtime Coverage](visual-runtime.md#required-runtime-coverage)
- [Degraded Evidence](visual-runtime.md#degraded-evidence)
- [Handoff Artifact](visual-handoff.md#handoff-artifact)
- [Focused Correction And Evidence Reuse](visual-handoff.md#focused-correction-and-evidence-reuse)
- [Capture Closure And Restoration](visual-capture.md#capture-closure-and-restoration)
- [Completion Rule](visual-capture.md#completion-rule)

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
