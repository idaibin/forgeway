#!/usr/bin/env python3
"""Deterministic policy tests for adopted DESIGN.md completeness."""

from __future__ import annotations

import contextlib
import copy
import importlib.util
import io
import json
import re
import sys
import tempfile
import unittest
from unittest import mock
from pathlib import Path

import yaml


ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "skills/forgeway/tooling/frontend/specification" / "scripts" / "validate-design-md-completeness.py"
FIXTURES = ROOT / "tests/frontend/fixtures" / "design-md-completeness"
SPEC = importlib.util.spec_from_file_location("design_md_completeness", SCRIPT)
assert SPEC and SPEC.loader
CHECKER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(CHECKER)

SOURCE_ARTIFACT = FIXTURES / "source-evidence.txt"
SOURCE_HASH = CHECKER.sha256(SOURCE_ARTIFACT)
MULTILINGUAL_OVERVIEWS = {
    "english": "This restrained system supports dense operational work while preserving a calm, high-contrast hierarchy for repeated daily use.",
    "russian": "Эта система предназначена для ежедневной работы с большим объёмом данных. Контраст помогает различать основные действия и второстепенное содержимое.",
    "arabic": "يدعم هذا النظام العمل اليومي مع البيانات الكثيفة ويحافظ على تسلسل بصري واضح. يميز التباين بين الإجراءات الرئيسية والمحتوى الثانوي.",
    "hindi": "यह प्रणाली दैनिक कार्य और सघन जानकारी के लिए बनाई गई है। स्पष्ट दृश्य क्रम मुख्य कार्यों और सहायक सामग्री के बीच अंतर बनाए रखता है.",
}


def lint_pass(path: Path) -> dict:
    text = path.read_text(encoding="utf-8")
    raw = text.split("---", 2)[1]
    parsed = yaml.safe_load(raw)
    return {"findings": [], "summary": {"errors": 0, "warnings": 0, "infos": 0}, "parsed": parsed}


def evaluate(path: Path, *, stage: str = "candidate", shared: str = "present", approval=None):
    approval_path = None
    approval_hash = None
    if stage == "adopted":
        temporary = tempfile.NamedTemporaryFile(suffix=".json", delete=False)
        approval_path = Path(temporary.name)
        temporary.close()
        approval_path.write_text(json.dumps({
            "status": "approved", "design_sha256": approval,
            "approved_by_id": "design-owner", "proposer_id": "spec-author",
            "implementer_id": "frontend-owner",
        }), encoding="utf-8")
        approval_hash = CHECKER.sha256(approval_path)
    try:
        return CHECKER.evaluate_document(
            path,
            stage=stage,
            shared_components=shared,
            source_ref="selected-source:fixture",
            source_artifact=SOURCE_ARTIFACT,
            source_sha256=SOURCE_HASH,
            source_status="approved",
            approval_design_sha256=None,
            approved_by=None,
            proposer=None,
            implementer=None,
            official_lint=lint_pass(path),
            official_status=0,
            lint_command="official-lint-fixture",
            approval_record=approval_path,
            approval_record_sha256=approval_hash,
        )
    finally:
        if approval_path:
            approval_path.unlink(missing_ok=True)


def starter_template_section(name: str) -> str:
    template = ROOT / "skills/forgeway/tooling/frontend/specification" / "assets" / "DESIGN.md"
    return CHECKER.parse_document_bytes(template.read_bytes())[1][name]


class DesignMdCompletenessTests(unittest.TestCase):
    def status(self, result):
        return result["shared_authority_completeness"]["status"]

    def errors(self, result):
        return result["shared_authority_completeness"]["errors"]

    def test_meaningful_prose_is_language_neutral(self) -> None:
        chinese = "主色用于关键操作，表面色用于内容区域。错误状态保持独立语义，并确保文字、图标和焦点在不同背景下清晰可辨。"
        self.assertTrue(CHECKER.meaningful_prose(chinese))
        self.assertFalse(CHECKER.meaningful_prose("颜色很好看"))
        for language, text in MULTILINGUAL_OVERVIEWS.items():
            with self.subTest(language=language):
                self.assertTrue(CHECKER.meaningful_prose(text))

    def test_multilingual_overview_preserves_candidate_readiness(self) -> None:
        for language, text in MULTILINGUAL_OVERVIEWS.items():
            with self.subTest(language=language):
                path = self.mutate("complete.md", lambda document: re.sub(
                    r"(?s)(## Overview\n).*?(?=\n## Colors)",
                    lambda match: match[1] + "\n" + text + "\n", document,
                ))
                result = evaluate(path)
                self.assertEqual([], self.errors(result))
                self.assertEqual("ready-for-human-approval", self.status(result))

    def test_unicode_words_do_not_swallow_adjacent_cjk_units(self) -> None:
        texts = (
            "UI界面为每日密集操作保留明确层级与一致反馈。API状态使用独立颜色和可读标签表达等待失败与恢复。Web内容区域通过留白和对比区分主要任务与辅助信息。App焦点始终清晰可见，支持键盘连续完成常见工作。",
            "API接口状态保持清晰可辨，UI页面层级支持持续操作，Web正文通过对比突出主要任务，App错误恢复使用明确提示并保留输入内容。",
            "UI画面では主要な操作を明確に示します。API状態の変化は読みやすいラベルで伝えます。Web本文は十分な余白で整理します。App操作の焦点は常に見えるようにします。",
        )
        for text in texts:
            with self.subTest(text=text):
                self.assertTrue(CHECKER.meaningful_prose(text))
                path = self.mutate("complete.md", lambda document: re.sub(
                    r"(?s)(## Overview\n).*?(?=\n## Colors)",
                    lambda match: match[1] + "\n" + text + "\n", document,
                ))
                self.assertEqual("ready-for-human-approval", self.status(evaluate(path)))

    def test_prose_size_diversity_and_markup_guards_are_unchanged(self) -> None:
        # Structural thresholds only: this does not certify semantic quality.
        boundary = "alpha bravo charm delta eagle fable gamma hotel"
        self.assertTrue(CHECKER.meaningful_prose(boundary))
        for text in (
            boundary.replace("hotel", "innn"),
            "alphabet bravo charm delta eagle fable gamma",
            "alpha " * 10,
            "система " * 10,
            "النظام " * 10,
            "", "*** ___ ### >>> ---", "☀ ☂ ☃ ☄ ★ ☆ ☇ ☈ " * 10,
            "```text\n" + boundary + "\n```",
            "~~~text\n" + boundary + "\n~~~",
            "`" + boundary + "`",
        ):
            with self.subTest(text=text):
                self.assertFalse(CHECKER.meaningful_prose(text))

    def test_application_prose_replaces_ungoverned_starter_sections(self) -> None:
        result = evaluate(FIXTURES / "complete.md")
        self.assertEqual("ready-for-human-approval", self.status(result))
        self.assertNotIn("Overview retains starter template prose", self.errors(result))
        self.assertNotIn("Elevation & Depth retains starter template prose", self.errors(result))

    def test_complete_first_adoption_is_ready_for_human_approval(self) -> None:
        result = evaluate(FIXTURES / "complete.md")
        self.assertEqual("ready-for-human-approval", self.status(result))
        self.assertEqual([], self.errors(result))

    def test_adopted_result_requires_exact_design_hash_approval(self) -> None:
        path = FIXTURES / "complete.md"
        result = evaluate(path, stage="adopted", approval=CHECKER.sha256(path))
        self.assertEqual("awaiting-trusted-approval-verification", self.status(result))

    def test_reasoned_omissions_pass_when_no_shared_components_exist(self) -> None:
        result = evaluate(FIXTURES / "omitted.md", shared="absent")
        self.assertEqual("ready-for-human-approval", self.status(result))

    def test_prose_only_officially_valid_document_is_not_ready(self) -> None:
        result = evaluate(FIXTURES / "prose-only.md", shared="present")
        self.assertEqual("not-ready", self.status(result))
        self.assertIn("H2 sections must be the eight canonical headings in canonical order", self.errors(result))
        self.assertIn("colors requires machine tokens or omitted+reason", self.errors(result))

    def mutate(self, source: str, transform) -> Path:
        content = (FIXTURES / source).read_text(encoding="utf-8")
        temporary = tempfile.NamedTemporaryFile(suffix=".md", delete=False)
        path = Path(temporary.name)
        temporary.close()
        path.write_text(transform(content), encoding="utf-8")
        self.addCleanup(path.unlink, missing_ok=True)
        return path

    def test_empty_omitted_reason_fails(self) -> None:
        path = self.mutate("omitted.md", lambda text: text.replace(
            'reason: "This identity has no shared spacing scale; each accepted feature owns layout spacing."',
            'reason: ""',
        ))
        self.assertIn("omitted.spacing requires a concrete non-empty reason", self.errors(evaluate(path, shared="absent")))

    def test_unknown_h2_cannot_replace_canonical_h2(self) -> None:
        path = self.mutate("complete.md", lambda text: text.replace("## Shapes", "## Shape Language"))
        self.assertEqual("not-ready", self.status(evaluate(path)))

    def test_canonical_h2_order_is_required(self) -> None:
        def swap(text: str) -> str:
            colors = text.index("## Colors")
            typography = text.index("## Typography")
            layout = text.index("## Layout")
            return text[:colors] + text[typography:layout] + text[colors:typography] + text[layout:]
        self.assertEqual("not-ready", self.status(evaluate(self.mutate("complete.md", swap))))

    def test_component_omission_fails_when_shared_consumers_exist(self) -> None:
        result = evaluate(FIXTURES / "omitted.md", shared="present")
        self.assertIn("shared component consumers exist, so component token entries are required", self.errors(result))

    def test_token_group_without_prose_binding_fails(self) -> None:
        path = self.mutate(
            "complete.md",
            lambda text: text.replace("`primary`", "the main color", 1).replace(
                "`surface`", "the page background", 1
            ),
        )
        self.assertIn("Colors must bind prose to every `colors` token name: primary, surface", self.errors(evaluate(path)))

    def test_stale_approval_hash_fails(self) -> None:
        result = evaluate(FIXTURES / "complete.md", stage="adopted", approval="b" * 64)
        self.assertIn("human approval record must bind the exact current DESIGN.md SHA-256", self.errors(result))

    def test_source_hash_must_bind_source_artifact_bytes(self) -> None:
        result = CHECKER.evaluate_document(
            FIXTURES / "complete.md",
            stage="candidate",
            shared_components="present",
            source_ref="selected-source:fixture",
            source_artifact=SOURCE_ARTIFACT,
            source_sha256="a" * 64,
            source_status="approved",
            approval_design_sha256=None,
            approved_by=None,
            proposer=None,
            implementer=None,
            official_lint=lint_pass(FIXTURES / "complete.md"),
            official_status=0,
            lint_command="official-lint-fixture",
        )
        self.assertIn(
            "approved visual/source evidence SHA-256 must match source artifact bytes",
            self.errors(result),
        )

    def test_starter_placeholders_fail_even_with_tokens(self) -> None:
        path = self.mutate(
            "complete.md",
            lambda text: text.replace("name: Complete Example", "name: Replace with accepted name"),
        )
        self.assertIn(
            "frontmatter name must replace the starter placeholder", self.errors(evaluate(path))
        )

    def test_overview_starter_template_fails_full_completeness_evaluation(self) -> None:
        path = self.mutate(
            "complete.md",
            lambda text: re.sub(
                r"(?ms)(^## Overview\s*\n).*?(?=^## |\Z)",
                lambda match: match.group(1) + "\n" + starter_template_section("Overview") + "\n\n",
                text,
                count=1,
            ),
        )
        self.assertIn("Overview retains starter template prose", self.errors(evaluate(path)))

    def test_elevation_template_detection_is_case_insensitive(self) -> None:
        path = self.mutate(
            "complete.md",
            lambda text: re.sub(
                r"(?ms)(^## Elevation & Depth\s*\n).*?(?=^## |\Z)",
                lambda match: match.group(1) + "\n" + starter_template_section("Elevation & Depth").swapcase() + "\n\n",
                text,
                count=1,
            ),
        )
        self.assertIn("Elevation & Depth retains starter template prose", self.errors(evaluate(path)))

    def test_token_dump_and_empty_canonical_sections_fail(self) -> None:
        path = self.mutate(
            "complete.md",
            lambda text: re.sub(
                r"## (Overview|Elevation & Depth|Do's and Don'ts)\n.*?(?=\n## |\Z)",
                lambda match: f"## {match.group(1)}\n\n",
                text,
                flags=re.DOTALL,
            ),
        )
        result = evaluate(path)
        self.assertIn("Overview requires non-placeholder application semantics", self.errors(result))
        self.assertEqual("not-ready", self.status(result))

    def test_fenced_token_names_do_not_bind_unrelated_prose(self) -> None:
        path = self.mutate(
            "complete.md",
            lambda text: re.sub(
                r"## Colors\n.*?(?=\n## Typography)",
                "## Colors\n\nThis paragraph discusses a generic interface without assigning any named semantic role to an actual token in the product.\n\n```text\n`primary` `surface`\n```\n",
                text,
                flags=re.DOTALL,
            ),
        )
        self.assertIn(
            "Colors must bind prose to every `colors` token name: primary, surface",
            self.errors(evaluate(path)),
        )

    def test_approval_record_identity_normalization_blocks_collision(self) -> None:
        path = FIXTURES / "complete.md"
        temporary = tempfile.NamedTemporaryFile(suffix=".json", delete=False)
        record = Path(temporary.name)
        temporary.close()
        record.write_text(json.dumps({
            "status": "approved", "design_sha256": CHECKER.sha256(path),
            "approved_by_id": "Frontend-Owner ", "proposer_id": "spec-author",
            "implementer_id": "frontend-owner",
        }), encoding="utf-8")
        self.addCleanup(record.unlink, missing_ok=True)
        result = CHECKER.evaluate_document(
            path, stage="adopted", shared_components="present",
            source_ref="selected-source:fixture", source_artifact=SOURCE_ARTIFACT,
            source_sha256=SOURCE_HASH, source_status="approved",
            approval_design_sha256=None, approved_by=None, proposer=None, implementer=None,
            official_lint=lint_pass(path), official_status=0,
            lint_command="official-lint-fixture", approval_record=record,
            approval_record_sha256=CHECKER.sha256(record),
        )
        self.assertIn("human approver, proposer, and implementer identities must be distinct", self.errors(result))

    def approval_main(self, changes):
        design = FIXTURES / "complete.md"
        values = {
            "status": "approved", "design_sha256": CHECKER.sha256(design),
            "approved_by_id": "design-owner", "proposer_id": "spec-author",
            "implementer_id": "frontend-owner",
        }
        values.update(changes)
        with tempfile.TemporaryDirectory() as directory:
            record = Path(directory) / "approval.json"
            record.write_text(json.dumps(values), encoding="utf-8")
            argv = [
                "checker", str(design), "--stage", "adopted", "--shared-components", "present",
                "--source-ref", "selected-source:fixture", "--source-artifact", str(SOURCE_ARTIFACT),
                "--source-sha256", SOURCE_HASH, "--source-status", "approved",
                "--approval-record", str(record), "--approval-record-sha256", CHECKER.sha256(record),
            ]
            output = io.StringIO()
            with (
                mock.patch.object(sys, "argv", argv),
                mock.patch.object(CHECKER, "run_official_lint", return_value=(lint_pass(design), 0, "policy-only-parser-fixture")),
                contextlib.redirect_stdout(output),
            ):
                try:
                    status = CHECKER.main()
                except Exception as error:
                    self.fail(f"checker must return structured rejection, not {type(error).__name__}: {error}")
            return status, json.loads(output.getvalue())

    def test_main_rejects_non_string_approval_identities_as_json(self) -> None:
        for field in ("approved_by_id", "proposer_id", "implementer_id"):
            for value in (123, 0, 1.5, True, False, None, {}, {"id": "owner"}, [], ["owner"]):
                with self.subTest(field=field, value=value):
                    status, result = self.approval_main({field: value})
                    self.assertEqual(1, status)
                    self.assertEqual("not-ready", self.status(result))
                    self.assertIn(f"approval record {field} must be a non-empty string", self.errors(result))

    def test_main_rejects_empty_approval_identities_as_json(self) -> None:
        for field in ("approved_by_id", "proposer_id", "implementer_id"):
            for value in ("", " \t\n", "\u3000"):
                with self.subTest(field=field, value=value):
                    status, result = self.approval_main({field: value})
                    self.assertEqual(1, status)
                    self.assertEqual("not-ready", self.status(result))
                    self.assertIn(f"approval record {field} must be a non-empty string", self.errors(result))

    def test_main_preserves_unicode_identity_and_approval_boundaries(self) -> None:
        status, result = self.approval_main({
            "approved_by_id": " 审批负责人 ", "proposer_id": "Автор спецификации",
            "implementer_id": "منفذ الواجهة",
        })
        self.assertEqual(1, status)
        self.assertEqual("awaiting-trusted-approval-verification", self.status(result))
        self.assertEqual([], self.errors(result))
        status, result = self.approval_main({"approved_by_id": " ＡＵＴＨＯＲ ", "proposer_id": "author"})
        self.assertEqual(1, status)
        self.assertEqual("not-ready", self.status(result))
        self.assertIn("human approver, proposer, and implementer identities must be distinct", self.errors(result))

    def test_invalid_identity_does_not_replace_exact_hash_gate(self) -> None:
        status, result = self.approval_main({"approved_by_id": 123, "design_sha256": "a" * 64})
        self.assertEqual(1, status)
        self.assertEqual("not-ready", self.status(result))
        self.assertIn("approval record approved_by_id must be a non-empty string", self.errors(result))
        self.assertIn("human approval record must bind the exact current DESIGN.md SHA-256", self.errors(result))

    def test_missing_parser_binding_never_installs(self) -> None:
        with mock.patch.dict("os.environ", {}, clear=True), mock.patch.object(CHECKER.subprocess, "run") as run:
            with self.assertRaisesRegex(RuntimeError, "DESIGN_MD_PACKAGE_ROOT"):
                CHECKER.run_official_lint(b"# Design")
            run.assert_not_called()

    def test_workflow_requires_network_permission_only_for_network_effects(self) -> None:
        # Static instruction alignment; this does not assert network isolation.
        workflow = (ROOT / "skills/forgeway/tooling/frontend/specification/references/workflow.md").read_text(encoding="utf-8")
        gate = workflow.split("## Lint And Diff Gates\n", 1)[1].split("\n## ", 1)[0]
        gate = re.sub(r"\s+", " ", gate)
        self.assertIn("Use the existing pinned local CLI", gate)
        self.assertIn("design-md-contract.md#cli-and-version-policy", gate)
        self.assertIn("require network authorization only for a step that downloads a package or uses the network", gate)
        self.assertNotIn("gates require external tool access and network authorization", gate)
        self.assertIn("Run lint for every changed", gate)
        self.assertIn("Run diff against the previous accepted file", gate)
        self.assertIn("first accepted creation", gate)
        self.assertIn("mark the gate `Not verified` and keep the readiness result `Not Ready`", gate)
        contract = (ROOT / "skills/forgeway/tooling/frontend/specification/references/design-md-contract.md").read_text(encoding="utf-8")
        self.assertIn("existing `@google/design.md@0.4.0` package", contract)
        self.assertIn("Obtain authorization before any CLI step that downloads a package or uses the network", contract)
        self.assertIn("does not\ninstall dependencies", contract)

    def test_wrong_parser_version_never_installs(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            Path(directory, "package.json").write_text(json.dumps({"name": "@google/design.md", "version": "0.0.0"}))
            with mock.patch.dict("os.environ", {"DESIGN_MD_PACKAGE_ROOT": directory}), mock.patch.object(CHECKER.subprocess, "run") as run:
                with self.assertRaisesRegex(RuntimeError, "version mismatch"):
                    CHECKER.run_official_lint(b"# Design")
                run.assert_not_called()

    def test_official_flow_mapping_is_not_rejected_by_policy_parser(self) -> None:
        path = self.mutate(
            "complete.md",
            lambda text: text.replace(
                'colors:\n  primary: "#1A1C1E"\n  surface: "#F7F5F2"',
                'colors: {primary: "#1A1C1E", surface: "#F7F5F2"}',
            ),
        )
        lint, status, command = CHECKER.run_official_lint(path.read_bytes())
        result = CHECKER.evaluate_document(
            path, stage="candidate", shared_components="present",
            source_ref="selected-source:fixture", source_artifact=SOURCE_ARTIFACT,
            source_sha256=SOURCE_HASH, source_status="approved",
            approval_design_sha256=None, approved_by=None, proposer=None, implementer=None,
            official_lint=lint, official_status=status, lint_command=command,
        )
        self.assertEqual("ready-for-human-approval", self.status(result))

    def test_main_reports_corrupt_starter_asset_as_not_verified_json(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            package = Path(directory)
            (package / "scripts").mkdir()
            (package / "assets").mkdir()
            (package / "assets" / "DESIGN.md").write_text("missing frontmatter fence\n")
            design = FIXTURES / "complete.md"
            argv = [
                "checker", str(design), "--stage", "candidate", "--shared-components", "present",
                "--source-ref", "selected-source:test", "--source-artifact", str(SOURCE_ARTIFACT),
                "--source-sha256", SOURCE_HASH, "--source-status", "approved",
            ]
            output = io.StringIO()
            with (
                mock.patch.object(sys, "argv", argv),
                mock.patch.object(CHECKER, "__file__", str(package / "scripts" / "check.py")),
                mock.patch.object(CHECKER, "run_official_lint", return_value=(lint_pass(design), 0, "official-lint-fixture")),
                contextlib.redirect_stdout(output),
            ):
                self.assertEqual(2, CHECKER.main())
            result = json.loads(output.getvalue())
            self.assertEqual("not-verified", result["status"])
            self.assertIn("frontmatter must start on line 1", result["error"])

    def test_main_rejects_source_artifact_drift(self) -> None:
        design = self.mutate("complete.md", lambda text: text)
        source = self.mutate("source-evidence.txt", lambda text: text)
        original_lint = CHECKER.run_official_lint

        def mutate_after_snapshot(raw):
            result = original_lint(raw)
            source.write_text("changed source bytes", encoding="utf-8")
            return result

        argv = [
            "checker", str(design), "--stage", "candidate", "--shared-components", "present",
            "--source-ref", "selected-source:test", "--source-artifact", str(source),
            "--source-sha256", CHECKER.sha256(source), "--source-status", "approved",
        ]
        with (
            mock.patch.object(sys, "argv", argv),
            mock.patch.object(CHECKER, "run_official_lint", mutate_after_snapshot),
            contextlib.redirect_stdout(io.StringIO()),
        ):
            self.assertEqual(2, CHECKER.main())


if __name__ == "__main__":
    unittest.main()
