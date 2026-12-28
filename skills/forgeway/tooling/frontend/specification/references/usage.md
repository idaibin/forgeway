# UI Specification Usage

## Use this profile for

- turning a selected Product Design result, screenshot, mockup, frame, or accepted current UI into an implementation-ready contract;
- grounding an unapproved candidate direction in current product/source facts and
  maintaining its complete local image-generation prompt before external exploration;
- specifying page/flow hierarchy, regions, states, transitions, responsive behavior, accessibility, assets, copy, and acceptance;
- mapping selected UI elements to current components and tokens or recording justified `adapt`/`new` decisions;
- preparing a bounded the frontend implementer handoff;
- changing shared tokens, component semantics, variants, state vocabulary, or visual rules through the conditional Design System Spec profile;
- extracting, maintaining, or evaluating an accepted shared UI contract without editing product source.

Using existing shared components does not activate Design System Spec. A normal page
or flow stays in Feature Spec and references the project's accepted visual guidance
and live component/token owners. Shared updates use those same owners; they do not
automatically adopt Google `DESIGN.md` or a new approval policy.

## Typical Chain

```text
candidate direction -> ui-spec candidate spec + complete prompt
  -> only if requested, authorized preview generation or named transport via ask-ai
  -> user-approved selected visual source
project-declared shared visual guidance + selected visual source + product facts -> ui-spec
  -> Feature Spec (references shared owners) -> dev-frontend
  -> Design System Spec (updates the existing shared contract) -> affected Feature Specs
  -> the browser operator or the desktop client operator -> the audit profile -> the review profile -> the Git delivery profile
```

A task with an already selected visual source may start directly with the UI specification owner. A
user-directed but unapproved direction may also start here to create the local
candidate pair; load [the candidate workflow](candidate-visual-direction.md). Only when requested, route
actual alternatives/generation to Product Design or the applicable image capability,
and named external-model transport to `ask-ai`. Start with the project product owner when
behavior, permissions, failure semantics, or product acceptance remain unresolved.
When only the UI contract remains ambiguous, resolve evidence first and ask one
material question at a time.

## Artifact Locations

Keep unapproved candidate specifications and full generation prompts under a verified
ignored path. For explicitly approved durable publication, follow [the UI documentation boundaries](documentation-boundaries.md):
keep shared visual semantics in their project-declared authority, write
Feature Specs to the project convention such as `docs/ui/<slice-id>/spec.md`, use the
same slice ID as related product facts, and never add another shared visual authority.

## Handoff Examples

- the frontend implementer: selected visual source and revision, target route/surface, facts, exact layout/state/interaction contract, current tokens/components to reuse, proposed deltas, responsive/accessibility rules, copy, assets, hard blockers, and acceptance checks.
- Compatible typed consumer: capability `ui.contract.specify@1.3.0`, exact immutable
  input/result basis, package-relative artifacts, hashes and byte lengths, validation
  results, source/approval bindings, and trusted actor identity as required by that
  accepted consumer. Keep token values in their declared source; the host adapter
  owns its own storage, traversal, and receipt protocol. Preserve a consumer's required
  Google-format or completeness contract rather than silently omitting its evidence.
- The browser operator: target URL, viewport/state matrix, exact assertions, console/network expectations, and screenshot paths after implementation.
- The desktop client operator: launch command, expected app/window identity, target size, fixture, assertions, and screenshot path after implementation.
- Product Design: only when no visual source is selected or the user requests new visual alternatives, image generation, critique, or prototype exploration.
- `ask-ai`: frozen candidate-spec and complete-prompt paths/hashes, named external
  recipient, allowed inputs, output contract, and explicit one-send boundary.

## Output Boundary

A UI specification proves that a selected direction has an explicit implementation contract. It does not prove visual exploration quality, source implementation, browser behavior, native-window behavior, accessibility, network behavior, or deployment.
Official DESIGN.md lint proves format only when that format is adopted. The separate
completeness result and exact-hash approval are required only for an explicitly adopted
`ui-spec-design-completeness/1` policy or an accepted consumer that requires it.
