#!/usr/bin/env python3
"""Static cross-package contract checks for documentation authority ownership."""

from __future__ import annotations

import unittest
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
LIFECYCLE_TERMS = (
    "named owner",
    "producer",
    "non-LLM consumer",
    "semantic version",
    "executable validator",
    "drift policy",
    "retirement rule",
)

LIFECYCLE_GATE_PATTERNS = {
    "skills/forgeway/tooling/frontend/specification/references/documentation-boundaries.md": (
        r"projection is conditional: use it only when (?P<gate>.*?) already exist\.",
    ),
    "skills/forgeway/tooling/frontend/implementation/references/ui-components-and-tokens.md": (
        r"structured projection requires a (?P<gate>.*?)\. Otherwise",
    ),

}


class DocumentationAuthorityContractTests(unittest.TestCase):
    def read(self, relative: str) -> str:
        return (ROOT / relative).read_text(encoding="utf-8")

    def lifecycle_gates(self, relative: str) -> list[str]:
        text = re.sub(r"\s+", " ", self.read(relative))
        gates = []
        for pattern in LIFECYCLE_GATE_PATTERNS[relative]:
            match = re.search(pattern, text)
            self.assertIsNotNone(match, f"missing lifecycle gate in {relative}: {pattern}")
            assert match is not None
            gates.append(match.group("gate"))
        return gates

    def assert_complete_lifecycle(self, gate: str, *, context: str) -> None:
        for term in LIFECYCLE_TERMS:
            with self.subTest(context=context, term=term):
                self.assertIn(term, gate)

    def test_structured_projection_consumers_keep_complete_lifecycle(self) -> None:
        for path in LIFECYCLE_GATE_PATTERNS:
            for index, gate in enumerate(self.lifecycle_gates(path)):
                context = f"{path} gate {index + 1}"
                self.assert_complete_lifecycle(gate, context=context)

    def test_navigation_references_are_distinct_from_copied_authority(self) -> None:
        paths = (
            "tests/frontend/implementation/eval-cases.md",
        )
        for path in paths:
            text = self.read(path)
            with self.subTest(path=path):
                self.assertIn("`navigation-reference`", text)
                self.assertIn("`copied-authority`", text)

    def test_ui_spec_resolves_project_design_root(self) -> None:
        text = self.read("skills/forgeway/tooling/frontend/specification/README.md")
        self.assertIn("<design-root>/DESIGN.md", text)
        self.assertNotIn("repository-root `DESIGN.md`", text)

    def test_ui_candidate_lifecycle_stays_local_and_owner_bounded(self) -> None:
        skill = self.read("skills/forgeway/tooling/frontend/specification/README.md")
        candidate = self.read(
            "skills/forgeway/tooling/frontend/specification/references/candidate-visual-direction.md"
        )
        for required in (
            ".codex/reviews/",
            "candidate UI specification",
            "complete generation prompt",
            "content hashes",
            "`ask-ai`",
            "accepted shared authority unchanged",
            "Not Ready for dev-frontend",
        ):
            with self.subTest(required=required):
                self.assertIn(required, skill + candidate)
        self.assertIn("edit the candidate specification first", candidate)
        self.assertIn("default state", candidate)
        self.assertIn("separate interaction states", candidate)
        self.assertIn("never send from\nthis profile", candidate)

    def test_ui_multi_surface_readiness_uses_existing_checklist(self) -> None:
        # Static consumer/owner alignment, not an Agent readiness evaluation.
        target = "evaluation-rubric.md#end-of-work-readiness-checklist"
        sections = {}
        for name, heading in (
            ("multi-surface.md", "Readiness and Partial Results"),
            ("workflow.md", "Evaluation And Handoff"),
        ):
            text = self.read(f"skills/forgeway/tooling/frontend/specification/references/{name}")
            section = text.split(f"## {heading}\n", 1)[1].split("\n## ", 1)[0]
            sections[name] = re.sub(r"\s+", " ", section)
            self.assertIn(target, re.findall(r"\[[^\]]+\]\(([^)]+)\)", section))
        multi = sections["multi-surface.md"]
        self.assertIn("`Partial` only when it contains both ready and blocked slices", multi)
        self.assertNotIn("when any requested slice is unready or missing required gates", multi)
        self.assertNotIn("mark an incomplete multi-surface result `Partial`", sections["workflow.md"])
        self.assertIn("One incomplete slice does not block unrelated ready slices", multi)
        self.assertIn("`Complete` only when all requested slices are ready", multi)
        self.assertIn("only when that slice passes all gates", multi)
        self.assertIn("Unconfirmed slices remain listed in the shared index with blockers", multi)
        rubric = self.read("skills/forgeway/tooling/frontend/specification/references/evaluation-rubric.md")
        checklist = re.sub(r"\s+", " ", rubric.split("## End-of-Work Readiness Checklist\n", 1)[1])
        self.assertIn("Use `Partial` only when a multi-slice result contains both ready and blocked slices", checklist)
        self.assertIn("If an item fails, stop at that item", checklist)
        self.assertIn("report non-blocking `Not verified` gaps without downgrading the slice", checklist)

    def test_consumers_use_the_same_resolved_design_root(self) -> None:
        paths = (
            "skills/forgeway/tooling/repository/audit/references/specification-authorities.md",
            "skills/forgeway/tooling/repository/audit/references/visual-direction-and-anti-slop.md",
        )
        for path in paths:
            with self.subTest(path=path):
                text = self.read(path)
                self.assertIn("design-root", text)
                self.assertNotIn("repository-root `DESIGN.md`", text)
                self.assertNotIn("root `DESIGN.md`", text)
                self.assertIsNone(
                    re.search(r"\b(?:repository-)?root\s+`DESIGN\.md`", text)
                )

    def test_evals_do_not_restore_git_root_design_authority(self) -> None:
        for owner in ("specification", "implementation"):
            path = f"tests/frontend/{owner}/eval-cases.md"
            text = self.read(path)
            with self.subTest(path=path):
                self.assertNotIn("repository-root `DESIGN.md`", text)
                self.assertNotIn("root `DESIGN.md`", text)

    def test_design_template_has_no_date_like_version_default(self) -> None:
        template = self.read("skills/forgeway/tooling/frontend/specification/assets/DESIGN.md")
        self.assertNotIn("version:", template)

    def test_ui_governance_keeps_page_registry_and_source_authorities_separate(self) -> None:
        ui_evals = self.read("tests/frontend/specification/eval-cases.md")
        self.assertIn("Registry/token lifecycle in their declared owners", ui_evals)

    def test_design_completeness_handoff_is_host_neutral(self) -> None:
        contract = self.read("skills/forgeway/tooling/frontend/specification/references/design-md-contract.md")
        self.assertIn("does not mutate the producer result", contract)
        package_text = "\n".join(
            path.read_text(encoding="utf-8")
            for path in (ROOT / "skills/forgeway/tooling/frontend/specification" / "scripts").rglob("*.py")
            if path.is_file() and path.suffix in {".md", ".py", ".json", ".yaml", ".yml"}
        )
        self.assertNotIn("forge" + "way", package_text.lower())
        for path in (
            "tests/frontend/implementation/eval-cases.md",
        ):
            with self.subTest(path=path):
                consumer = self.read(path)
                self.assertNotIn("ui-spec-design-completeness/1: complete", consumer)
                self.assertNotIn("producer result `complete`", consumer)

    def test_frontend_routes_keep_the_required_context(self) -> None:
        frontend_entry = (ROOT / "skills/forgeway/tooling/frontend/implementation/README.md").read_text()
        for route in ("| Frontend source change |", "| No-op or accepted-baseline confirmation |"):
            with self.subTest(route=route):
                row = next(line for line in frontend_entry.splitlines() if line.startswith(route))
                self.assertIn("checklist.md#required-context", row)
                self.assertEqual("checklist.md#validation" in row, route.startswith("| Frontend"))


if __name__ == "__main__":
    unittest.main()
