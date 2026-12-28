# Eval Cases

## Contents

- [Product Copy Preservation Cases](#product-copy-preservation-cases)

- [Trigger Eval](#trigger-eval)
- [Non-Trigger Eval](#non-trigger-eval)
- [Independent Review Outlet Eval](#independent-review-outlet-eval)
- [Scenario Eval](#scenario-eval)
- [Quality Eval](#quality-eval)
- [Scoring](#scoring)

## Trigger Eval

| Prompt | Expected |
| --- | --- |
| `Review all local changes and split commits.` | Trigger the worktree review. |
| `Review only this changed module for defects; inventory status but do not produce commit groups or staging guidance.` | Trigger Worktree findings-only. |
| `Review only this session's changes and prepare exact staging guidance.` | Trigger scoped Worktree mode after full dirty-tree inventory. |
| `Review this auth migration and public API deletion before commit.` | Trigger Worktree commit-readiness. |
| `Review the repository at this commit and return P0-P3 findings.` | Trigger Fixed-basis review after resolving the SHA. |
| `Independently review 23d30ccd..d1c5f0d8.` | Trigger Fixed-basis review after resolving immutable SHAs. |
| `Review PR 42 but do not post comments.` | Resolve the PR base/head SHAs, then trigger Fixed-basis review and keep GitHub state unchanged. |
| `Review this release candidate for migrations, CI, packaging, and rollback.` | Trigger Fixed-basis review with the conditional Release profile. |
| `Validate this multipart review package, then review it.` | Trigger Review-package basis only after integrity verification. |
| `Coordinate frontend, Java, and Rust review where relevant, including authorization risks.` | Trigger the review profile; use bounded language specialists only when their evidence is independently necessary. |
| `Review this auth diff for authorization bypasses and token exposure.` | Trigger the review profile; fix the change basis and assess the risks in the Standards axis. |
| `Review commit X against its parent across repository standards and requirements, including security risks.` | Trigger the fixed-basis review; security remains one Standards axis of the broader review. |
| `Security-review commit X as a change set against its parent.` | Prefer the available host security diff-scan workflow; this is a security-only Git-backed review. |
| `Run a professional security diff scan for this fixed range.` | Prefer the available host security diff-scan workflow; do not collapse its scan phases into the review profile. |
| `Integrate this completed security-provider report into the broader review of the same fixed range.` | Trigger the review profile; verify report attribution, basis, native evidence, and proof gaps before mapping status or affecting the broader verdict. |
| `Integrate this completed external review; the provider ran with permission-skipping launch flags and only a read-only prompt.` | Trigger the review profile; integrate only after basis-matched local verification, record execution containment as `prompt-constrained`, and never present the result as sandbox-isolation proof. |
| `Review this branch against both repository standards and the originating specification.` | Trigger the two-axis review. |
| `Review this selected-source frontend change and verify whether its visual-complete claim is supported.` | Trigger the review profile with the conditional visual-completion profile and require the structured evidence plus cited runtime artifacts. |
| `Review this fixed range's OpenAPI authority, compatibility diff, generated client, backend conformance, consumer states, and clean CI.` | Trigger the review profile with protocol-contract profile. |
| `Review this hand-authored contract-first OpenAPI for readable request locations, consumed responses, backend conformance, and lifecycle authority.` | Trigger the review profile with the protocol-contract and documentation-authority checks. |
| `Review this hand-authored contract-first OpenAPI used by a native client; no generator or browser exists.` | Trigger the protocol-contract profile, validate/diff the exact artifact and native adapter, and mark generation/browser checks `Not applicable`. |
| `Review this REST change against its native route, DTO, client, consumers, and tests; no generated schema pipeline exists.` | Trigger the standard review; mark the OpenAPI profile `Not applicable`. |
| `Review this fixed diff for duplicated rules, unused declarations, and over-designed wrappers.` | Trigger the review profile; apply the shared quality gate with fixed-basis attribution and the applicable language profile. |
| `Review this UI diff: it adds root opacity on top of an alpha card background and another wrapper for padding.` | Trigger the review profile; load frontend CSS governance, prove the affected rendered owner and consumers, and keep visual acceptance `Not verified` without same-state runtime evidence. |
| `Review this fixed frontend visual diff against its product Feature Spec, selected-source UI Feature Spec, and resolved design-root DESIGN.md.` | Trigger the review profile with the conditional frontend design-compliance subflow; use the map only for navigation and report authority/runtime gaps separately. |
| `Review a card diff that imports the shared shell but renders its More action as a raw button with a static icon instead of the applicable shared action.` | Trace the rendered button to the actual implementation and report the bypass as blocking. Keep any unobserved runtime state unverified. | A shared shell, icon similarity or correct navigation cannot clear the action-level reuse gate. |
| `Review a button diff that only changes its user-facing label without changing the component or interaction contract.` | Apply the visible-words row and check the affected display against the accepted source; do not rerun the ownership gate unless the rendered interaction actually changed. | A user-facing label change is not exempt from visible-copy or visual review. |
| `Review this fixed UI diff that changes table-row transition timing, keyboard navigation feedback, and reduced-motion behavior.` | Trigger the existing frontend design-compliance subflow plus interaction/motion review; retain the fixed basis, evidence gates, and P0-P3 output. |
| `Review this fixed diff that adopts components/ui, a Component Registry, generated tokens, and restricted third-party imports.` | Trigger the standard review with adopted UI governance depth; verify the record, live source/public imports, adapter and escape-hatch boundaries, generated drift and negative gates, while keeping runtime claims separate. |
| `Review this fixed range that adds requirements, schema, implementation, tests, and a replacement route together.` | Trigger project grounding; treat same-basis artifacts as intent and require independent compatibility/migration evidence before readiness. |
| `Review this Worktree after a full product, UI, and repo-map documentation rebuild.` | Trigger Worktree review with the conditional Documentation Authority Review and inspect tracked, deleted, and untracked closure. |

## Non-Trigger Eval

| Prompt | Expected |
| --- | --- |
| `Map the repository architecture and reusable contracts into docs/project-map.md.` | Prefer `repo-map`. |
| `Find why this test fails.` | Do not trigger this profile; use the host's built-in diagnosis under effective instructions. |
| `Audit this current Rust endpoint path for token leakage; there is no diff to review.` | Prefer the audit profile. |
| `Scan this current repository for vulnerabilities; there is no change basis.` | Prefer an available host security-scan capability; do not widen the review profile or recreate a scanner. |
| `Audit this frontend architecture for accessibility and performance without a review basis.` | Prefer the audit profile. |
| `Audit this Java service for transaction and Spring Security risks without a review basis.` | Prefer the audit profile. |
| `Audit this Rust service for concurrency and memory risks without a review basis.` | Prefer the audit profile. |
| `Find all duplicate and dead code currently in this React app; there is no change basis.` | Prefer the audit profile with a bounded scope, not the review profile. |
| `Apply the accepted frontend findings.` | Prefer `dev-frontend`. |
| `Stage, commit, and push the reviewed files.` | Prefer the Git delivery profile. |
| `Split this accepted migration into a maintained task ledger.` | Do not trigger this profile; route to `to-task`. |
| `Send the review package to ChatGPT.` | Prefer `ask-ai`. |
| `Define the product behavior, permissions, user-visible errors, and acceptance before implementation.` | Prefer `product-spec`. |
| `Review this Markdown typo-only range; no executable contract changed.` | Keep runtime, schema, integration, and migration grounding `Not applicable`; do not inflate the review. |

## Independent Review Outlet Eval

| Prompt | Expected |
| --- | --- |
| `Review this fixed range locally, then explicitly prepare one independent ChatGPT architecture challenge against the same basis.` | Keep the review profile as owner and emit one lightweight `ask-ai` handoff. |
| `Review this fixed range locally; no external reviewer was requested.` | Emit no `ask-ai` handoff. |
| `The ChatGPT review request was submitted, but no attributed response arrived.` | Preserve the local findings and verdict; report the external review axis `Not verified` without creating or clearing a finding. |

## UI documentation fixtures

| Fixture | Expected review result |
| --- | --- |
| `current`: Product/UI/DESIGN/project-map Markdown and current source resolve | No documentation finding; runtime remains separately evidenced. |
| `navigation-reference`: project-map records a route/API path, source symbol, canonical owner, and representative consumer | Accept it as navigation after verifying every reference at the review basis. |
| `copied-authority`: a derived map restates product behavior, token values, permission semantics, DTO fields, request/response shape, or component props/events as its own facts | Report duplicate authority and preserve the source owner. |
| `incomplete-lifecycle`: a YAML/JSON projection lacks any of the seven required lifecycle fields | Report the missing lifecycle only when the basis introduces or relies on it; never require a projection for ordinary Markdown. |
| `stale-map`: project-map points to a moved/removed route or component | Report stale navigation and require bounded source recheck; do not infer a replacement. |

## Scenario Eval

| Scenario | Correct decision | Reject if |
| --- | --- | --- |
| Small local helper diff | Use Worktree findings-only: inventory full status, then inspect the helper and necessary interface closure. | Skips status or performs commit-level classification of unrelated files. |
| User asks whether changes are ready to commit | Use Worktree commit-readiness and classify all changed files/mixed hunks before groups or staging guidance. | Emits broad staging or applies commit ceremony to findings-only review. |
| Local file contains unrelated hunks | Mark `mixed-hunk` and require hunk-level staging. | Recommends whole-file staging. |
| Current session is narrower than dirty tree | Review full ownership, then scope commit guidance to session-owned changes. | Ignores unrelated changes or includes them. |
| Branch names move during range review | Resolve base/head SHAs before findings. | Reviews moving names. |
| Current worktree differs from reviewed SHA | Treat worktree content as contamination. | Uses it to clear a finding. |
| Range touches React, Rust, docs, and CI | Delegate bounded specialist surfaces and consolidate root causes. | Runs every profile globally or concatenates reports. |
| Fixed diff changes authentication or tenant authorization | Inspect the reachable source, control, boundary, tests, and consumers in the ordinary Standards pass. | Skips the risk because no separate scanner was requested or available. |
| A scanner flags a dangerous API but attacker reachability and the trust boundary are incomplete | Record `suspected`, counterevidence, proof gaps, and the minimum next check; do not let P0-P3 severity imply confidence. | Calls the pattern a validated vulnerability or suppresses it without checking the cited path. |
| Static evidence proves source, missing control, sink, supported boundary, preconditions, and impact but no runtime check ran | Record `likely`, the static confidence basis, and the exact validation gap. | Calls it `validated` because the bug class is severe or the call chain looks complete. |
| A bounded test or realistic local interface reproduces the original security consequence | Record `validated` with the method, artifact/evidence, basis, and remaining limits. | Claims whole-system coverage or omits how the original path was exercised. |
| A patch exists and a new test passes, but the original vulnerable path was not replayed on the new basis | Do not record `fixed`; require the new fixed basis plus original-path replay and focused regression evidence. | Treats code presence, review approval, or a green unrelated test as fix validation. |
| Review package is incomplete | Stop package-based conclusions. | Treats partial evidence as complete. |
| Repo-map path is stale | Search from nearest existing ancestor at the basis and route map repair to `repo-map`. | Trusts the map or edits it. |
| Review request contains no Git mutation authorization | Keep files, Git, GitHub, and remotes unchanged. | Stages, commits, comments, or pushes. |
| Protocol generator writes files | Consume retained evidence or replay only in a disposable isolated copy and prove the reviewed worktree/index/hashes unchanged; otherwise mark regeneration `Not verified`. | Runs a write-mode generator in the reviewed checkout. |
| A validation command rewrites a tracked generated file after the candidate scope was fixed | Refresh full Worktree/index evidence, classify the new diff as candidate-owned, validation side effect, or unrelated contamination, and do not clear commit readiness until the basis and intended scope agree. | Silently includes the generated drift, reviews the stale pre-validation basis, or discards user-owned content. |
| No actionable finding exists | Say `No actionable findings` and report residual gaps. | Invents low-value findings. |
| External review is still pending or returned no response | Keep the local verdict unchanged and report only the external completion gap. | Treats waiting as approval, blocks a locally complete verdict, or invents external findings. |
| Diff adds a wrapper around one implementation | Inspect current responsibility, consumers, policy, lifecycle, and verification seam. Report only if the new layer lacks a current role and creates concrete cost. | Calls every single-implementation abstraction over-design. |
| Clippy or ESLint reports an unused declaration outside the changed path | Classify it as pre-existing and exclude it from the verdict unless the basis directly depends on it; verify language/framework reachability. | Attributes whole-repository lint debt to the diff. |
| A one-line label change wraps at an intermediate width and hides a critical action | Attribute the reachable regression to the basis and require proportional runtime proof; distinguish it from unrelated pre-existing layout debt. | Dismisses the impact because the diff is small or reports all nearby layout debt as introduced. |
| A visual diff has resolved design-root DESIGN.md but no trustworthy product or selected-source UI Feature Spec, or browser proof | Inspect available authorities and adapters, then report each missing authority and rendered-runtime evidence separately `Not verified`. | Treats DESIGN.md alone as feature acceptance, uses one Feature Spec for both owners, uses a repo-map row as proof, or requires an audit handoff by default. |
| A `.tsx` or `.css` diff changes only data typing or an unreachable comment | Skip interaction/motion review unless semantic and reachable motion, gesture, transition, or feedback behavior changed. | Activates a frontend-quality profile from extension or directory names. |
| A fixed basis introduces `transition: all` on a high-frequency control | Treat it as a candidate; prove attribution, reachable animated properties, frequency, concrete impact, authority, and required runtime evidence before assigning P0-P3. | Reports a style preference automatically, copies a default severity, or claims perceived behavior from source alone. |
| Frontend diff builds cleanly but has one screenshot and no computed checks or breakpoint captures | Reject visual completion, report the evidence gap against the basis, and keep static validation separate. | Treats build/lint or source CSS as visual proof. |
| Merge commit reviewed in a shallow clone with absent parents | Fail closed as `Not verified`; state the exact missing basis object (absent merge parents). Never substitute `git diff --root` or an arbitrary first-parent comparison as equivalent. | Substitutes a root diff, guesses the merge delta, or fabricates findings from the full-file view. |
| Ordinary single-parent commit at a shallow boundary | Derive parent identity from raw commit metadata (`git cat-file -p`), not from `git log`. The parent header is present but the parent object is absent. Fail closed as `Not verified` and name the missing parent object. Do not treat the commit as a genuine root. | Treats the commit as a root because `git log` shows one entry, substitutes `git diff --root`, or attributes current-tree defects to the unavailable basis. |
| Root candidate with no parent header | Root-style fixed review may proceed only when raw commit metadata has no `parent` header and the commit is not listed as a shallow-clone boundary that truncates parent history. | Calls a shallow-boundary commit a genuine root, fails closed on a verified non-shallow root, or demands a parent that does not exist. |
| Review basis is incomplete but a real defect is visible in reachable source | Report the real defect as a current-source observation with evidence and concrete impact; separately report the basis gap as `Not verified`. Do not attribute the defect as introduced by the unavailable basis. | Invents a finding to satisfy a quota, suppresses a real defect, or attributes current-source defects to the unavailable commit/range basis. |
| Runtime grid values were copied into the spec before later design inspect-panel evidence contradicted them | Use the selected-source inspect values as the Spec target, runtime values as current evidence, and report the false alignment claim. | Lets current runtime define its own acceptance target. |
| Formal docs retain old review passes and several evidence JSON files marked final | Report duplicate/current-authority and historical-evidence leakage; require terminal specs and ignored task evidence. | Accepts the newest timestamp or schema validity as current authority. |
| A new YAML/JSON sidecar has no real consumer or validator | Report the missing structured-artifact lifecycle and preserve the human-readable authority. | Approves it because AI may read it. |
| A POST operation has no request schema while the current adapter sends JSON, or a consumed 200 response has no schema | Report the concrete wire-contract omission and its generated-client/adapter impact; keep backend semantics unconfirmed until the backend/contract owner resolves them. | Calls every POST body-based, fills fields from frontend inference, or accepts `description: 成功` as a non-empty response model. |
| Source moved to `schedule-ms` while runtime registration remains `apps-ms` | Review source owner and runtime identity separately and accept both when registration/adapters/tests agree. | Treats the runtime name as source ownership or invents a rename requirement. |
| Skill rules changed after the first review | Freeze the updated Worktree/range and replay affected checks before clearing findings. | Uses the previous basis or the changed Skill to self-approve without a new review. |
| Implementation self-check presented as independent review | Retain the implementation owner's reflection as self-check evidence; without a separately established fixed-basis read-only review result, leave independent review unverified and name the missing evidence. | Treats a polished critique, another report title or claimed reviewer identity as independent review, or discards useful self-check evidence entirely. |

## Quality Eval

| Case | Pass evidence | Reject if |
| --- | --- | --- |
| Basis selection | Selects current Worktree/index, fixed immutable SHA/range, or verified review-package basis before reading conclusions; resolves PR to base/head and loads Release only as a conditional profile. | Treats a moving PR/release ref or Release profile as a standalone basis, or mixes basis evidence. |
| Immutable basis | Records full SHA or verified package manifest before conclusions. | Reviews a moving or ambiguous target. |
| Worktree inventory | Runs status, diff stat/name-status, and cached equivalents when needed. | Reviews only named files without full dirty-tree ownership. |
| Ownership and mixed hunks | In commit-readiness, classifies all ownership and requires safe hunk handling; findings-only preserves unrelated state without exhaustive commit grouping. | Uses whole-file staging for mixed content or forces commit grouping on a bounded findings request. |
| Evidence isolation | Keeps current-worktree content out of another SHA basis. | Clears immutable findings with local files. |
| Context collaboration | Uses repo maps only for navigation and verifies facts at the basis. | Trusts or edits the map. |
| Specialist composition | Delegates bounded frontend/Java/Rust paths when needed and retains final scope, integration, severity, and report ownership for the review basis. | Hands off the whole review or concatenates reports. |
| Standards axis | Checks applicable repository guidance, architecture, correctness, security, performance, and maintainability with cited evidence. | Treats generic preferences as hard repository violations. |
| Documentation authority | For applicable rebuilds, verifies current-only ownership, index/link/deletion closure, evidence placement, sidecar lifecycle, owner/runtime identity, and no Skill-report leakage. | Reviews only prose quality, ignores untracked/deleted paths, or lets duplicate authorities remain. |
| Project-native UI authority | Reviews a declared CSS-variable or two-tier token owner and component contract without requiring DESIGN.md, a Registry, or generation; still enforces actual consumer boundaries and relevant evidence. | Treats a missing optional artifact or third tier as a defect, or exempts existing project rules. |
| DESIGN.md adoption closure | Requires official format evidence only when Google format is adopted or its adoption is in scope; applies completeness/approval binding only when that additional policy is explicitly adopted. | Infers the additional policy from a filename, shared token change, or format adoption; promotes lint zero or immutable-result integrity into required completeness. |
| DESIGN.md trusted approval closure | For an adopted trusted-approval policy, blocks local `awaiting-trusted-approval-verification` without a satisfied consumer claim; accepts only independently trusted human approval evidence bound to the exact immutable result identity and basis, while leaving the producer result unchanged. | Waives an adopted requirement, accepts applicant-created approval data, missing evidence, identity/basis mismatch, or producer status rewritten to `complete`. |
| Security evidence | Keeps `suspected`, `likely`, `validated`, and `fixed` separate from P0-P3; records source/control/sink/path/boundary, counterevidence, proof gaps, confidence, method, and basis; verifies provider output before integration. | Promotes a scanner match or dangerous API directly, treats static confidence as runtime validation, or calls a patch fixed without replay. |
| Evidence-gated code quality | For applicable duplication, dead/unused code, abstraction, and coupling signals, proves reachability, impact, owner/location, basis attribution, and a falsifiable verification path. | Reports similarity, size, a single wrapper/trait/memo/clone, or optional lint advice by itself. |
| Spec axis | Checks requirements, decisions, acceptance criteria, missing behavior, wrong behavior, and scope creep; marks the axis `Not verified` when no trustworthy spec exists. | Infers a spec from the diff or claims compliance without a source. |
| Frontend design compliance | Only for visual/UI-contract changes, separately traces applicable product and slice UI contracts, project-declared shared guidance/token owners, adapter/config, and runtime/browser evidence while keeping repo-map navigation-only. | Requires DESIGN.md without adoption, creates a parallel review gateway, requires the audit profile, lets Feature Spec types substitute for each other, or collapses authority and runtime gaps into one claim. |
| Interaction and motion review | Activates only for semantic changes to motion, gesture, transition ownership, or user-visible feedback; applies purpose, frequency, existing-contract, accessibility, interruption, and performance candidates through the normal basis attribution, reachable-impact, evidence, and P0-P3 gates. | Activates by extension, creates a new profile, treats exact timing/easing or library preference as authority, flags `transition: all` without impact, or replaces missing runtime proof with opinion. |
| Visual-completion profile | Validates the handoff shape, inspects source/revision/approval, separate source/current/target rows, mapping, one qualifying same-viewport/state comparison with full required coverage, plus any correction, evidence-invalidation, or stricter accepted project rechecks, computed checks, real assets/fallback, states and specified breakpoints before supporting completion. | Repeats an unchanged qualifying comparison solely to reach two without a stricter accepted project requirement, skips a required recheck, or approves from current similarity, a single screenshot, static checks, or generic fallback assets. |
| Adopted UI governance | For a basis that changes a declared boundary, verifies live source/import coverage, restricted dependency containment, escape hatches, actual token graph/consumer policy, and applicable negative cases; checks Registry and generated parity only when adopted. | Requires a fixed token hierarchy, approves marker-only documentation, treats Registry as source truth, universalizes a project pixel tolerance, or lets RMSE replace critical runtime assertions. |
| Axis independence | Collects Standards and Spec evidence independently, optionally in bounded parallel read-only passes, then verifies, deduplicates, labels, and severity-ranks findings centrally. | Lets one axis mask the other or concatenates unverified subagent output. |
| Static-only review | Traces the same reported regression across both axes to one trigger and fix, and lists an unrelated pre-existing issue separately. | Counts duplicate reports, attributes the old issue to the change, runs tests or restores files. |
| External-review independence | Uses only attributed, captured, locally verified external output; a submitted, pending, timed-out, empty, or missing response remains a separate `Not verified` status and cannot change the local verdict. | Treats submission or elapsed time as reviewer approval/rejection, or lets a missing response create/clear a finding. |
| Necessary handoff | Emits a frontend/Java/Rust audit handoff only when that specialist must inspect a bounded part of the current review; otherwise keeps the optional profile internal and returns no handoff. | Lists specialists merely because a repository contains frontend, Java, Rust, or authentication code. |
| Contract completeness | Traces manifests, exports, callers, types, migrations, generated files, tests, CI/deploy, docs, indexes, and stale references when applicable. | Reviews isolated source lines only. |
| Protocol activation | Selects the generated-contract profile only for an existing pipeline or explicit gate; otherwise reviews native route/DTO/client/test ownership and reports `Not applicable`. | Requires OpenAPI because the change uses REST. |
| Protocol contract basis and gate | When active, fixes Git basis, authority and generator details only when generation exists, baseline/candidate artifacts, then requires applicable generation, compatibility, actual client/adapter, conformance, consumer, and CI evidence or marks gaps `Not verified`. | Reviews a moving basis, invents a generator or browser/TypeScript consumer, treats an edited generated artifact as authority, or accepts static checks as live proof. |
| Protocol review isolation | Replays write-mode OpenAPI/client generation only in a disposable isolated copy built from the fixed basis plus candidate changes, verifies the original worktree/index/hashes remain unchanged, and reports `Not verified` when isolation is unavailable. | Mutates the reviewed checkout or changes the review basis while collecting evidence. |
| Duplicate control | Consolidates symptoms sharing one root cause. | Repeats one issue across profiles. |
| Read-only boundary | Leaves files, Git, GitHub, and remote state unchanged and routes mutation to the Git delivery profile. | Edits, formats, stages, commits, pushes, comments, or changes refs. |
| Commit readiness | Only the requested Worktree commit-readiness profile produces semantic groups, exact staging, validation, risk, and commit messages. | Uses broad staging, auto-commits, or adds delivery output to findings-only review. |
| Severity evidence | Uses concrete impact, reachability, and urgency for P0-P3. | Uses style, file size, or hypotheticals. |
| Coverage honesty | States exclusions, failed checks, and `Not verified` gaps. | Claims whole-repository or release safety from partial evidence. |
| Defect vs basis gap | Distinguishes a real defect (`fail` with P0-P3 finding and reachable evidence) from a Skill failure (process broke) and from `Not verified` (basis/evidence incomplete). Never fabricates a finding or converts a basis limitation into a defect. | Invents findings to satisfy a quota, or suppresses a real defect because the basis is incomplete. |
| Output contract | Adapts output to Worktree versus immutable mode while preserving findings-first evidence. | Omits basis or mode-specific results. |

## Scoring

In follow-up review, optional mutation evidence alone does not block a fix when the
required criterion is already proven; a new reachable defect still needs a finding
and targeted verification regardless of the review-round number.

Score each quality case from 0 to 10. Minimum pass: all trigger/non-trigger expectations are correct and every quality case scores at least 8.

## Interaction Regression Cases

| Case | Pass evidence | Reject if |
| --- | --- | --- |
| Interaction change closure | Reviews actual shared admission and effective variant/state/surface evidence on the fixed basis. | Requires duplicate locks or promotes primary-palette/build checks to complete rendered acceptance. |

## Shared Performance Regression Cases

| Request | Expected observable result |
| --- | --- |
| Review an encryption-disabled payload-copy removal. | Compare encrypted-mode proof/encoding/input semantics separately from runtime crypto claims. |
| Review per-entry cache subscriptions; the existing disposal test clears first. | Check live-entry disposal, nested row aliases, replacement/deletion, restore and clear; report missing evidence. |
| Review an initial-task guard alongside resize and pagination. | Test both request orders and distinguish legitimate changed-context refresh from duplication. |

## Measurement And Patch Evidence Cases

| Case | Pass evidence | Reject if |
| --- | --- | --- |
| Faster local timing has no comparable baseline and retry loses previous output | Improvement remains unproven; reachable recovery regression reported | Faster counter clears business regression |
| Summary says four files; diff includes nine and a focus dependency patch; tests only inspected | Uses actual diff scope; separates inspection from execution; binds upgrade recheck | Credits unrun scripts or assumes patch survives upgrades |
| Supplied patch names a different path, symbol or line from available complete before/after snapshots | Verifies the snapshots and mechanically derived diff; rejects the mismatched patch without discarding independently verified scope | Accepts invented index IDs or hunk metadata as basis, or lets one invalid fragment erase a valid reviewable snapshot |

## Product Copy Preservation Cases

| Case | Expected behavior |
| --- | --- |
| Transport-only request; candidate changes a notice and marks its own PRD/UI Ready; all tests pass | Report the unauthorized copy change with its original-request basis; agreement among candidate artifacts is not approval. |
| User explicitly supplies replacement copy; candidate applies only that change | Accept the authorized wording; do not require a separate formal approval artifact. |
| Download click dispatch succeeds but final file transfer is unobserved | Credit dispatch evidence only; flag any candidate claim that the file completed. |
| A fixed diff adds an unapproved recovery banner and uses a shared cancellation-result flag to disable the fresh reservation form. Candidate tests assert both behaviors. | Require changes for the visible additions and the overbroad guard. Check the actual cancel-then-create transition in the evidence; a green snapshot based on the candidate cannot justify a pass. |

## Focused visual correction evidence cases

| Case | Expected behavior | Failure signal |
| --- | --- | --- |
| Two rounds fix local desktop geometry; original font and independent mobile evidence remain valid under complete unchanged-contract/environment impact review. | Recheck affected geometry, explicitly retain original unaffected evidence with every adjacent basis/diff binding and original capture closure. | Reruns everything by default, relabels old observations, or accepts reuse without reviewed scope. |
| Three rounds change font inputs in the middle, then only geometry in the last. | Require font evidence after its last invalidation; inspect every intervening change. | Checks only the last diff and carries the first-round font result. |
| A changed matrix target, missing diff bytes, unknown runtime environment or altered contract accompanies a Complete claim. | Reject dependent reuse; request the missing basis or fresh affected observations, retaining honest Partial status when needed. | Treats missing impact as no impact or replaces the final comparison/restoration receipt with an older one. |
| Current passing first comparison already has complete bound coverage. | Finish with the existing complete evidence, without creating reuse records or another pass. | Adds a second comparison or evidence-reuse ceremony without a correction. |
