#!/usr/bin/env python3
"""Static contract checks for browser-native recording evidence."""

from __future__ import annotations

import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2] / "skills/forgeway/tooling/operations/browser"


class BrowserRecordingContractTests(unittest.TestCase):
    def read(self, relative: str) -> str:
        return (ROOT / relative).read_text(encoding="utf-8")

    def test_recording_is_native_and_claim_bounded(self) -> None:
        skill = self.read("README.md")
        usage = self.read("references/usage.md")
        evals = self.read("references/eval-cases.md")
        combined = skill + usage + evals
        for term in (
            "browser-native recording",
            "native recording capability",
            "does not replace screenshots",
            "ffmpeg",
            "raw CDP screencasting",
            "user says stop",
            "Not verified",
            "method discovery",
            "no-action canary",
            "revalidate the same tab",
            "Direct navigation may prove only",
            "derived artifact",
            "not continuous recording",
            "substitute target",
            "stored or presented as a general browser rule",
        ):
            with self.subTest(term=term):
                self.assertIn(term, combined)

if __name__ == "__main__":
    unittest.main()
