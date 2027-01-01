# Frontend Implementation Checklist

Use the context and validation sections for frontend implementation. Read other
sections only for the changed behavior; a copy-only edit does not activate layout,
framework lifecycle, API, or native-runtime checks. Review remains with its owner.

## Contents

- [Required Context](#required-context)
- [Project UI Guidance](#project-ui-guidance)
- [Contract Freeze Gate](#contract-freeze-gate)
- [Reuse-First Gate](#reuse-first-gate)
- [Stack And Structure](#stack-and-structure)
- [Framework Profile](#framework-profile)
- [DOM And Layout Ownership](#dom-and-layout-ownership)
- [Styling](#styling)
- [Behavior And Contracts](#behavior-and-contracts)
- [Validation](#validation)
- [Review](#review)

## Required Context

- Read relevant repo guidance first.
- Run `git status --short` before edits.
- Identify actual package manager, scripts, frontend app boundary, target screen, route, component, framework, UI type, visual source, style system, and runtime proof requirement.
- Identify the frontend project class, pinned runtime/package manager, lockfile, dependency policy, script contract, directory/naming standard, and documented exceptions.
- Inspect only target page, component, route, service, hook or composable, store, type, style, shared UI, and layout owner files needed for the request.
- For a no-op or accepted-baseline confirmation, read the exact owner path and symbol
  plus the matching test or contract before validation. Report that owner identity and
  a current-basis focused result; reuse it when still applicable, otherwise run only an authorized
  check or report the gap. Static reviews do not run tests. A matching literal or passing check alone does not establish source-owner
  evidence without the owner and basis link.
- When the current record already matches the exact file, owner, and function, verify
  that target directly and do not invoke project mapping. For a cross-owner reuse/impact
  question, consume at most one bounded query from an existing compatible snapshot.
  If none exists, use bounded current-source discovery rather than scanning/rendering.
- Check existing imports and nearby patterns before adding libraries, aliases, icons, helpers, or components.
- For selected-source work, read the current product/UI slice, project-declared shared design/token owners,
  selected-source evidence, delta rows, and readiness. Stop on unavailable source,
  `Partial`/`Not Ready`, unresolved target viewport/state, or missing P1 asset owner.
- Map every applicable acceptance ID to owner file/component,
  reuse/extend/wrap/new, asset/data owner, and static/runtime verification before
  editing. Do not copy browser-computed current values into the source target.

## Project UI Guidance

Use this section only when creating/updating project UI guidance is in scope. Missing
optional docs alone do not require authoring or block a bounded implementation.

- Derive project facts from actual manifests, source, exports, configuration, and
  representative consumers. Separate observed conventions, proposed decisions, and
  adopted requirements; repetition in legacy code does not approve a known defect.
- Keep `AGENTS.md` concise: applicable scope, critical constraints, real component and
  style/token/feedback owners, naming conventions, relevant reference paths, and exact
  check commands with working directories. Keep full APIs and values in their owners.
- Record each hard rule's scope, expected behavior, and verification method. Preserve
  explicit project requirements; select ordinary implementation details within task
  authority rather than requesting approval for every missing preference.
- Extend existing docs first. Add nested instructions only for genuine subtree
  differences. Verify the selected client's discovery/inclusion behavior; a linked
  document is not automatically loaded and no precedence rule is universal to clients.
- Do not fabricate commands, existing paths, supported themes, or passing checks.
  Identify real gaps and unrun checks; an authorized proposed command remains proposed
  until implemented and exercised. Verify referenced paths after relevant changes.
- Treat external design-system guidelines as references. Adopt only applicable rules
  within scope; preserve project behavior and required platform/accessibility
  semantics instead of importing another product's copy, palette, feedback policy,
  directory layout, or performance thresholds wholesale.

## Contract Freeze Gate

- Before the final freeze, run a bounded search of the target owner, analogous
  consumers, reusable component/service/store owners, and nearest focused check. Then
  record the smallest executable contract for the target slice: a task-local revision,
  observable acceptance, explicit non-goals, governing authority, affected
  owner/consumer, reuse decision, and the focused check that can fail before the change.
- Record a reproducible verification basis: target surface and environment, starting
  state, input/action, expected postcondition, decisive source/config/artifact
  identities, controlled variables, and known confounders. Keep task-specific values
  local to this basis; do not promote them into universal defaults.
- For repeated visual or interaction symptoms, freeze one selected-source basis with
  route, viewport, theme, data and state. Resolve shared shell, overlay, component and
  library owners before page rules; keep only proven page exceptions local and return
  unresolved shared-contract conflicts to their owner before editing.
- Freeze the navigation path after verifying the owner and decisive chain. Do not repeat
  map queries or broad source discovery after freeze unless current source contradicts
  the basis or a real check failure exposes an ownership error.
- For API-backed behavior, resolve from the native contract and current call chain only
  the fields changed by, depended on by, or decisive to acceptance: applicable method
  and path, request placement and omission/default rules, trigger/cache timing, success
  and business-error semantics, permission/data scope, representative caller, and the
  owner of required runtime proof. Unchanged non-decisive fields inherit the current
  verified owner; a local UI-state fix does not require an unrelated backend survey.
- Treat documents, backend handlers/DTOs, generated clients, current adapters, and
  screenshots as different evidence layers. Use the repository-declared authority;
  when they conflict, stop the affected implementation and name the field and owner
  that must resolve it.
- Do not preserve a guessed or obsolete contract through a safety fallback. A fallback
  is allowed only when an existing reachable consumer, durable compatibility rule, or
  explicit product contract requires it and its activation is testable.
- A user correction that changes scope, acceptance, or an interface field creates a new
  task-local freeze revision. Reject in-flight or delayed delegated results that target
  the old revision. Inventory and reconcile any old-revision hunks already landed in
  the Worktree before new implementation starts; do not turn the revision into a
  repository schema, durable authority, or migration mechanism.
- If work is delegated, allow only one active implementation owner for the same mutable
  slice. Combine adjacent implementation and diagnosis, keep an independent reviewer
  read-only, and reconcile the owner's canonical result with the actual Worktree diff
  before any successor continues the slice.

## Reuse-First Gate

For repeated screens, trace the public component, class/token and page state owner across two consumers. Check an accepted exception, computed appearance and actual keyboard/pointer behavior. Prefer user-facing locators to incidental private classes. Check initial, loading, empty, error and recovery states against approved copy. Exercise draft cancel and save/reopen, long content, focus return and reduced-motion settings where applicable. Check that decorative motion cannot delay the next available action or leave an overlay intercepting input.

- Apply the [Required Context](#required-context) owner/basis branches first; use a current project mapping inventory or bounded current-source discovery only when those branches require it.
- Search relevant routes, pages, layouts, components, hooks/composables, services, stores, shared UI, tests, exports, and symbols before creating anything.
- Classify candidates as:
  - direct reuse: behavior and ownership already match
  - reference-only: adapt the nearest structure, naming, props, state, styling, and tests
  - unrelated: similar name but different ownership or behavior
  - `Not found`: no relevant implementation exists
- Prefer direct reuse, then adaptation. Create new only when both are insufficient, and record the ownership/behavior reason.
- Place new files in the existing directory and naming convention; do not create parallel `components`, `shared`, `common`, `ui`, `hooks`, or service layers.
- After implementation, search again for accidental duplicates, obsolete predecessors, competing exports, and stale references.

## Stack And Structure

- Confirm whether the project uses React, Vue, Next.js, Vite, TanStack Router, TypeScript, Tailwind, Ant Design, shadcn/ui, CSS modules, Less/Sass, desktop webviews, project-local components, or a deliberate mix.
- Keep page files consistent with existing thickness. Move logic only when the local pattern already uses hooks, services, helpers, or feature components.
- Put new files in the established layer. Use framework-native and repository-defined names such as React Router `routes`, Next.js `app`, Astro `pages`, or project-specific equivalents; do not mix `pages`, `views`, and `routes` casually.
- When repository standards define canonical names, use their plural directories and file-case rules for new work. Do not mass-rename existing paths during an unrelated feature.
- Reuse existing request helpers, response unwrap helpers, route builders, permission checks, form wrappers, table wrappers, modal/drawer patterns, icons, and interaction helpers.
- Extract a shared component or package only after identifying real consumers, named ownership, stable props/API, shared tests, and consumer validation.
- Preserve path aliases and import ordering conventions.
- Keep local UI state local unless the app already uses a global store or route/query layer for the same responsibility.

## Framework Profile

- Select React, Vue Composition, Vue Options, or Repository-native Other from manifests, file extensions, imports, and nearby code.
- Apply only the selected rules in `framework-profiles.md`; do not cross-apply lifecycle, state, routing, or component semantics.
- Preserve async component, error-boundary, suspense/loading, and cache/keep-alive contracts already used by the target feature. Mark runtime behavior `Not verified` when it is not exercised.

## DOM And Layout Ownership

- Identify the owners before editing nested layouts:
  - app/window shell: global chrome, toolbar, app background, global clipping, modal host
  - content container: shared page inset and broad viewport bounds
  - page root: shared page/layout component providing grid/flex and transition semantics
  - panels/regions: local bounds and spacing
  - inner content: the one intended scroll or overflow owner
- Choose an existing shared layout component and its supported composition API before adding structure. Within shared implementation or its declared structural slot, each necessary DOM node must own semantics, layout, state, accessibility, animation, or reuse.
- Remove wrappers that only forward classes, group a single child, repeat page-stage or layout boundaries, or duplicate a local component boundary.
- Merge animation-only wrappers into existing shared semantic roots using their supported API. Native semantic markup/animation implementation stays in the shared component; never introduce a page-native `main` or `section` wrapper.
- Prefer Flexbox for one-dimensional row or column composition. Use the owning parent for `justify-*` and `items-*` alignment; do not add a child wrapper only to center content.
- Choose Flex or Grid based on the required alignment, sizing and wrapping. A one-dimensional Grid is appropriate when its track sizing fits the layout.
- Keep children adaptive with the project's grow, shrink, basis, wrapping, `min-w-0`, and `min-h-0` conventions. Avoid fixed widths/heights when the available space should determine size.
- Assign page-edge margin, padding, and inset to one owner. If the shell or content container already owns outer spacing, page roots and reusable components must not repeat it; components own internal spacing only.
- Assign each size, inset and scrolling constraint to the layer that owns it. Nested shrink constraints may be required for that scroll owner to work. Verify the final geometry and actual scrolling behavior.
- Keep one main scroll owner where practical. Fixed headers, sidebars, inspectors, and footers should not compete with the list or content region for overflow control.
- Avoid broad `overflow-visible` patches that hide unclear ownership. If overflow must be visible, name the owning region and keep scrolling somewhere else explicit.

## Styling

- Preserve existing layout, spacing, breakpoints, typography, palette, copy, navigation, component hierarchy, table density, and form density unless requested.
- Prefer existing tokens, class utilities, component props, variants, and style files over one-off inline styles.
- Prefer browser inheritance and cascade for font, color, line-height, and spacing context when the parent or design system already defines them.
- Consolidate repeated CSS declarations into the nearest owning class, component prop, token, variant, or shared style only when that does not broaden side effects.
- Keep one declaration source for each visual responsibility. Do not repeat the same spacing, sizing, alignment, typography, color, border, or overflow declaration in base styles, component styles, utilities, and late overrides.
- Remove duplicate class definitions and late CSS overrides after moving responsibility to the correct owner; do not leave stale patch rules that shadow the UI specification owner declarations.
- Apply only detected rules from `styling-systems.md`, including Tailwind, CSS Modules, Sass/Less, CSS-in-JS, Ant Design, or shadcn/ui when present.
- Use one named layout class, token, or CSS variable for business-specific geometry such as split-pane widths, toolbar offsets, or complex loader anatomy.
- Do not introduce a new UI kit, theme provider, global reset, styling configuration, token system, icon library, or visual scale for a local change.
- Avoid decorative UI, landing-page patterns, or marketing-style composition on operational/admin pages unless requested.

## Behavior And Contracts

- Preserve routes, query params, hash behavior, permission-hidden entries, payload fields, response shapes, loading states, and error handling unless the task targets them.
- Trace API changes through request helper, service, type, caller, and page state.
- For HTTP REST, trace the repository-native client/types -> representative caller
  -> UI states. Trace normalized OpenAPI and generated TypeScript client/types only
  when the repository already owns that pipeline or the task explicitly introduces
  it; otherwise mark those checks `Not applicable`.
- When generated contracts are active, verify one code-first or contract-first
  upstream authority; frontend declarations never become a second authority.
- Preserve nullability, optionality, enums, IDs, date/money representation,
  pagination, auth, success, validation/business errors, and compatibility intent.
- Remove touched hand-maintained DTOs only when the generated client owns the same
  contract and all consumers are migrated; do not leave competing type families.
- Keep form validation, controlled state, table pagination, sorting, filtering, modal lifecycle, and drawer lifecycle aligned with existing local patterns.
- For a page-level modal, Drawer, portal/Teleport, or overlay-host change, freeze the
  exact host/container, route, entrypoint, open state, and modal/non-modal contract.
  For modal surfaces verify background blocking and appropriate focus containment;
  do not add either to a non-modal sidebar by analogy. Verify affected entrypoints,
  nested selectors/popovers, stacking/clipping, dismissal, and the intended focus
  destination after closing.
- Distinguish pending, failed, successful-empty, populated, and background-refresh
  states before defaulting async data to an empty collection. When cached successful
  data remains valid during a refresh failure, keep it visible and report the refresh
  problem without replacing it with a false initial-error or empty state.
- Use semantic controls: buttons for actions, links for navigation, labels for fields, and visible focus states.
- Inside a form, give retry, cancel, reveal, menu, and other non-submit buttons an
  explicit `type="button"` (or the framework-native equivalent).
- Keep unrelated async owners in separate state and feedback regions. Do not
  conditionally replace a primary task's status with updater, telemetry, account,
  or other secondary-domain errors unless an approved precedence contract requires it.
- Do not silently change date, currency, locale, enum, or status-display semantics.
- For Tauri/Electron UI, keep shell, file, platform, and native API access behind existing IPC/command wrappers and surface command errors in the UI.

## Validation

- Order development validation by cost and proximity: inspect source and diff, use
  the documented target page through its existing service when runtime evidence is
  authorized, then run the smallest relevant check. Do not run a build by default;
  apply the task, necessity and side-effect boundary below.
- For consecutive UI, style, layout, copy, or local-interaction corrections, keep one
  accepted slice and one development service. Batch adjacent edits, then repeat
  `edit -> hot-reload settles cleanly -> exact route/state readback` for the affected
  states. Do not restart the service merely to create a fresh validation event.
- Open only the address declared by project documentation or its runbook. Where
  available, verify listener, working directory and target page identity. Do not start
  or restart a server, stop another process, or choose another port for validation.
  If the address is unavailable, uncertain or mismatched, leave page acceptance
  `Not verified` and report the documented service recovery condition.
- When authorized browser page readback is required, the browser operator owns opening the
  documented page and reading the affected route/state; the frontend implementer consumes and
  reports that result.
- For a one-owner local style, template, icon, copy, or similarly bounded component
  change with no API/state/public/shared/build/runtime impact, batch the edits and use
  the running dev/compiler diagnostics as the first signal. If they remain clean,
  finish with local diff inspection and `git diff --check`; tests remain `Not verified`.
  Do not add red tests or repeat checks by default. End the implementation phase here,
  then continue any already-authorized browser acceptance or review through its owner.
- Select focused checks and expensive-run preflight through the entry
  [Route Map](../README.md#route-map) and its applicable references; do not duplicate
  unrelated route gates here.
  A local build is not release or runtime acceptance.

- For selected-source visual work, capture and compare at the same viewport/state,
  read applicable computed geometry/style, and close when required coverage passes.
  Recheck after confirmed fixes or changed evidence; preserve any stricter project
  pass requirement. Do not duplicate a successful unchanged comparison.
- Independently inspect real assets and per-item fallback, font fallback including
  native controls, truncation, final contrast, section alignment, card dimensions,
  hover/focus, applicable loading/empty/error states, desktop target, and every key
  breakpoint named by the spec.
- Keep build/lint/typecheck and visual acceptance separate. Missing runtime coverage
  remains `Not verified` and prevents a visual-complete verdict.
- Keep the target acceptance surface fixed across implementation and runtime checks.
  A standalone preview or sibling route is separate evidence. For one unchanged
  observable acceptance, a second failure for the same cause stops the same-hypothesis
  patch loop. Preserve the diff and failure evidence and return to diagnosis; changing
  the slice or owner does not reset that history. Assess a new defect by its impact.
- For a causal fix claim, rerun the same observable acceptance against the artifact or
  runtime identity actually produced. Change one acceptance-decisive factor at a time
  where practical; otherwise list confounders and report only the observed outcome.
  Success, non-crash, build completion, or an agent terminal state does not identify
  the cause by itself.

- Run focused project-defined type, lint, test, formatter or route checks at a logical
  slice boundary, before handoff, or after a relevant error. A necessary local build
  may be part of authorized implementation and complete validation when an actual
  project gate or changed compilation/bundling risk requires it; a separate request
  containing the word "build" is not required. Honor the latest user and repository
  constraints, including an explicit no-build instruction. An unavailable page or
  generic desire for confidence is not by itself a reason to build.
- Before selecting a build, bundle or package command, inspect its actual scripts,
  nested hooks and outputs. Keep it within the authorized local scope and use the
  drift protections below. Unknown effects block that command until resolved;
  deployment, paid actions, real business writes or security changes require their
  own authority and are not granted by a validation request. Continue independent
  checks and report the blocked evidence layer rather than widening scope.
- Record development-page and build evidence as separate layers: hot-reload readback
  proves only the exercised runtime UI/interaction on the named page/state; a
  production build proves only that production compilation completed. Neither clears
  the other's gap. A required build layer without authorized evidence is
  `Not verified`; an unrequired build is `Not applicable`.
- Report only warnings reached by the selected validation path and relevant to the
  changed slice. Do not repeatedly surface unchanged build warnings when no build was
  required or rerun.
- Prefer non-mutating validation and use explicit fix/write commands only when rewrites are in scope.
- Snapshot branch-aware Worktree state before a validation command that may generate or rewrite files, then compare status and diff afterward. Classify new changes as requested source, expected task-owned generated output, validation side effect, or unrelated/user-owned work.
- Do not assume `build`, `check`, `dev`, or another read-like command preserved the checkout. Run a known writer in an isolated copy when practical. Never stage or retain validation drift merely because the command exited successfully; restore it only when the exact pre-state is known and the complete current diff is proven task-owned with no concurrent or mixed hunk. Otherwise preserve the diff and stop for the review profile ownership reconciliation.
- Use the browser operator when visual layout, interaction, responsive behavior, console errors, network payloads, or route behavior need web evidence.
- Use the desktop client operator when the task requires proof from a real Tauri, Electron, or native desktop window.
- Mark unchecked runtime, visual, responsive, console, network, accessibility, or permission behavior as `Not verified`.
- For an affected generated-client contract, clean-regenerate within the authorized
  scope, verify no unexplained drift, and run affected non-build checks. Build evidence
  follows the authorization rule above. Static typecheck alone does not prove
  backend conformance or runtime loading/success/error behavior.

## Review

- Check for duplicate imports, unused imports, dead components, parallel helper layers, inconsistent aliases, uncontrolled layout changes, stale override rules, and accidental global style impact.
- Check that every new page/component/helper has an explicit reuse/reference search result and new-file justification.
- Check wrapper necessity, Flex/Grid choice, parent-owned alignment, adaptive child sizing, and single-owner page-edge spacing.
- For added, reused, moved, renamed, or deleted routes, components, features, packages, or shared directories, verify manifests, exports, route generation, scripts, tests, CI/build/deploy paths, architecture/project-map docs, indexes, and stale references.
- Compare before/after DOM and CSS ownership: if a wrapper or rule disappeared, confirm its old responsibility moved to the correct owner or was truly unnecessary.
- Check that every changed line belongs to the requested frontend change.
- Check that post-validation status matches the reviewed task scope and that every validation side effect is safely restored only after exclusive attribution, or preserved and reported unresolved when concurrent or mixed ownership cannot be ruled out.
- Route final dirty-tree review, staging plan, specialist coordination, and commit readiness to the review profile; route actual staging, commit, rebase/squash, push, and delivery to the Git delivery profile.
