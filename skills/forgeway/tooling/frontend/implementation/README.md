# Frontend Implementation

## Entry Gate

Change only the authorized frontend slice. Read project guidance, the target owner,
and applicable Product/UI/DESIGN sources. Stop when a decisive behavior or visual contract is unresolved.
For test-only work, label provisional or current-behavior evidence; no complete PRD
is required. Record conflicts and continue independent checks without changing behavior.

## Route Map

| Request condition | Read | Result |
| --- | --- | --- |
| Author or maintain frontend Playwright journeys from a test plan or retrospective | [Playwright test authoring](references/playwright-e2e.md) | Runnable case mapping, observable assertions and evidence boundaries |
| New or changed UI copy/controls, selected design, or repeated interaction | [Visible UI change checks](../../repository/review/references/frontend-ui-regression.md) | Original authority, same-state comparison and public interaction owner checked for affected rows |
| Frontend source change | [Required context](references/checklist.md#required-context) before edits and applicable [validation](references/checklist.md#validation) after; reuse matching results | Scoped implementation and checks |
| Explicit project UI guidance create/update request | [project UI guidance](references/checklist.md#project-ui-guidance) | Evidence-backed project rules and checks |
| Product behavior, copy, page interaction, layout, or visual acceptance changes | [specification authorities](../../repository/audit/references/specification-authorities.md) | Owning contracts ready before source |
| Toolchain, dependencies, routing, stack migration, or render/effect semantics change | Relevant section of [stack guidelines](references/stack-guidelines.md) | Stack-specific constraints |
| Framework state, lifecycle, routing, or component API semantics change | Selected [framework profile](references/framework-profiles.md) | Framework-compatible change |
| Local or shared frontend loading, responsiveness, rendering or memory cost | [portal experience/performance](references/portal-experience-performance.md) | Business-preserving shared change and route coverage |
| No-op or accepted-baseline confirmation | Only the owner and matching basis in [required context](references/checklist.md#required-context); skip change-only routes | Exact owner-symbol evidence |
| Behavior/public seam, ownership, or quality concern applies | [behavior first](references/behavior-first.md), [codebase design](../../repository/shared/codebase-design.md), and/or [code quality](../../repository/shared/code-quality.md) | Scoped design/validation |
| Add, move or split frontend units, or touch mixed UI, state, data, side-effect or business responsibilities | [decomposition](references/decomposition.md) | Placement decided before edits; cohesive owners and preserved consumers |
| Styling system or CSS ownership changes | [styling systems](references/styling-systems.md) or [CSS governance](../../repository/shared/frontend-css-governance.md) for the changed concern | Scoped styling |
| Component consumption/composition, shared components/tokens, or layout ownership changes | [components/tokens](references/ui-components-and-tokens.md) or [layout](../../repository/audit/references/frontend-layout-governance.md) | Applicable visual contract |
| Text input/readback, search or click timing, loading or other interaction feedback, or motion changes | [interaction/motion](references/interaction-motion-quality.md) | Accepted text, timing, feedback and interaction checks |
| Visual direction changes | [visual direction](../../repository/audit/references/visual-direction-and-anti-slop.md) | Applicable visual contract |
| Accepted UI contract has a parameterized background | [components/tokens](references/ui-components-and-tokens.md), [interaction/motion](references/interaction-motion-quality.md), and [visual evidence](../../operations/browser/references/frontend-visual-evidence.md) | Contract-mapped component, fallback and target-surface evidence |
| User design or selected-source closure | [specification authorities](../../repository/audit/references/specification-authorities.md) and [visual evidence](../../operations/browser/references/frontend-visual-evidence.md) | Runtime comparison boundary |
| API/protocol or cross-boundary signal applies | [OpenAPI governance](../../repository/shared/openapi-contract-governance.md), [protocol contracts](references/protocol-contracts.md), and/or [project grounding](../../repository/shared/project-grounding.md) | Qualified integration work |

## Invariants

- Preserve [approved copy and feedback](../../../standards/ui-components-and-tokens.md#accepted-product-feedback),
  controls, layout and independent actions. Use the same UI with test data.
  Product/UI approval is not supplied by candidate specs or tests. Keep unknown-result
  locks on the originating action and target; never block unrelated actions.
- Reuse the closest accepted page and the public component/style owner. For a new
  visible slice, identify both; record any missing precedent or unsuitable owner.
  Preserve existing route/state/data ownership. For another module, apply the
  [scope rule](../../repository/shared/codebase-design.md#decision-rules).
- Remove code made obsolete by this change only with [unused-code evidence](../../repository/shared/code-quality.md#unused-and-dead-code).
  Keep uncertain consumers. Treat size as a review signal; split at an ownership,
  behavior, lifecycle, effect or verification boundary. Report instruction gaps
  to their owner; do not rewrite governing rules implicitly.
- No-op evidence names the exact owner path and symbol and the matching contract.
  Check only when focused current-basis evidence is missing or stale.
- Choose focused checks by changed risk and project gates; honor no-build limits.
  Product behavior, visual readiness, source/build, runtime, release and deployment
  are separate claims.
- Do not create visual assets, operate browser/client state, review, or mutate Git.
  Return evidence for already-authorized acceptance and delivery; switching owners
  requires neither a new task nor renewed approval by itself.

## Output Map

Report scope, authority, reuse decision, changed files/contracts, checks, evidence and gaps.

## Reference Map

- Use only the selected Route Map row and additional rows required by the change.
  Within a row, read only the references and sections matching the concern. Do not preload neighboring owners or full profiles.
- Read [frontend visual gate example](references/frontend-visual-gate-example.md) only when constructing visual evidence.
- Read [usage](references/usage.md) for triggers and boundaries.
