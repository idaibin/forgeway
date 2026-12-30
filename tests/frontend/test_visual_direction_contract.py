#!/usr/bin/env python3
"""Focused regressions for shared visual-direction and nested-inset contracts."""

from __future__ import annotations

import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
VISUAL_SOURCE = ROOT / "skills/forgeway/tooling/repository/audit/references" / "visual-direction-and-anti-slop.md"
LAYOUT_SOURCE = ROOT / "skills/forgeway/tooling/repository/audit/references" / "frontend-layout-governance.md"


class VisualDirectionContractTests(unittest.TestCase):
    def test_visual_contract_keeps_contextual_theme_and_color_boundaries(self) -> None:
        text = VISUAL_SOURCE.read_text(encoding="utf-8")
        self.assertIn("one primary accent semantic role", text)
        self.assertIn("semantic success, warning, danger", text)
        self.assertIn("Dark mode is conditional, not mandatory", text)
        self.assertIn("cannot override an accepted source", text)
        self.assertNotIn("8/6/4` as the catalog default", text)

    def test_visual_contract_keeps_owner_and_mode_boundaries(self) -> None:
        text = VISUAL_SOURCE.read_text(encoding="utf-8")
        self.assertIn("**Preserve:**", text)
        self.assertIn("**Overhaul:**", text)
        self.assertIn("deliberate repetition\n   for consistency is valid", text)
        self.assertIn("UI specification records accepted decisions", text)
        self.assertIn("The frontend implementer makes", text)
        self.assertIn("The audit profile reports", text)

    def test_layout_contract_detects_double_inset_by_axis_and_owner(self) -> None:
        text = LAYOUT_SOURCE.read_text(encoding="utf-8")
        self.assertIn("## Nested Inset Contract", text)
        self.assertIn("shell -> content container -> page root", text)
        self.assertIn("Do not stack equal outer and inner padding", text)
        self.assertIn("Record left,\n  top, right, and bottom separately", text)
        self.assertIn("scrollbar must remain flush", text)

    def test_frontend_owners_link_the_shared_contracts(self) -> None:
        for skill in ("specification", "implementation"):
            with self.subTest(skill=skill):
                entrypoint = (ROOT / "skills/forgeway/tooling/frontend" / skill / "README.md").read_text(encoding="utf-8")
                self.assertIn("references/visual-direction-and-anti-slop.md", entrypoint)
    def test_scene_archetypes_are_generic_cues_not_fixed_implementation_contracts(self) -> None:
        archetype_doc = ROOT / "skills/forgeway/tooling/frontend/specification" / "references" / "scene-archetypes.md"
        self.assertTrue(archetype_doc.is_file())
        text = archetype_doc.read_text(encoding="utf-8")
        self.assertIn("## Contents", text)
        self.assertIn("## Use and Ownership", text)
        self.assertIn("## Archetype Cues", text)
        self.assertIn("### Operational dashboard", text)
        self.assertIn("### Bento composition", text)
        self.assertIn("### Tactile or dimensional surface", text)
        self.assertIn("### Mobile native-like surface", text)
        self.assertIn("### Generated social or preview card", text)
        self.assertIn("not a component API, token source", text)
        self.assertIn("Do not define props, slots, utility classes", text)
        self.assertNotIn("1200 x 630", text)
        self.assertNotIn("44pt", text)


if __name__ == "__main__":
    unittest.main()
