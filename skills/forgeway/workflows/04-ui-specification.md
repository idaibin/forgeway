# 04 UI Specification

## Stage contract

- Stage ID: `ui-specification`
- Contract version: `1.3.0`
- Applicability: `conditional`
- Semantic owner request: `ui.contract.specify`
- Maximum mutation: `artifact-write`
- Standards: [`UI`](../standards/ui.md), [`Frontend CSS and Markup`](../standards/frontend-css.md), [`Workflow Stage Contract`](../standards/workflow-stages.md)

## Purpose

Turn an accepted visual source or accepted current UI surface into a traceable feature UI contract. Preserve Product behavior, shared visual authority, target components/source, and runtime evidence as separate owners.

## Entry contract

- completed `product-requirement` result and explicit UI-lane applicability;
- one classified source condition: accepted existing design, accepted current surface, supplied source, candidate required, or no usable source;
- immutable source identity/reference, rights/use boundary, target viewport/state coverage, and evidence limitations;
- artifact-write authorization before durable UI or `DESIGN.md` changes.

## Procedure

Use the [UI specification profile](../tooling/frontend/specification/README.md) for the selected source condition. Standalone consultation and small changes follow the [UI standard](../standards/ui.md) without requiring this formal stage.

1. Recheck current product/source truth, routes, data/actions/states, shared visual owners, component library, and target runtime on the fixed basis.
   When a concrete method/prompt/interaction reference is needed, apply
   [optional Handbook lookup](../standards/project-capabilities.md#optional-handbook-references)
   to metadata first. Read only a useful selected fixed reference through the
   existing owner; a miss adds no call. Reference/candidate metadata does not replace
   source selection, rights, project components/tokens or runtime verification.
2. For an accepted source, record its identity, revision/hash, selection/approval, rights/use, `use`/`ignore` boundary, viewport/state coverage, and extraction quality.
3. For a new page without an accepted source, create only an ignored candidate UI spec plus complete generation prompt, route preview generation through an authorized capability only when requested, and stop for explicit human selection.
4. Identify the project’s accepted shared visual authority. Keep its public components, tokens, native CSS/docs or adopted `DESIGN.md`; a supplied design or shared semantic change does not authorize a migration. If none exists, resolve the authority with the owner before changing shared semantics.
5. If the project explicitly adopts Google `DESIGN.md`, bind the selected source to the candidate and run official format lint when creating or changing it. Require completeness results and host-trusted exact-hash approval only under the separately adopted [completeness policy](../standards/ui.md), before shared implementation. This does not replace ordinary source selection, authority, or artifact-write approval.
6. Resolve the feature UI contract for each independently accepted page/flow. Reuse the accepted contract and shared component behavior by reference; update only the required page-specific delta. Name the closest accepted page when one exists and the actual public component/style owner; reuse fitting owners. If none exists or an owner does not fit, record that fact and reason without inventing a reference or blocking unrelated slices. Define the applicable content, state-specific presentation and actions, layout differences (including responsive and overflow behavior where relevant), localization, reduced motion, assets, and observable acceptance under the [UI Standard](../standards/ui.md).
7. Preserve raw source evidence and a traceable source/current/target delta. Do not copy endpoint DTOs, implementation component APIs, props/events, or shared token values into page contracts.
8. Record the shell, page, panel/component, control, inner-scroll and overlay owners for each affected layout chain. Assign one page-edge inset and internal-gap owner per axis; require every rendered wrapper to keep a semantic, layout, scroll/layer, state/event, transition, ref/test or proven reuse responsibility.
9. Define the exact viewport/state/runtime Evidence matrix for implementation and verification. Build/lint or image approval alone cannot satisfy browser/client verification; later visual corrections update the contract before CSS and retain the original source evidence.
10. Return `Ready`, `Partial`, or `Not Ready` per slice and name each blocking owner and closure condition.

## Exit contract

A completed result MUST satisfy:

- `selected-source-and-rights-boundary-fixed`;
- `feature-ui-contract-and-states-resolved`;
- `viewport-accessibility-and-runtime-evidence-matrix-defined`;
- `ui-readiness-or-explicit-blocker-recorded`.

Return source identity, applicable design authority, feature UI refs, per-slice readiness, state/interaction/viewport/accessibility contract, delta rows, asset/copy decisions, required runtime Evidence, blockers, and `Not verified` limits.

## Stop states

- `input-not-ready`: Product behavior or UI scope is not accepted.
- `evidence-incomplete`: no usable selected/current visual source or required source identity/rights/coverage is available.
- `confirmation-required`: candidate selection, change of shared authority, or artifact write lacks its required authorization; under the adopted completeness policy, trusted approval of the exact hash is also required.
- `capability-unavailable` or `capability-ambiguous`: no unique source-inspection or UI-contract owner is available.
- `result-invalid`: returned source, contract, readiness, or evidence matrix does not match the fixed input.

## Resume and invalidation

Resume only when selected-source identity, design-authority hash, feature UI contract, viewport/state matrix, basis, and approval remain current. A source, shared design, accepted viewport/state, or product-behavior change invalidates this Stage and dependent implementation, visual comparison, runtime Evidence, and Review.

## Brownfield behavior

Existing project tokens, components, `DESIGN.md`, current pages, and selected designs remain authoritative. Extend the smallest feature UI contract; do not replace a design system because Forgeway entered the project. Pixel inspection may support `visually-inferred` evidence but cannot prove hidden states, accessibility, exact tokens, behavior, or implementation ownership.

## Validation

- Official format lint and optional completeness are distinct checks; follow the project’s selected authority and policy in steps 4 and 5.
- Runtime/browser/client checks occur in Verification, not this Stage.
- Stage registry and transition checks: `node tooling/workflow-stage.mjs validate`.
