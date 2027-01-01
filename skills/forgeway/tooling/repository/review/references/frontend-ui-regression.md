# Visible UI change checks

Review the implementation evidence for these gates. Source edits and test execution require separate scope. `SKILL_DIR` is the installed Forgeway directory.

Apply to the changed surface on each target, including a project's first page. Use the project's existing tests and verification record. Choose only rows affected by the request.

| Change | Before implementation | Independent review and passing evidence |
| --- | --- | --- |
| Visible words or controls | List each addition or replacement with the original instruction or confirmed source, location, trigger and channel. Include text bound from status/reason fields, conditional branches, notifications, tooltips and recovery buttons. Preserve existing approved feedback at its trigger. | Inventory the actual rendered delta against the accepted baseline, including a reachable exceptional state. Exercise both the state that must stay silent and any approved feedback in its own state. A candidate spec, a test expectation or a server string cannot authorize a new display. Flag the specific unsupported addition even if all tests pass. |
| Selected design or screenshot | Open the selected frame/version or accepted export. For each affected state fix the target viewport, regions in order, content that belongs in them, and important geometry or image fitting. Map those observations to components before styling. If the source is inaccessible, use an accepted equivalent or keep that design decision open. | Compare the rendered target to the same frame, state and viewport. Check the shell, missing/extra regions and hit areas before polish. Use DOM geometry for measurable claims and a side-by-side or overlay for appearance. A mismatched region requires correction. Source-only checks or a screenshot of the implementation alone leave visual acceptance open. Reuse the existing [visual evidence procedure](../../../operations/browser/references/frontend-visual-evidence.md). |
| Component reuse and repeated interaction | Apply the component reuse gate below before editing source. | Trace the real hit target and its feedback through the public entry. Check the entire hit area, accessible role, hover, press, visible keyboard focus and activation where applicable. Preserve distinctions such as link versus command and independent sibling actions. |

## Component reuse gate

Retain the mandatory project-wide static UI check under the [red line](../../../../standards/ui-components-and-tokens.md#component-reuse-red-lines); affected runtime verification is scoped independently. For copy-only changes with unchanged markup, role, hit area, feedback and behavior,
verify the new copy and its visible impact. Reopen component ownership when one of
those interaction boundaries changes.

Before writing source, trace each affected control to the nearest accepted consumer and the current project's public component, style variant and design rules. Record the consumer, public entry and ownership of markup, hit area, feedback and business callback in the existing spec, task or handoff. Check the actual component and caller so the record identifies what runs.

Use an applicable public entry. Prohibit a page-local copy or override that bypasses its supported behavior, including recreating a header action with a raw button and a static icon. Adopting a shell or layout class leaves each nested action subject to the same check. If no public entry fits, record the failed contract and affected consumers. Apply the [component reuse rules](../../../../standards/ui-components-and-tokens.md#component-reuse-red-lines) at each call site. Reject page overrides even if the screenshot matches. Use default styling, documented component parameters or approved globally maintained variants only. If unsupported, report the gap and wait for the user's decision before changing the affected UI or extending the component.

Review the rendered control and its call chain, including nested text and icons. A verified bypass of an applicable public owner is a blocking finding. Missing runtime evidence leaves the runtime result unverified.

## Regression and completion

During a read-only review, check the available regression evidence and record any gaps.

When authorized to implement and test a fix, put the smallest discriminating assertion in the normal project test entry. Run it against the prior faulty component or a labeled, isolated reconstruction and the corrected candidate with the same harness and inputs. Require the intended assertion to fail on the control and pass on the candidate. A setup error, skipped test or updated expected output does not qualify. For a single Node TAP test the bundled [replay tool](../scripts/replay-ui-regression.py) checks both outcomes. Run from the test workspace with its own root variable, test name and assertion message. Other runners can use their native equivalent. Existing verified checks can be reused on a matching basis.

Report each affected row with its source, observed result and evidence location. A confirmed unauthorized addition, design mismatch or unjustified second owner prevents a pass. Missing decisive evidence leaves the affected row unverified. A matching no-op needs no new component, text, test or specification. Pure internal changes with no affected UI contract use their existing checks.

For example, a Node project that uses `APP_SOURCE_ROOT` can replay one test as follows. Set the three path variables to the installed Skill and the two source snapshots. Both runs use the same test file.

```sh
python3 "$SKILL_DIR/tooling/repository/review/scripts/replay-ui-regression.py" --root-env APP_SOURCE_ROOT \
  --control-root "$FAULTY_ROOT" --candidate-root "$FIXED_ROOT" \
  --name "card header activation" --assertion "heading must be one hit target" \
  -- node --test --test-reporter=tap --test-name-pattern="^card header activation$" header.test.mjs
```
