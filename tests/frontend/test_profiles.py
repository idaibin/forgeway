"""Standalone frontend profile, source-owner and handoff regressions."""
import json
from pathlib import Path
import re
import unittest


ROOT = Path(__file__).resolve().parents[2]
SKILL = ROOT / "skills/forgeway"
PROFILES = SKILL / "tooling/frontend"
UI_SPEC_DESIGN_COMPLETENESS_TOKENS = (
    "@google/design.md@0.4.0",
    "9bf8eae67128b6cc55ad9bf86665767deb4c11cd",
    "official-format-valid",
    "ui-spec-design-completeness/1",
    "ready-for-human-approval",
    "awaiting-trusted-approval-verification",
    "trusted human approval",
    "same exact immutable result",
    "scripts/validate-design-md-completeness.py",
)


class FrontendProfiles(unittest.TestCase):
    def test_design_policy_is_separate_from_format(self):
        owner = PROFILES / "specification"
        self.assertTrue((owner / "scripts/validate-design-md-completeness.py").is_file())
        contract = " ".join((owner / "references/design-md-contract.md").read_text().split())
        for token in UI_SPEC_DESIGN_COMPLETENESS_TOKENS:
            self.assertIn(token, contract)

    def test_route_links_and_reference_budget(self):
        self.assertIn("(tooling/frontend/README.md)", (SKILL / "SKILL.md").read_text())
        self.assertFalse(list(PROFILES.rglob("SKILL.md")))
        browser = SKILL / "tooling/operations/browser/references"
        paths = set(PROFILES.rglob("*.md")) | {browser / "frontend-visual-evidence.md", *browser.glob("visual-*.md")}
        paths.add(browser.parent / "README.md")
        for path in paths:
            text = path.read_text()
            self.assertLessEqual(len(text), 32000, path)
            for ref in re.findall(r"\]\(([^) ]+)\)", text):
                if "://" in ref:
                    continue
                name, _, anchor = ref.partition("#")
                target = (path.parent / name).resolve() if name else path
                self.assertTrue(target.is_relative_to(SKILL) and target.is_file(), (path, ref))
                if target.suffix == ".md":
                    self.assertLessEqual(len(target.read_text()), 32000, target)
                if anchor:
                    titles = re.findall(r"^#+ (.*)$", target.read_text(), re.M)
                    self.assertIn(anchor, [re.sub(r"[^\w -]", "", s.lower()).replace(" ", "-") for s in titles], (path, ref))

    def test_project_grounding_cases(self):
        cases = (Path(__file__).parent / "implementation/eval-cases.md").read_text()
        for phrase in (
            "Wire this page to the real backend route",
            "with project grounding before edits",
            "Change only a local CSS color token",
            "do not scan unrelated repositories or deployment state",
        ):
            self.assertIn(phrase, cases)

    def test_dev_frontend_noop_contract_requires_owner_identity(self) -> None:
        entrypoint = (ROOT / "skills/forgeway/tooling/frontend/implementation/README.md").read_text(encoding="utf-8")
        checklist = (ROOT / "skills/forgeway/tooling/frontend/implementation/references/checklist.md").read_text(encoding="utf-8")
        self.assertIn("No-op or accepted-baseline confirmation", entrypoint)
        self.assertIn("exact owner path and symbol", entrypoint)
        self.assertIn("exact owner path and symbol", checklist)
        no_op_item = re.search(r"^- For a no-op or accepted-baseline confirmation,.*?(?=^- |\Z)", checklist, re.M | re.S)
        self.assertIsNotNone(no_op_item)
        assert no_op_item is not None
        no_op_text = re.sub(r"\s+", " ", no_op_item.group()).lower()
        self.assertRegex(
            no_op_text,
            r"(?:literal|passing check|successful check|check by itself).*?"
            r"(?:does not|cannot|is insufficient|not enough).*?"
            r"(?:source.owner|source ownership|owner evidence)",
        )

    def test_visual_fixture_is_explicitly_synthetic_and_generically_named(self) -> None:
        fixture = ROOT / "skills/forgeway/tooling/frontend/implementation/assets/frontend-visual-evidence.example.json"
        payload = json.loads(fixture.read_text(encoding="utf-8"))
        self.assertEqual("synthetic-visual-evidence-example", payload["task_id"])
        self.assertEqual("Synthetic selected visual reference", payload["selected_source"]["identity"])
        self.assertEqual("synthetic-source-001", payload["selected_source"]["revision"])
        self.assertEqual("synthetic approver", payload["selected_source"]["approval"]["approved_by"])

    def test_visual_fixture_has_no_duplicate_json_keys(self) -> None:
        fixture = ROOT / "skills/forgeway/tooling/frontend/implementation/assets/frontend-visual-evidence.example.json"

        def reject_duplicates(pairs: list[tuple[str, object]]) -> dict[str, object]:
            result: dict[str, object] = {}
            for key, value in pairs:
                if key in result:
                    raise ValueError(f"duplicate JSON key: {key}")
                result[key] = value
            return result

        json.loads(fixture.read_text(encoding="utf-8"), object_pairs_hook=reject_duplicates)
