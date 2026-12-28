# Repository Review Checklist

## Contents

- [1. Basis and Scope](#1-basis-and-scope)
- [2. Project Classification](#2-project-classification)
- [3. Core Repository Profile](#3-core-repository-profile)
- [4. Specialist Delegation](#4-specialist-delegation)
- [5. Standards and Spec Axes](#5-standards-and-spec-axes)
- [6. Finding Quality](#6-finding-quality)
- [7. Severity Calibration](#7-severity-calibration)
- [8. Read-Only Boundary](#8-read-only-boundary)
- [9. Final Report](#9-final-report)

## 1. Basis and Scope

- [ ] Record repository and requested review goal.
- [ ] Resolve snapshot, base, and head to immutable SHAs.
- [ ] For PRs, read metadata and the complete changed-file set.
- [ ] For packages, verify manifest, order, count, coverage, hashes, exclusions, and final marker.
- [ ] Record included paths, excluded paths, submodules, generated outputs, and unavailable evidence.
- [ ] Stop if the basis is moving, truncated, mismatched, or otherwise unverifiable.
- [ ] If a repository map artifact exists, use it only as navigation and verify finding facts at this basis.

For every fixed commit or range:

- [ ] Read raw commit metadata with `git cat-file -p <commit>` and derive every
      required parent identity from its `parent` headers; do not infer root or parent
      state from shallow-aware log output.
- [ ] Check `git rev-parse --is-shallow-repository`; when true, resolve
      `git rev-parse --git-path shallow` and determine whether the selected commit is
      listed as a shallow boundary.
- [ ] Treat a commit as a genuine root only when its raw metadata has no `parent`
      header and it is not a shallow boundary that truncates parent history.
- [ ] Verify every parent, merge parent, explicit base, and head required by the
      promised comparison with `git cat-file -e <object>^{commit}`.
- [ ] If a required object is absent, stop the fixed-basis conclusion as
      `Not verified` and name the exact missing object. Do not substitute
      `git diff --root`, an arbitrary first-parent comparison, or a network fetch as
      equivalent evidence.
- [ ] If an explicit base and head were supplied and both objects exist, use that
      fixed range instead of deriving a different comparison.
- [ ] Record reachable defects visible without the complete basis only as
      current-source observations; do not attribute them as introduced by the
      unavailable commit or range.

## 2. Project Classification

- [ ] Read nearest repository guidance.
- [ ] Identify actual project classes, manifests, entry points, build systems, and validation commands.
- [ ] Consume repository map entries only as read-set hints; independently verify every fact that affects a finding.
- [ ] Select only applicable profiles.
- [ ] Mark unselected profiles `Out of scope` rather than partially reviewing them.
- [ ] Start from changed paths or explicitly owned snapshot paths; do not repeat onboarding reads that cannot change a review decision.

## 3. Core Repository Profile

When applicable, inspect:

- [ ] manifests, workspace/package membership, feature flags, and lockfiles;
- [ ] entry points, registrations, routes, exports, callers, and consumers;
- [ ] public types, schemas, DTOs, error mappings, and compatibility;
- [ ] migrations, generated files, indexes, release artifacts, and stale references;
- [ ] tests, fixtures, commands, CI, deployment, rollback, and documentation;
- [ ] add/reuse/move/rename/delete lifecycle completeness.

When current source already owns an OpenAPI/generated-client pipeline or the review
explicitly requests that gate, select the protocol-contract profile. Ordinary REST
uses the native route/DTO/error/client/consumer/test chain and marks this list
`Not applicable`:

- [ ] Fix the Git basis and record the baseline normalized OpenAPI artifact.
- [ ] Identify one service authority: code-first declarations or contract-first OpenAPI.
- [ ] Record the authority path and, only when generation exists, generator
      name/version, exact commands, and generated markers.
- [ ] When generation exists, obtain the candidate from retained generation/CI
      evidence, or construct a disposable isolated copy from the fixed basis plus
      candidate changes and run clean generation there; never run a write-mode
      generator in the reviewed checkout. For a hand-authored contract-first artifact,
      validate the exact reviewed artifact without inventing a generator.
- [ ] Repeat clean generation only when a generated derivative exists, prove
      idempotence there, and prove the original worktree/index/status and relevant file
      hashes are unchanged.
- [ ] Validate OpenAPI and run compatibility diff against the fixed baseline.
- [ ] In the isolated copy, clean-regenerate each actual generated client and reject
      unexplained drift or touched hand-maintained duplicate DTOs; if consumers use a
      native adapter, verify that adapter instead.
- [ ] Verify applicable backend success, unauthenticated/unauthorized, validation,
      and business-error conformance.
- [ ] Verify each claimed real consumer's applicable success/error behavior; require
      browser loading states only for a browser consumer.
- [ ] Verify clean-state CI reproduces generation, validation, compatibility,
      actual client/adapter, backend contract tests, and applicable consumer gates.
- [ ] Mark every missing live/runtime/CI gate `Not verified`; static schema checks
      cannot substitute for runtime conformance or consumer behavior.
- [ ] When disposable isolation is unavailable, do not run generation; report that
      regeneration and idempotence are `Not verified`.

When docs or commands reference a missing path:

- [ ] Resolve it at the immutable review basis, not from the current worktree.
- [ ] Record the documentation source, exact claim, assumed working directory, and revision.
- [ ] Test doc-relative and repository-root-relative interpretation; if the parent is missing, ascend one directory at a time to the nearest existing ancestor.
- [ ] Search only the relevant subtree using basename, symbol, manifest/config, registration, and generated-source evidence.
- [ ] Use history only when needed to classify moved, renamed, missing, ambiguous, generated, or branch-drift state.
- [ ] Report a finding only when the mismatch has concrete impact; otherwise record an alignment gap or `Not verified` evidence.
- [ ] Keep the review read-only. Report stale mappings to the owner of the repository map.

## 4. Specialist Delegation

- [ ] Use the audit profile only for a bounded frontend, Java, or Rust surface with its
  selected language profile.
- [ ] Give every specialist exact paths, diff/range, questions, exclusions, and return contract.
- [ ] Keep final scope, cross-domain integration, duplicate removal, severity, and report ownership in the review profile.
- [ ] Reject specialist findings that cannot be verified against the fixed basis.

## 5. Standards and Spec Axes

- [ ] Build the Standards source set from effective repository guidance, architecture/contribution docs, selected domain conventions, and non-mutating tool evidence.
- [ ] When code quality applies, read the [shared checklist](../../shared/code-quality.md). Distinguish a signal
      from a finding and record basis attribution, concrete impact, owner, and
      verification.
- [ ] Locate the originating requirement, issue, PRD, decisions, and acceptance criteria without inferring intent from the diff.
- [ ] Review Standards and Spec independently; use parallel read-only passes only when delegation is available and the fixed scopes are auditable.
- [ ] Mark Spec `Not verified` when no trustworthy source exists.
- [ ] Consolidate duplicates, retain axis labels, and assign one impact-based P0-P3 severity under the review profile ownership.

## 6. Finding Quality

For every proposed finding:

- [ ] Identify one root cause rather than several duplicate symptoms.
- [ ] Cite exact file and line, symbol, config key, workflow, or package section.
- [ ] Prove reachability or material relevance.
- [ ] State concrete impact and affected boundary.
- [ ] Select P0-P3 from impact and urgency, not file size or style preference.
- [ ] Provide bounded remediation direction.
- [ ] Provide a verification command, test, runtime check, or artifact inspection.
- [ ] Mark unavailable runtime, CI, deployment, data, or consumer evidence `Not verified`.
- [ ] For duplication, dead/unused code, abstractions, pass-through layers, or
      hidden coupling, satisfy the shared evidence gate and the selected
      language/framework reachability rules.

## 7. Severity Calibration

- [ ] P0 is catastrophic, active/readily reachable, and immediately blocking.
- [ ] P1 should block merge or release because of high-impact correctness, security, migration, compatibility, or availability risk.
- [ ] P2 is material but bounded or has a practical workaround.
- [ ] P3 has concrete maintenance, test, documentation, or resilience cost.
- [ ] Personal preference, generic best practice, speculative misuse, and file length are not findings.

## 8. Read-Only Boundary

- [ ] No source/config/test/doc/generated-file edits.
- [ ] No formatter or fixer write mode.
- [ ] No staging, commit, checkout, branch, ref, PR, issue, or remote mutation.
- [ ] No PR comments without separate authorization.
- [ ] Record accepted fixes for the project implementer. Editing requires separate authorization.
- [ ] Delivery is handed to the Git delivery profile only after explicit authorization.

## 9. Final Report

- [ ] State immutable review basis.
- [ ] State whether a repo map guided navigation and which finding facts were independently verified.
- [ ] State selected profiles, specialist scopes, and exclusions.
- [ ] Present findings in P0-P3 order.
- [ ] Include location, evidence, impact, remediation, and verification for every finding.
- [ ] Consolidate duplicates.
- [ ] Say `No actionable findings` for empty requested groups.
- [ ] Report commands/evidence, failed checks, residual risks, and all `Not found`/`Not verified` gaps.
