# Delivery Checklist

## Contents

- [Required Evidence](#required-evidence)
- [Human Selection](#human-selection)
- [Staging And Commit](#staging-and-commit)
- [Parallel Current-Branch Delivery](#parallel-current-branch-delivery)
- [Execution Durability](#execution-durability)
- [Final History Normalization](#final-history-normalization)
- [Merge Or Rebase Conflicts](#merge-or-rebase-conflicts)
- [Push And Sync](#push-and-sync)
- [Review Publication](#review-publication)
- [Skills Release](#skills-release)
- [Branch Integration Strategy](#branch-integration-strategy)
- [Squash-To-Main](#squash-to-main)
- [Do Not Deliver](#do-not-deliver)
- [Final Report](#final-report)

Use this checklist when preserving task progress, committing, normalizing history,
pushing, syncing, squashing, or cleaning up branches.

The Git delivery profile owns Git mutation. Final delivery follows accepted review evidence;
execution durability may commit an explicitly authorized task slice earlier but never
claims final review or merge readiness. A review-only or implementation-only request
does not authorize staging or committing.

## Required Evidence

- A grounding record may identify evidence gaps, but it never authorizes stage, commit, push,
  integration, cleanup, or pull-request actions.
- Read relevant repo guidance before delivery.
- Run `git status --short --branch`.
- Identify branch, upstream, staged files, unstaged files, untracked files, and unrelated local work.
- Confirm Execution Durability or Final Delivery, the exact target/path scope, and whether milestone, fixup, checkpoint, normalization, categorized commits, or one commit was requested.
- Match each planned Git effect to the user's grant, including effects of wrappers, hooks and defaults. A local-only request excludes publication even when a helper normally pushes.
- Confirm review status or run the review profile first when ownership, mixed hunks, or commit groups are unclear.
- For review publication, confirm explicit commit and push authorization, a GitHub remote, a non-default/non-protected branch, and the exact fixed SHA the reviewer will receive.
- Run task-matching validation or report why it was skipped.
- When the approved delivery outcome depends on selected-source visual completion,
  require the applicable final review verdict and its referenced final visual-evidence
  artifact. Consume the evidence; do not capture screenshots, operate a browser/client,
  or issue a new visual verdict.
- Run cached `diff --check`, stat, and name-status before each commit; inspect content
  hunks only when scope is mixed, unreviewed, changed since review, or otherwise unresolved.
- Verify the affected refs once after delivery.

## Human Selection

Use this section only for an unresolved choice. Reuse the user’s explicit grant.

Use a currently available structured choice capability permitted for this mode and
question type, following host policy. A rejected tool is not proof that every choice
UI is unavailable: inspect eligible alternatives before falling back to a concise
numbered-choice question. Do not repeat a call rejected for an unchanged mode or
usage restriction. Offer 2–3 mutually exclusive outcomes with the recommendation
and its impact first.

For asynchronous questions, keep dependent Git actions paused until the user's actual
answer arrives; continue only independent authorized work. Submission, a preselected
option, an empty response, or elapsed time never supplies a decision or approval.

## Staging And Commit

- Classify every approved path/hunk into semantic categories and record dependency order before staging.
- Default to one commit per independent category. One commit is valid when the user explicitly requests it or the reviewed scope has one indivisible intent.
- Keep one contract change with its required tests, migrations, generated artifacts, and documentation even when they span directories.
- Stage only approved files or hunks.
- Prefer exact paths or hunk staging.
- Never use broad staging unless the user explicitly approves that exact scope.
- Stop if unrelated staged files already exist.
- Preserve user-provided commit text verbatim.
- Use repository convention or concise Conventional Commits when no text is provided.
- Record the resulting commit hash.
- Recheck the remaining dirty tree after every category so later commits cannot absorb already delivered or unrelated content.
- Stop after a local commit unless push or another Git target was separately authorized.

## Parallel Current-Branch Delivery

- Use only when commit, same-branch synchronization/rebase, and push are all authorized.
- Default to one writer executing the authorized chain sequentially. Only when
  delegation is authorized, safe, and worth its coordination cost, start one commit
  owner for exact staging and local commit, and one remote owner for
  fetching the named branch and reporting its exact SHA/divergence.
- The commit owner is the only Worktree/index/`HEAD` writer. The remote owner must not
  checkout, pull, rebase, stage, commit, or change the current branch.
- After both finish, use one writer to rebase the local commit onto the fetched exact
  remote ref. Use `git pull --rebase` only when the prefetched ref cannot be trusted or
  consumed directly.
- The same writer owns all conflict resolution. Resolve only established task-owned
  intent, run the smallest affected check, continue, push, and compare remote SHA once.
- Fall back to one execution agent/composite transaction when Git locks, repository
  policy, shared state, or host isolation makes the parallel preparation unsafe.

## Execution Durability

- Require a non-default task branch and either exact local-commit authorization or a
  still-valid bounded task plan.
- For a standing plan, verify branch, owned scope, allowed commit types, semantic
  triggers, validation floor, message policy, and push policy; matching commits do not
  require repeated confirmation.
- Stop and refresh authority when the branch, scope, commit type, validation floor,
  remote action, or named risk no longer matches the plan.
- Prefer one completed semantic milestone. Use a fixup only for one reachable owner
  commit and a checkpoint only for a concrete loss/recovery risk.
- Record focused validation and mark the result `slice-validated` or `checkpoint-only`,
  never final-reviewed or merge-ready.
- A checkpoint identifies incomplete scope and must be split, absorbed, or removed
  before integration.
- Recheck staged, unstaged, untracked, and unrelated content after the commit.
- Report local-only durability unless a separate push was authorized and proved.

## Final History Normalization

- Require completed implementation and exact history-rewrite authorization.
- Use a clean task worktree or an isolated worktree with every remaining item
  fingerprinted outside the rewrite basis.
- Record base, source range, pre-rewrite SHA, and before tree.
- Do not rewrite default/protected branches or branches whose collaboration/review use
  makes exclusive rewrite ownership unproven.
- Fold fixups into one owner and absorb/split/drop checkpoints from final history.
- Verify after tree and complete expected scope against the before state; separately
  recheck untracked and preserved dirty content.
- Freeze the normalized base/head and obtain final fixed-basis review evidence before
  push or integration. Any later history/tree change invalidates that evidence.

## Merge Or Rebase Conflicts

- Load `resolving-merge-conflicts.md` only for an authorized in-progress operation.
- Trace both sides' primary intent for every conflicted hunk and same-rule semantic overlap; never clear markers by blindly choosing ours/theirs.
- Before editing a conflict, present the two sides, proposed result, affected boundary,
  and verification, then obtain a separate human choice using [Human Selection](#human-selection).
  Prior branch-integration authority does not satisfy this gate.
- Treat newly discovered conflicts or sensitive business/environment overlaps as a new
  decision. Do not silently extend an earlier choice or rely on a clean auto-merge.
- Run focused checks. If staging is authorized, stage only resolved paths/hunks and inspect the cached diff; continue only when separately authorized.
- Abort when intent, basis, permissions, or local-work preservation cannot be established; no rule forbids a safe abort.
- Conflict resolution does not imply staging, continuation, commit, push, force-push, cleanup, or branch deletion.

## Push And Sync

- Before push, check the actual push destination, exact source SHA, destination ref and full outgoing range against the approved scope. Exclude extra refs, repositories and unrelated commits.
- Fetch when authorized for remote sync. For a read-only comparison use available refs and name any freshness gap.
- Ordinary push does not require integration. Rebase, merge and upstream changes need their own scope.
- Use `--force-with-lease` only when rewrite delivery is explicitly requested and repo guidance permits it.
- Verify the pushed remote ref once, preferably inside the same bounded transaction;
  do not return to the model between push and readback.
- On unintended publication, report the affected destination, observed before/after refs and recovery options. Obtain authority for any corrective write.

## Review Publication

- Use only when the external review explicitly needs a repository URL, branch, and fixed SHA.
- Require local review and validation before committing or pushing the review basis.
- Publish only the authorized current feature branch; never `main`, another default/protected branch, a pull request, or a force-pushed rewrite.
- Return the canonical GitHub repository URL, branch, base/head SHA, and remote-ref proof to the calling review owner.
- When the remote is not GitHub, the branch is default/protected, authorization is incomplete, or publication cannot be proved safe, do not mutate Git; let the caller provide the minimum necessary files or review package instead.

## Skills Release

- Load `skills-release.md` only for a fixed accepted Skills catalog scope.
- Require the repository's canonical gate, package-script tests, fixed-basis review, and an exact package/catalog allowlist before staging.
- Keep source repair outside delivery; stop on generated drift or an invalidated review basis.
- Treat Git stage/commit/push, hosted publication, and global runtime installation as separate permissions.
- Hand authorized installation to its runtime owner with the immutable delivered basis and exact package allowlist; consume returned parity evidence without performing the install here.
- Do not claim live host/model/browser behavior from source validation or filesystem parity.

## Branch Integration Strategy

- Fix the target tip and source range before deciding how history should land.
- Follow the effective project or host strategy when one is specified. Otherwise, default to a non-squash rebase onto the fixed target tip; replay source commits in their original order and preserve their individual boundaries. Determine publication/consumption from the source-only commits that will actually be replayed, not from the already-published upstream baseline. Rebase changes commit SHAs, so this default does not apply when original SHAs must remain stable.
- Strategy selection is separate from authorization to execute integration. Freeze the source and target SHAs, actual replay set, file scope, exclusions, branch protection and sharing state before mutation. An authorized ordinary rebase with no conflict or sensitive semantic overlap proceeds directly. If a replayed source commit is published/consumed, sharing is unverified, a conflict or sensitive overlap appears, or policy defeats the default, show 2–3 viable strategies under [Human Selection](#human-selection) and await the actual answer.
- Do not default to squash, amend, reorder, or drop commits. Use those transformations only when explicitly selected or required by repository policy and separately authorized for the exact rewrite.
- Use a partial cherry-pick only when partial integration is explicit; account for every omitted source commit and verify the resulting target tree matches the approved scope.
- Record the selected or applicable default strategy and why it fits the fixed basis.

## Squash-To-Main

- Use only when requested or required by repo guidance.
- Confirm the current branch contains the completed reviewed work.
- Ensure `main` is refreshed from `origin/main` before final integration unless repo guidance says otherwise.
- Produce exactly one final commit on `main` only when squash is the selected strategy.
- Stop at the approved local result. If separately authorized, push after staged diff and validation, then verify the remote before any authorized branch deletion.

## Do Not Deliver

- Unrelated local changes.
- Mixed hunks that have not been split or staged safely.
- Generated artifacts unless they are the requested deliverable.
- Commits on protected branches when repo guidance forbids direct changes.
- Remote branch deletions or history rewrites without explicit authorization and policy compliance.

## Final Report

Include branch/upstream, validation commands and results, commit hash, pushed refs, final status, remote proof, cleanup performed, skipped actions, and `Not verified` gaps.
