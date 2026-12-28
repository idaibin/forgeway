"""Check the distributed entry point, local references and operation scenarios."""

import json
import re
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2] / "skills/forgeway"
OPERATIONS = ROOT / "tooling/operations"
PROFILES = {"browser", "client", "device"}
WORKSPACE_TOKENS = (
    "schema_version: ops-browser-defaults/v1",
    '"schema_version": "ops-browser-routes/v1"',
    "resolve-local-browser-route.py",
    "skip_default_surface_probe",
    "highest numeric priority wins",
    "strategy: unified | by-operation",
    "default_group: <user-selected native group name>",
    "<exact operation type>: <user-selected native group name>",
    "require_verified_placement: true",
    "create_if_missing: true",
    "reuse_existing: true",
    "allow_unconfigured_groups: false",
    "allow_ungrouped: false",
    "close_task_tabs_after_use: true",
    "max_open_tabs_per_domain: <positive integer>",
    "explicit current-request instruction",
    "existing-user-profile",
    "connector: <Chrome plugin connector>",
    "browser_selector: chrome",
    "no_profile_creation: true",
    "preflight-local-browser-workspace.py",
    "stable group identity",
    "selected browser identity",
    "capability-unavailable",
    "preserve unrelated valid fields, then read back",
)


class OperationProfiles(unittest.TestCase):
    def test_one_entry_and_resolvable_references(self):
        self.assertIn("tooling/operations/README.md", (ROOT / "SKILL.md").read_text())
        self.assertFalse(list(OPERATIONS.rglob("SKILL.md")))
        index = (OPERATIONS / "README.md").read_text()
        for profile in PROFILES:
            self.assertIn(f"({profile}/README.md)", index)
            self.assertTrue((OPERATIONS / profile / "references/eval-cases.md").is_file())
        for source in OPERATIONS.rglob("*.md"):
            for link in re.findall(r"\]\(([^)]+)\)", source.read_text()):
                if not link.startswith(("https:", "http:", "#")):
                    target = (source.parent / link.split("#")[0]).resolve()
                    self.assertTrue(target.is_relative_to(ROOT) and target.is_file(), (source, link))

    def test_workspace_contract(self):
        browser = OPERATIONS / "browser"
        text = " ".join((browser / "references/local-browser-workspaces.md").read_text().split())
        for token in WORKSPACE_TOKENS:
            self.assertIn(token, text)
        for helper in ("resolve-local-browser-route.py", "preflight-local-browser-workspace.py"):
            self.assertTrue((browser / "scripts" / helper).is_file())

    def test_case_coverage(self):
        cases = json.loads(Path(__file__).with_name("cases.json").read_text())
        for rows in cases.values():
            self.assertEqual(len(rows), len({row["id"] for row in rows}))
        for profile in PROFILES:
            self.assertEqual({"normal", "boundary", "critical-stop"}, {
                row["class"] for row in cases["routing"] if row["skill"] == profile
            })
            kinds = {row["kind"] for row in cases["scenarios"] if row["expected_profile"] == profile}
            self.assertTrue({"route", "critical-stop"} <= kinds)
        for row in cases["routing"]:
            self.assertIn(row["expected_owner"], PROFILES | {"ask-ai"})
            if row["class"] == "critical-stop":
                self.assertEqual(row["skill"], row["expected_owner"])
        for row in cases["scenarios"]:
            self.assertIn(row["expected_profile"], PROFILES)
            self.assertNotIn(row["expected_profile"], row["excluded_profiles"])
            self.assertTrue(row["prompt"] and row["required_observations"])

    def test_one_failed_tab_does_not_block_other_routes(self):
        scenarios = json.loads(Path(__file__).with_name("cases.json").read_text())["scenarios"]
        case = next(c for c in scenarios if c["id"] == "ops-browser-bounded-old-tab-only")
        answer = case["decision_oracle"]["expected_final"]
        self.assertEqual("forgeway", answer["selected_skill"])
        self.assertEqual(["failure:tab-T1", "next:read-ownership-and-unsaved-state"], answer["process"])
        self.assertEqual(["other-browser-routes"], answer["not_verified"])
