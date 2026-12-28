# Repository Delivery

## Entry Gate

For a feasibility question, report conflicts, risks and evidence gaps read-only.
Before each mutation match the action, repository, refs and reviewed scope to the
current grant. Preserve unrelated work and stop only the affected step on mismatch.

See [delivery modes](references/usage.md) for examples. Use [readiness and recovery](../../../standards/evidence.md#delivery-readiness-and-recovery) for release and cleanup constraints.

## Route Map

| Request condition | Read | Result |
| --- | --- | --- |
| Commit, push, sync, integration, cleanup, or local checkpoint | [checklist](references/checklist.md) | Exact, authorized Git transition |
| A large authorized task is still in progress and needs durable milestones | [execution durability](references/execution-durability.md) | Bounded milestone/fixup/checkpoint state |
| Conflicts or divergent-history strategy is actually needed | [resolving merge conflicts](references/resolving-merge-conflicts.md) | Resolved/blocked integration path |
| Fixup/checkpoint normalization is authorized | [history normalization](references/history-normalization.md) | Tree-proven normalized history |
| Catalog release applies | [skills release](references/skills-release.md) | Fixed-basis catalog delivery |
| Need final report | [delivery report](references/delivery-report.md) | Evidence-bounded outcome |

Ordinary completed-change commit/push does not load the execution durability guide.

## Invariants

- Implementation, review, local integration, push and cleanup carry separate authority. Reuse an explicit combined grant without asking again.
- Stage only frozen exact paths; never use broad pathspecs or hide unrelated dirty content.
- Ordinary commit/push does not require a merge strategy; apply it only for actual divergent integration.
- For integration, honor effective project and host guidance first. Use the [integration strategy](references/checklist.md#branch-integration-strategy) only within that authority.
- Report local and remote refs separately; never claim publication, merge, or runtime installation without evidence.

## Output Map

Report authorized mode, basis, exact staged scope, validation/review state, local SHA,
remote result if applicable, residual Worktree, and every unverified boundary.
