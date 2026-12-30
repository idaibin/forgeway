# Tab Identity and Lifecycle

Load this reference only when a browser task reuses, creates, changes, retains, or closes
a tab. It applies to in-app and configured local-browser surfaces without transferring
identity between them.

## Selection and Creation

Reuse only a tab with verified account/session evidence. Narrow candidates by browser
surface and Profile, verified account/session, exact origin, then exact URL.
URL matching never crosses an identity boundary. When the page is absent, apply
the selected route's creation and focus policy. Never infer logout or switch
surfaces from absence alone. For local workspaces, re-enumerate and rerun
preflight after each permitted creation.

## Ownership Ledger

Keep a task-local tab ledger that records task key, browser surface/session identity, tab
identity, target fingerprint, ownership evidence, purpose, lifecycle state, cleanup
disposition, retention authority. Record creation intent before opening and bind the
created identity after re-enumeration. Every executable single-tab action requires one
verified owner and direct readback. Batch only independent in-app tabs with one owner per
stable identity; keep dependent work serial.

## Reconciliation and Cleanup

Reconcile the task-local tab ledger before finishing. Resume ownership only from the same
revalidated browser surface/session, tab identity, and target fingerprint; otherwise mark
ownership `Not verified`. Retain a task-created tab only when the user explicitly
requested it; otherwise close identity-matched task-created tabs and restore state
only within verified host policy and user authority. If lifecycle effects on shared
state are unknown or prohibited, leave affected cleanup incomplete and report it. Never close a pre-existing user tab without authority. After
interruption, do not close from a stale handle, URL match, or unverifiable ownership.
