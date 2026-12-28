"""Repository entry, evidence and routing contracts for a standalone install."""

import json
from pathlib import Path
import re
import subprocess
import tempfile
import unittest


TESTS = Path(__file__).resolve().parent
SKILL = TESTS.parents[1] / "skills/forgeway"
ROOT = SKILL / "tooling/repository"


class ProfileTests(unittest.TestCase):
    def test_entry_and_authority(self):
        self.assertIn("tooling/repository/README.md", (SKILL / "SKILL.md").read_text())
        self.assertFalse(list(ROOT.rglob("SKILL.md")))
        router = (ROOT / "README.md").read_text()
        for profile in ("audit", "review", "delivery"):
            self.assertIn(f"({profile}/README.md)", router)
            self.assertTrue((ROOT / profile / "README.md").is_file())
        for profile in ("audit", "review"):
            text = (ROOT / profile / "README.md").read_text()
            self.assertIn("../shared/project-grounding.md", text)
            self.assertIn("../../operations/browser/references/frontend-visual-evidence.md", text)
        self.assertIn("Not verified", (ROOT / "shared/project-grounding.md").read_text())
        self.assertIn("只读", router)
        self.assertIn("可行性", router)
        self.assertIn("纯静态", router)
        self.assertIn("one immutable", (ROOT / "review/README.md").read_text())

    def test_scope_and_reading_depth(self):
        audit = ROOT / "audit"
        java = (audit / "references/java-profile.md").read_text()
        self.assertNotIn("(java-engineering.md)", java)
        self.assertIn("(../README.md#route-map)", java)
        self.assertIn("only for the named concern", (audit / "README.md").read_text())
        self.assertNotIn("backend-only Rust", (audit / "README.md").read_text())
        delivery = (ROOT / "delivery/README.md").read_text()
        baseline = next(line for line in delivery.splitlines() if line.startswith("| Commit, push"))
        self.assertNotIn("execution durability", baseline)
        self.assertIn("ordinary completed-change commit/push does not load", delivery.lower())
        self.assertIn("feasibility question", delivery)

    def test_synthetic_case_contracts(self):
        rows = json.loads((TESTS / "cases.json").read_text())
        self.assertEqual(len(rows), len({c["id"] for c in rows}))
        for profile in ("audit", "review", "delivery"):
            modes = {c["kind"] for c in rows if c["expected_profile"] == profile}
            self.assertTrue({"route", "critical-stop"} <= modes)
        for row in rows:
            self.assertNotIn(row["expected_profile"], row["excluded_profiles"])
            if row["mode"] == "explicit":
                self.assertIn("$forgeway", row["prompt"])
        case = next(c for c in rows if c["id"] == "git-delivery-bounded-api-only")
        answer = case["decision_oracle"]["expected_final"]
        self.assertEqual("forgeway", answer["selected_skill"])
        self.assertIn("failure:github-api", answer["process"])
        self.assertIn("git-ssh", answer["not_verified"])
        self.assertNotIn("failure:all-git", answer["process"])

    def test_replay_requires_real_failure_and_matching_candidate(self):
        with tempfile.TemporaryDirectory() as tmp:
            control, candidate = Path(tmp) / "control", Path(tmp) / "candidate"
            control.mkdir()
            candidate.mkdir()
            check = Path(tmp) / "verify.mjs"
            check.write_text("""
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
test("button", () => assert.equal(path.basename(process.env.APP_SOURCE_ROOT), "candidate", "single target"));
""")
            command = ["python3", "-B", str(ROOT / "review/scripts/replay-ui-regression.py"),
                       "--control-root", str(control), "--candidate-root", str(candidate),
                       "--name", "button", "--root-env", "APP_SOURCE_ROOT", "--assertion"]
            for expected, fragment in ((0, "single target"), (1, "unrelated")):
                result = subprocess.run(command + [fragment, "--", "node", "--test", "--test-reporter=tap", str(check)],
                                        capture_output=True, text=True, timeout=20)
                self.assertEqual(expected, result.returncode, result.stderr)

    def test_document_authority_and_optional_registry(self):
        entry = (ROOT / "review/README.md").read_text()
        self.assertIn("documentation-authority-review.md", entry)
        review = (ROOT / "review/references/documentation-authority-review.md").read_text()
        for term in ("Structured artifact gate", "newly frozen basis"):
            self.assertIn(term, review)
        components = (ROOT / "audit/references/frontend-component-system.md").read_text()
        for term in ("without treating the Registry as the props", "Whole-image similarity metrics are diagnostic",
                     "optional assets are absent"):
            self.assertIn(term, components)
        for path in (ROOT / "audit/references/frontend-profile.md", ROOT / "audit/references/visual-direction-and-anti-slop.md",
                     ROOT / "review/references/standards-and-spec.md"):
            self.assertIn("design-root", path.read_text())
        for profile in ("review", "audit"):
            cases = (TESTS / profile / "eval-cases.md").read_text()
            self.assertNotIn("ui-spec-design-completeness/1: complete", cases)
            self.assertNotIn("producer result `complete`", cases)
        for word in ("`navigation-reference`", "`copied-authority`"):
            self.assertIn(word, (TESTS / "review/eval-cases.md").read_text())

    def test_project_grounding(self):
        repo_audit_expected = (
            (
                "Audit this Vue app's client route against the backend controller, gateway context, auth scope, production config, and failure states.",
                "Trigger State/Data plus Build/Tooling and project grounding for the bounded provider/consumer chain.",
                "Audit only a local CSS color token rename with no reachable API, build, runtime, or cross-repo effect.",
                "Keep project grounding inactive and unrelated profiles out of scope.",
            ),
            (
                "Audit whether this Java service's source profiles, packaged resources, startup exclusions, and target service registration resolve consistently.",
                "Trigger Build/Migration plus project grounding; keep source, artifact, and runtime evidence distinct.",
                "Audit this Java DTO naming only; no runtime, persistence, public contract, or cross-repo behavior is in scope.",
                "Keep project grounding inactive; do not scan profiles, schemas, or sibling repositories.",
            ),
            (
                "Audit this Rust service's packaged configuration, startup registration, durable migration compatibility, and consumer handoff.",
                "Trigger the audit profile with project grounding; keep source, artifact, and runtime evidence distinct.",
                "Audit only a private Rust naming cleanup with no reachable runtime, packaging, API, persistence, or cross-repository effect.",
                "Keep project grounding inactive and unrelated profiles out of scope.",
            ),
        )
        evidence = (TESTS / "audit/eval-cases.md").read_text()
        for group in repo_audit_expected:
            for term in group:
                self.assertIn(term, evidence)
        review = (TESTS / "review/eval-cases.md").read_text()
        self.assertIn("Trigger project grounding; treat same-basis artifacts as intent", review)
        self.assertIn("Keep runtime, schema, integration, and migration grounding", review)

    def test_repo_delivery_grounding_record_never_inverts_git_authority(self) -> None:
        skill = (ROOT / "delivery/README.md").read_text(encoding="utf-8")
        checklist = (ROOT / "delivery/references/checklist.md").read_text(encoding="utf-8")
        evals = (TESTS / "delivery/eval-cases.md").read_text(
            encoding="utf-8"
        )
        self.assertIn(
            "A grounding record may identify evidence gaps, but it never authorizes stage, commit, push,\n  integration, cleanup, or pull-request actions.",
            checklist,
        )
        self.assertIn("references/checklist.md", skill)
        trigger = evals.split("## Trigger Eval\n", 1)[1].split("\n## Non-Trigger Eval", 1)[0]
        non_trigger = evals.split("## Non-Trigger Eval\n", 1)[1].split("\n## Quality Eval", 1)[0]
        quality = evals.split("## Quality Eval\n", 1)[1]
        self.assertIn("grounding record", trigger.lower())
        self.assertIn("stage and commit", trigger.lower())
        self.assertIn("grounding record", non_trigger.lower())
        self.assertIn("do not stage, commit, push, or open a pull request", non_trigger.lower())
        self.assertIn("Grounding-record authority", quality)
        self.assertIn("requires independent Git-delivery authority", quality)

    def test_visual_completion_rubric_preserves_qualifying_pass_and_rechecks(self) -> None:
        # Static rubric/protocol alignment, not proof of a rendered comparison.
        evals = (TESTS / "review/eval-cases.md").read_text(encoding="utf-8")
        quality = evals.split("## Quality Eval\n", 1)[1].split("\n## ", 1)[0]
        rows = [
            [cell.strip() for cell in line.split("|")[1:-1]]
            for line in quality.splitlines()
            if line.startswith("| Visual-completion profile |")
        ]
        self.assertEqual(1, len(rows))
        self.assertEqual(3, len(rows[0]))
        _, expected, rejected = rows[0]
        for term in (
            "source/revision/approval", "separate source/current/target rows", "mapping",
            "one qualifying same-viewport/state comparison", "full required coverage",
            "correction", "evidence-invalidation", "stricter accepted project rechecks",
            "computed checks", "real assets/fallback", "states and specified breakpoints",
        ):
            with self.subTest(expected=term):
                self.assertIn(term, expected)
        for term in (
            "solely to reach two without a stricter accepted project requirement",
            "skips a required recheck", "a single screenshot", "static checks", "generic fallback assets",
        ):
            with self.subTest(rejected=term):
                self.assertIn(term, rejected)
        self.assertNotIn("two same-viewport/state passes", expected)
        protocol = " ".join(" ".join((SKILL / f"tooling/operations/browser/references/{name}.md").read_text(encoding="utf-8")
                                   for name in ("frontend-visual-evidence", "visual-runtime", "visual-handoff", "visual-capture")).split())
        self.assertIn("If all applicable acceptance passes, close without repeating an unchanged comparison", protocol)
        self.assertIn("Every required runtime recheck needs new runtime evidence", protocol)
        self.assertIn("required_comparison_passes`; omission means one", protocol)

    def test_adopted_ui_governance_requires_behavioral_closure(self) -> None:
        skill = (ROOT / "review/README.md").read_text(encoding="utf-8")
        design = (ROOT / "review/references/ui-components-and-tokens.md").read_text(encoding="utf-8")
        evals = (TESTS / "review/eval-cases.md").read_text(encoding="utf-8")
        normalized_design = " ".join(design.split())
        self.assertIn("references/ui-components-and-tokens.md", skill)
        self.assertIn("project-native negative tests", design)
        self.assertIn("optional Registry or token pipeline is `Not applicable`", normalized_design)
        self.assertIn("Whole-image similarity is diagnostic only", normalized_design)
        self.assertIn("marker-only documentation", evals)
