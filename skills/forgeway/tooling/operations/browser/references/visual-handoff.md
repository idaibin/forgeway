# Visual handoff and correction

[Visual evidence protocol](frontend-visual-evidence.md) · Set `SKILL_DIR` to the installed Forgeway root. Use the [validator](../scripts/validate-frontend-visual-evidence.py) and [example](../../../frontend/implementation/assets/frontend-visual-evidence.example.json) for structured handoffs.

## Handoff Artifact

Use `frontend-visual-evidence/v1`. The package-local
[visual schema](../assets/frontend-visual-evidence.schema.json) is the machine-checkable contract. The
artifact is task evidence and defaults to a verified ignored
`.codex/artifacts/ui-<slice-id>/` location. Do not link it from durable UI indexes or
commit it under formal docs merely because it validates. Durable publication needs a
named team consumer, accessible source artifacts, schema/validator, drift policy,
revalidation owner, and retirement condition. Capture timestamps remain valid inside
the evidence artifact; they do not require dates or date-based versions in the UI
spec. The
artifact has a required `stage` and advances without inventing future evidence:

| Stage | Producer and allowed closure |
| --- | --- |
| `spec-ready` | the UI specification owner: selected source, evidence, deltas, and readiness only. No implementation/runtime/final fields. |
| `mapped` | the frontend implementer before editing: adds complete implementation mapping. No visual-review/final fields. |
| `pass-1` | the frontend implementer plus the browser profile: adds exactly one qualifying comparison pass. No runtime-coverage/final verdict. |
| `final` | the frontend implementer: adds qualifying comparisons, runtime coverage, and final verdict for review; a passing first comparison may go directly here. |

`Ready` requires an approved selected source and an empty blocker list. `Partial`
or `Not Ready` requires at least one explicit blocker and may exist only at
`spec-ready`; `mapped`, `pass-1`, and `final` require `Ready`. A producer must not
self-declare readiness to bypass pending, rejected, or unverified source approval.

Across its stages the artifact contains:

- selected-source freeze and evidence inventory;
- traceable delta rows;
- acceptance-to-owner implementation mapping;
- one or more runtime reviews, including any required correction or project rechecks;
- required runtime coverage;
- findings, fixed items, remaining gaps, `Not verified`, and final verdict.

Validate from an installed package without network or third-party Python modules:

```bash
python3 "$SKILL_DIR/tooling/operations/browser/scripts/validate-frontend-visual-evidence.py" <artifact.json> --artifact-root <runner-artifact-root>
```

When the original request or handoff establishes a user-provided design, a reviewer
validating a final verdict uses both artifacts:

```bash
python3 "$SKILL_DIR/tooling/operations/browser/scripts/validate-frontend-visual-evidence.py" final.json --artifact-root ./runner-artifacts --approved-spec approved-spec-ready.json
```

If the original approved file is unavailable, report the design closure as
not verified. Do not remove the option to obtain a passing result.

The package-local validator applies the JSON Schema plus cross-reference, stage,
viewport/state, evidence-level, and completion semantics. Validity does not prove the
truth of evidence or UI quality. Reviewers must still inspect cited artifacts and
reachable source.

Every delta comparison value must cite evidence matching its declared evidence level.
Directional `visually-inferred` observations may remain in the delta table with their
limits; they do not establish a comparison-pass finding or verified runtime coverage.
Each comparison-pass finding requires browser-computed evidence from the same pass,
viewport and state. Keep observations without that evidence directional or `Not verified`.
The selected-source and target-contract columns cannot cite `browser-computed` evidence as
their authority. Each computed check must cite browser evidence from its own pass. Each `verified`
runtime coverage record must cite final-pass browser evidence or explicitly reviewed
retained evidence under the rules below, tagged with the same runtime category,
viewport, and state. One geometry observation cannot satisfy assets, font, contrast, focus, states,
or responsive coverage.

## Focused Correction And Evidence Reuse

After a correction, recheck affected categories and runtime-matrix targets only.
Unchanged observations can close `final` coverage through optional `evidence_reuse`,
without recapturing them or changing their original pass, capture, category, bytes,
or bindings. Without this opt-in proof, the final-pass requirement still applies.
This is within-task reuse across recorded comparison rounds, not reuse across tasks,
unrecorded changes, target-contract revisions, or unknown runtime environments.

For each reused evidence ID, record `evidence_sha256` (canonical SHA-256 of the
entire original evidence object), the actual final `through_pass`, and a concrete
reason. It must remain cited by verified runtime coverage. A non-matrix observation
must have its original category-specific computed check; evidence of an open
finding cannot become a passing observation through reuse. Independent matrix reuse
is limited to `responsive_breakpoints`, with the original declared target and capture.

Every comparison from the observation's source pass through the final pass records
`reviewed_basis` with:

- `implementation_sha256`: a digest of the actual tested implementation snapshot,
  including relevant dirty patches, assets, dependency/build inputs and loaded-code
  identity. A branch name, version label, or clean HEAD alone is insufficient when
  the tested artifact differs.
- `contract_sha256`: canonical SHA-256 of the object containing exactly
  `selected_source`, `delta_table`, `implementation_mapping`, and
  `required_runtime_matrix` from this artifact. All rounds must match this contract.
- `environment_sha256`: a digest of the observed runtime inputs other than the
  implementation itself, including browser/runtime configuration, data, state and
  font availability. Relevant environment changes invalidate reuse.

Each later round additionally records `change_impact` for its immediately preceding
round, never just the first and final snapshots. It contains `from_pass`, canonical
hashes of both complete `reviewed_basis` objects (`before_basis_sha256` and
`after_basis_sha256`), and the reviewed source-diff bytes as a task-owned
`diff_artifact` with `diff_sha256`. Resolve those nonempty bytes through
`capture_closure.artifact_contents`, preserving relevant dirty/untracked and
artifact/build changes, not just the committed Git diff. For a genuine no-change
transition, retain an explicit comparison result identifying both equal snapshots.

The reviewer must inspect this complete actual change scope and its dependencies,
then set `scope_complete: true`, list all `affected_categories` and
`affected_matrix_target_ids`, and explain the impact in `reason`. Include indirect
shared-token, layout, asset, font, state/data and responsive effects. Empty affected
lists are permitted only for a justified no-impact comparison. Unknown or incomplete
scope is not an empty list: collect the missing basis or rerun the dependent checks.
If a category or target was affected in any intervening round, its old evidence is
ineligible even if a later round leaves it unchanged. Recheck it after its last
invalidation. Other independently unaffected evidence can still be retained.

Reusing font evidence while correcting local desktop card geometry therefore needs
fresh geometry evidence, a complete impact review excluding fonts for every change,
and original font evidence/capture closure. Reusing an unchanged mobile target also
needs its own original runtime capture and target fingerprint. Neither exception
replaces the final primary comparison or its canonical final restoration receipt.

The validator checks references, adjacent basis bindings, canonical hashes, retained
capture bytes, target/category exclusions and all intervening reviews. It does not
independently prove that a submitted diff is complete, that an impact judgment is
correct, or that source/environment digests describe the actual tested runtime.
Reviewers must inspect those facts before accepting reuse. Do not relabel old
observations or manufacture a fresh pass to satisfy the validator.
