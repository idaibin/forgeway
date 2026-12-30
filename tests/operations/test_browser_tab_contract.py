#!/usr/bin/env python3
"""Static contract checks for identity-safe browser tab reuse and cleanup."""

from __future__ import annotations

import re
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2] / "skills/forgeway/tooling/operations/browser"
LEDGER_FIELDS = (
    "task key",
    "browser surface/session identity",
    "tab identity",
    "target fingerprint",
    "ownership evidence",
    "purpose",
    "lifecycle state",
    "cleanup disposition",
    "retention authority",
)


class BrowserTabContractTests(unittest.TestCase):
    def read(self, relative: str) -> str:
        return (ROOT / relative).read_text(encoding="utf-8")

    def normalized(self, relative: str) -> str:
        return re.sub(r"\s+", " ", self.read(relative))

    def tab_ledger_fields(self) -> str:
        text = self.normalized("references/tab-lifecycle.md")
        match = re.search(
            r"task-local tab ledger .*? records (?P<fields>.*?)\. Record creation intent",
            text,
        )
        self.assertIsNotNone(match, "missing task-local tab ledger field block")
        assert match is not None
        return match.group("fields")

    def test_tab_selection_is_identity_first(self) -> None:
        for path in (
            "references/tab-lifecycle.md",
            "references/usage.md",
        ):
            text = self.read(path)
            with self.subTest(path=path):
                self.assertIn("verified account/session", text)
                self.assertIn("URL matching never crosses an identity boundary", text)
                self.assertNotIn("Match an exact URL first", text)
                self.assertNotIn("search by exact URL first", text)

    def test_tab_ledger_supports_safe_reconciliation(self) -> None:
        fields = self.tab_ledger_fields()
        for field in LEDGER_FIELDS:
            with self.subTest(field=field):
                self.assertIn(field, fields)

    def test_reconciliation_revalidates_identity_and_fingerprint(self) -> None:
        text = self.normalized("references/tab-lifecycle.md")
        match = re.search(
            r"Reconcile the task-local tab ledger before finishing\.(?P<reconcile>.*?)"
            r"Never close a pre-existing user tab",
            text,
        )
        self.assertIsNotNone(match, "missing tab reconciliation block")
        assert match is not None
        reconcile = match.group("reconcile")
        for term in (
            "revalidated browser surface/session",
            "tab identity",
            "target fingerprint",
            "ownership `Not verified`",
            "identity-matched task-created",
            "user explicitly requested it",
        ):
            with self.subTest(term=term):
                self.assertIn(term, reconcile)

    def test_retention_requires_explicit_request(self) -> None:
        lifecycle = self.read("references/tab-lifecycle.md")
        usage = self.read("references/usage.md")
        self.assertIn("only when the user explicitly", lifecycle)
        self.assertIn("unless the user explicitly requested a delivery tab", usage)

    def test_behavior_evals_cover_identity_and_lifecycle(self) -> None:
        text = self.read("references/eval-cases.md")
        self.assertIn("Same URL, different identities", text)
        self.assertIn("Task-tab lifecycle", text)

    def test_executable_single_tab_action_requires_bound_owner(self) -> None:
        protocol = self.read("references/browser-operation-protocol.md")
        for term in (
            "tab_owner:",
            "owner_id:",
            "browser_id:",
            "session_id:",
            "tab_id:",
            "target_fingerprint:",
            "exclusive:",
            "readback_verified:",
            "one owner to one tab",
        ):
            with self.subTest(term=term):
                self.assertIn(term, protocol)


if __name__ == "__main__":
    unittest.main()
