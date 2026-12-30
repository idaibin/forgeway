#!/usr/bin/env python3
"""Offline regressions for browser attachment and stable-response evidence."""

from __future__ import annotations

import re
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2] / "skills/forgeway/tooling/operations/browser"


class BrowserOperationStabilityContractTests(unittest.TestCase):
    def read(self, relative: str) -> str:
        return (ROOT / relative).read_text(encoding="utf-8")

    def normalized(self, relative: str) -> str:
        return re.sub(r"\s+", " ", self.read(relative))

    def test_browser_protocol_keeps_the_rules(self) -> None:
        canonical = self.normalized("references/browser-operation-protocol.md")
        for token in (
            "before file selection",
            "no file was selected or uploaded",
            "same reverified browser/session, tab, target, and composer",
            "finite observation window and sampling cadence",
            "including one at the end of the window",
            "immediate consecutive snapshots do not qualify",
            "same sanitized content hash",
            "lingering control remains a separate `Not verified` terminal-UI gap",
            "Capture the accepted response once and stop",
            "fixed package, invocation, events, response-partial, and response-final paths",
            "atomic_write: verified",
            "completion-not-verified",
        ):
            with self.subTest(token=token):
                self.assertIn(token, canonical)

    def test_owner_evals_cover_both_confirmed_gaps(self) -> None:
        ops_eval = self.read("references/eval-cases.md")
        self.assertIn("Attachment phase evidence", ops_eval)
        self.assertIn("Stable response with lingering control", ops_eval)


if __name__ == "__main__":
    unittest.main()
