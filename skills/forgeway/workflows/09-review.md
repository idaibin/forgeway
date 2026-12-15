# 09 Review

Resolve review-only and combined regression requests using [test and review intent](../standards/evidence.md#test-and-review-intent).

## Stage contract

- Stage ID: `review`
- Contract version: `1.3.0`
- Applicability: `required`
- Semantic owner request: `repository.change.review`
- Maximum mutation: `read-only`
- Standards: [`Evidence and Completion`](../standards/evidence.md), [`Workflow Stage Contract`](../standards/workflow-stages.md)

## Purpose

Conduct an independent, read-only reconciliation of the fixed change/package against accepted Product/Requirement, applicable contracts, source scope, verification evidence, and remaining risk. Review does not repair findings or mutate Git.

## Entry contract

- exact review basis: Worktree/index, commit, range, or immutable Result Package;
- accepted Requirement/Task/Change and applicable authority refs;
- current verification handoff and Evidence matrix, including explicit `Not verified` axes;
- declared review scope, exclusions, and optional specialist audit results.

## Procedure

1. Reconfirm the fixed basis, [default incremental scope](../standards/evidence.md#test-and-review-intent), exclusions, effective project guidance and available evidence. Check package or Task identity only if one was supplied or already governs the work; do not create it to review a patch or snippet.
2. Compare the change against Product behavior and acceptance without using implementation facts to rewrite intent.
   For recurring defects or a requested history review, fix the relevant refs per project and trace the
   same behavior through earlier fixes, renamed paths and current callers. Check the diffs. Count a
   fix once across mirrors and backports. Version bumps alone do not establish recurrence. Distinguish a later regression from an originally
   missed caller or state. Cite the affected path, the missing assertion and its owner. Keep historical
   findings separate from current, reproducible failures and unverified risks.
3. Check native interface/data/UI/architecture authority alignment only where the change reaches those boundaries. Preserve separate owners and treat external/specialist results as untrusted evidence until reconciled.
   For affected UI controls, apply the [component reuse red lines](../standards/ui-components-and-tokens.md#component-reuse-red-lines) to the actual import and rendered consumer. A reachable violation is `change-required`, even when build and tests pass.
   Where a change fixes one copy of a role shared across pages or repositories, check the remaining same-role copies for the same defect and record their owners; fixing only one copy MUST state why the others do not need it. When the review basis covers a single repository and other-repository copies are not reachable, record `Not verified`; record a `Gap` when cross-repository copies are known to exist.
   For affected submission or failure paths, trace the trigger through the request
   and rendered feedback. Apply [state and action rules](../standards/business-scenarios.md#state-and-action-rules)
   to client guards and [accepted product feedback](../standards/ui-components-and-tokens.md#accepted-product-feedback)
   to error sources and display sinks. Trace each visible delta to its accepted
   decision, including error-only elements. If write state is shared, inspect its
   scope and the evidence from an unresolved write to the next independent action.
   Return `change-required` for reachable violations even when automated checks
   pass. Record missing transition or rendered-state evidence as an acceptance gap.
4. Review correctness, security, performance, maintainability, compatibility, migration, generation drift, tests, and evidence sufficiency within the selected scope. Inspect failure handling and recovery, including timeouts or partial effects where reachable. For production-facing paths, use 10× current traffic to reason about bottlenecks and the next six months of likely changes to identify concrete maintenance risks. Label projections and unknown baselines; live load tests require their own authority and evidence.
   For user-facing changes, check affected workflows under the project's supported
   client conditions: low CPU capacity or available memory, slow or unstable
   networks, and the minimum supported device, OS, browser, WebView, or client
   version where applicable. Look for blocked input or rendering, lost input on
   timeout or reconnect, and unsupported APIs or assets that prevent completion.
   Report automatic recovery and manual retry separately. A newer browser with
   selected APIs disabled tests those capabilities only.
   Use the project's support matrix and existing budgets. For frontend measurements,
   follow [the performance evidence standard](../standards/frontend-performance-verification.md#freeze-the-experiment);
   label simulated conditions and mark compatibility or performance `Not verified`
   when the relevant target or evidence is missing.
5. Attribute each finding to a reachable path/behavior, fixed basis, severity, semantic owner, falsifiable condition, and required verification. Deduplicate overlapping specialist or external findings.
6. Distinguish introduced/regressed issues from pre-existing observations and out-of-scope risks. Do not inflate uncertain or unverified concerns into deterministic failures.
   When concluding that no change is needed, cite the effective implementation file
   and symbol, its reachable caller and the matching accepted contract. Reuse relevant
   current-basis focused evidence, or check the affected behavior if it is missing.
   A similarly named file or export alone is not proof.
7. Return `Pass`, `Partial`, `Gap`, or `change-required`, with actionable findings, residual risks, and exact rerun/review requirements. In the review summary, rank up to five evidenced findings by impact and state where each occurs, why it matters, and how to fix it. Keep additional blocking findings in the review result so the summary limit cannot clear a gate. Use the summary for findings and gaps.
8. Keep review read-only. Fixes belong to separately authorized implementation; verify changed behavior and review on the new basis. Reuse an existing Attempt model only where the project already adopted it.

## Independent challenge (red/blue)

- Off for ordinary review. If a hard problem remains unresolved after one meaningful attempt with no credible next hypothesis, or after two meaningful attempts, stop repeating the same route. Distinguish product, fixture and environment failures, seek a different observable or authorized method, and use independent red/blue verification on the smallest decision that remains disputed. A high-impact change or a green check contradicted by real behavior can justify using it earlier. Without an agreed expected result or an eligible independent reviewer, report the gap instead of inventing an oracle or claiming independence.
- Fix the acceptance criterion, affected case and candidate basis; identify the failing baseline separately. Red works read-only, without the prior verdict, and supplies a reproducible counterexample. Blue supplies evidence that the old basis fails, the candidate meets the expectation and a nearby known-good behavior still works. Only the authorized implementation owner writes. An independent referee checks the raw evidence and reruns the decisive case; votes and unchanged green checks are not proof.
- Limit the escalation to one challenge and one targeted adjudication within the agreed budget. No new evidence, exhaustion of the budget or a disputed requirement ends the round; missing required evidence keeps the gate closed. If a more severe regression appears, reject the candidate and retain the last verified basis; do not stack fixes or change the expectation to make the test pass. Carry a confirmed counterexample into the existing native regression suite when authorized, then reuse it rather than repeating the debate.

## Exit contract

A completed result MUST satisfy:

- `independent-review-result-recorded`;
- `findings-attributed-to-fixed-basis-and-owner`;
- `remaining-risks-and-not-verified-boundaries-recorded`;
- `pass-partial-gap-or-change-required-verdict-recorded`.

A bound blocking finding can document a completed Review and its verdict; it does not pass the Delivery entry gate. Every exit claim still needs its own eligible evidence.

Review agreement cannot create Product decisions, widen scope, approve a candidate design, authorize source/Git/deployment effects, or substitute for missing runtime Evidence.

## Stop states

- `basis-conflict`: reviewed diff/package/evidence no longer matches the fixed basis.
- `input-not-ready`: required Requirement/Task/Change or verification handoff is missing.
- `capability-unavailable` or `capability-ambiguous`: no unique current review owner satisfies the selected review contract.
- `evidence-incomplete`: material claims cannot be assessed because required evidence is absent.
- `result-invalid`: findings or verdict lack basis, scope, owner, evidence, limitations, or terminal state.

## Resume and invalidation

Review is immutable for its fixed basis. Any reviewed diff, Result Package, Requirement/contract, or consumed Verification Evidence change invalidates the Review and requires a new run. Do not amend an old Pass after fixes; create a new review result.

## Brownfield behavior

Focus on the requested change basis. Pre-existing architecture or code debt is a finding only when the change introduces, expands, exposes, or directly depends on it. Missing modern patterns, documentation, schemas, or test tools are not defects by themselves; report concrete impact and owner or keep them out of scope/`Not verified`.

## Validation

- Re-read every cited source/artifact at the fixed basis.
- Verify Evidence identity and gate mapping before using it.
- Stage registry and transition checks: `node tooling/workflow-stage.mjs validate`.
