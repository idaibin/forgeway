# Capture and completion

[Visual evidence protocol](frontend-visual-evidence.md) · Capture through the authorized [browser profile](../README.md). Apply the completion rule to all required targets.

## Capture Closure And Restoration

Before capture, identify each assertion's existing result row and matching
screenshot. Reruns update only those rows, with one current result per case,
basis dimension, and evidence layer. Reuse identical screenshots by reference.
Do not persist duplicate per-run matrices, full JSON result exports, or raw DOM
and network dumps. Route any required raw diagnostic to owned expiring scratch.
Read back updated rows and screenshots before reclaiming superseded output.

`Complete` additionally requires `capture_closure`. It is a generic evidence
closure, not a product, page, or design-platform schema. For every design and
runtime capture in every comparison pass, it records the capture ID, pass, role,
artifact locator, manifest SHA-256, content-summary SHA-256, viewport, state, and
target fingerprint. Capture IDs are globally unique. Each review selects its
primary design/runtime records by capture ID, with matching pass and role; its
capture fields and non-matrix browser-computed evidence MUST match those records
exactly. Matrix evidence instead binds its declared target's runtime record in the
actual final review pass, or its unchanged original pass under reviewed evidence reuse. An additional matrix capture does not require another
comparison or a separate design capture.

Each closure record carries an embedded canonical `capture_manifest` and
`content_summary`; their SHA-256 values are computed from UTF-8 JSON with sorted
keys and compact separators, not accepted as caller-supplied labels. The manifest
must restate the capture ID/pass/role/artifact/artifact SHA-256/byte length/
viewport/state/target fingerprint; the summary must restate the capture ID,
artifact, artifact SHA-256, and byte length. The visual-review capture and its
browser-computed evidence MUST repeat their record's hashes and byte length;
matrix evidence repeats its own runtime record's fields. The canonical final
restoration receipt binds the review-selected final primary runtime, never an
additional matrix record chosen by capture-list order. Artifact locators MUST use
the task-owned `artifact://task/<task_id>/...` namespace. This protocol does not
read arbitrary local paths from evidence: missing or inconsistent records fail closed.
The target fingerprint is the same canonical SHA-256 computation over exactly
`viewport` and `state`, so a changed target with an old fingerprint is invalid.

For `Complete`, the project test runner owns the current result and the
screenshots it links. the browser profile executes the requested observation and returns
it to that runner without maintaining a second store. For new records,
`artifact_contents` lists each task-owned locator and its `sha256`. The test
runner runs the validator with `--artifact-root` pointing to its test-owned
directory. Files are addressed by the lowercase digest alone, without the
`sha256:` prefix or filename extension. Identical bytes are stored once per root.
The validator reads each distinct regular file and verifies its hash and length
without copying it or embedding bytes in JSON. Persist the current case results
and the files needed to validate them at the project's evidence owner. A source
diff required to revalidate accepted reuse remains with that receipt for its
lifetime. Keep other diagnostic files in expiring scratch. If the required
diff cannot be retained, collect fresh evidence for the affected case.
Carry the result and artifact locations through the runner's versioned receipt;
consumers follow the declared paths.
Legacy inline Base64 packages remain readable without `--artifact-root`.
A changed screenshot still invalidates its manifest, summary and receipt.

The closure target viewport, state, and fingerprint MUST match every primary
comparison capture. An additional capture is allowed only as a runtime record
actually referenced by valid final-pass or reviewed retained matrix evidence for a declared target;
its viewport, state, and fingerprint MUST match that target, with the same
artifact-byte, canonical manifest, and content-summary checks. Additional design
or unreferenced records do not qualify for this matrix exception.
A stale or substituted screenshot, structured evidence record, document,
or content summary therefore cannot be combined with another pass to claim
completion. Reviewed reuse retains its original pass and bindings rather than
pretending an old capture belongs to a newer pass. A target viewport/state/fingerprint mismatch is a closure failure, not
a visual exception.

`restoration_receipts` preserves prior restoration records as `superseded` when
needed, but exactly one receipt may have status `final`. Its ID MUST equal
`canonical_final_receipt_id` and it MUST bind the final runtime capture's pass,
target fingerprint, manifest SHA-256, and content-summary SHA-256. Old or
conflicting final receipts cannot jointly establish a final state.
The canonical final receipt also binds a non-empty operation ID, the raw
pre-capture browser state (`tab_id`, URL, viewport, and scroll), explicitly
authorized restoration actions, and a post-operation readback in that same
structure. The post-operation browser state MUST equal `before_state` exactly. Do not
change the compared browser state merely to manufacture matching readback. A mismatch
leaves the dependent restoration claim `Not verified`; any authorized corrective
action requires its own operation record and fresh readback. The capture
target viewport/state is evidence context, not the restoration target.
Its canonical SHA-256 is recomputed after excluding the hash field itself; a
receipt cannot establish finality by merely repeating a pass number.

## Completion Rule

Visual completion requires all of:

1. accepted source identity and traceable target contract;
2. complete implementation mapping for applicable acceptance items;
3. one qualifying same-viewport/state runtime comparison, plus any correction or accepted project rechecks;
4. computed geometry/style evidence for applicable exact claims;
5. desktop target plus every specified key breakpoint exercised;
6. no unresolved P0/P1 finding and no required category marked `failed` or
   `Not verified`.

A `Complete` artifact additionally requires an approved source, `Ready` readiness,
final-pass or explicitly reviewed retained `browser-computed` evidence matching the
applicable viewport/state for every verified runtime category, a passing final review, empty remaining-gap and
`not_verified` lists, closure of every P0/P1 finding, a consistent capture closure,
and one canonical final restoration receipt.

Otherwise report `Partial` or `Not Ready`. Final reporting lists fixed items, remaining
deltas, `Not verified`, changed files, evidence artifacts, validation, branch/commit,
and Worktree state.
