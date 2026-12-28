#!/usr/bin/env python3
"""Regressions for the frontend visual evidence protocol and fixture."""

from __future__ import annotations

import copy
import base64
import hashlib
import importlib.util
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "skills/forgeway/tooling/operations/browser/scripts/validate-frontend-visual-evidence.py"
SPEC = importlib.util.spec_from_file_location("validate_frontend_visual_evidence", SCRIPT)
assert SPEC and SPEC.loader
VALIDATOR = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(VALIDATOR)

SCHEMA_PATH = ROOT / "skills/forgeway/tooling/operations/browser/assets/frontend-visual-evidence.schema.json"
FIXTURE_PATH = (
    ROOT / "skills/forgeway/tooling/frontend/implementation" / "assets" / "frontend-visual-evidence.example.json"
)

def scalar_strings(value: object) -> list[str]:
    if isinstance(value, str):
        return [value]
    if isinstance(value, list):
        return [item for entry in value for item in scalar_strings(entry)]
    if isinstance(value, dict):
        return [item for entry in value.values() for item in scalar_strings(entry)]
    return []


def portable_fixture_errors(payload: dict[str, object]) -> list[str]:
    errors: list[str] = []
    if payload.get("task_id") != "synthetic-visual-evidence-example":
        errors.append("task ID must use the fixed synthetic identity")
    selected_source = payload["selected_source"]
    if selected_source.get("identity") != "Synthetic selected visual reference":
        errors.append("selected source must use the fixed synthetic identity")
    if selected_source.get("revision") != "synthetic-source-001":
        errors.append("selected source must use the fixed synthetic revision")
    acceptance_ids = [item.get("acceptance_id") for item in payload["delta_table"]]
    if any(not isinstance(item, str) or not re.fullmatch(r"ACCEPTANCE-\d{3}", item) for item in acceptance_ids):
        errors.append("acceptance IDs must use the synthetic ACCEPTANCE-### form")
    for mapping in payload["implementation_mapping"]:
        owner_file = mapping.get("owner_file")
        if not isinstance(owner_file, str) or not re.fullmatch(
            r"components/neutral-[a-z0-9-]+\.component", owner_file
        ):
            errors.append("implementation mappings must use a neutral component namespace")
    artifact_locators = [
        review[capture]["artifact"]
        for review in payload["visual_reviews"]
        for capture in ("design_capture", "runtime_capture")
    ] + [review["comparison"]["artifact"] for review in payload["visual_reviews"]]
    if any(
        not isinstance(locator, str) or not locator.startswith("artifact://synthetic/")
        for locator in artifact_locators
    ):
        errors.append("artifacts must use the synthetic artifact locator namespace")
    for value in scalar_strings(payload):
        if value.startswith("/") or ".." in value.split("/"):
            errors.append(f"committed fixture contains a non-portable path: {value}")
        if "://" in value and not value.startswith("artifact://synthetic/"):
            errors.append(f"committed fixture contains a non-synthetic locator: {value}")
    return errors


class FrontendVisualEvidenceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
        cls.fixture = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
        cls.protocol = "\n".join((ROOT / "skills/forgeway/tooling/operations/browser/references" / f"{name}.md").read_text(encoding="utf-8")
                                 for name in ("frontend-visual-evidence", "visual-runtime", "visual-handoff", "visual-capture"))

    def errors(self, payload: dict[str, object]) -> list[str]:
        return VALIDATOR.schema_errors(payload, self.schema)

    def stage_payload(self, stage: str) -> dict[str, object]:
        payload = copy.deepcopy(self.fixture)
        payload["stage"] = stage
        if stage == "spec-ready":
            for key in (
                "implementation_mapping",
                "visual_reviews",
                "runtime_coverage",
                "final_verdict",
            ):
                payload.pop(key)
        elif stage == "mapped":
            for key in ("visual_reviews", "runtime_coverage", "final_verdict"):
                payload.pop(key)
        elif stage == "pass-1":
            payload["visual_reviews"] = payload["visual_reviews"][:1]
            for key in ("runtime_coverage", "final_verdict"):
                payload.pop(key)
        return payload

    def complete_payload(self, *, single_pass: bool = False, third_pass: bool = False) -> dict[str, object]:
        payload = copy.deepcopy(self.fixture)
        payload["final_verdict"]["status"] = "Complete"
        payload["final_verdict"]["remaining_gaps"] = []
        payload["final_verdict"]["not_verified"] = []
        evidence_by_category = {
            "card_dimensions": "RUNTIME-PASS-2-GEOMETRY",
        }
        template = next(
            item
            for item in payload["evidence"]
            if item["id"] == "RUNTIME-PASS-2-GEOMETRY"
        )
        for category in payload["runtime_coverage"]:
            if category not in evidence_by_category:
                evidence_id = f"FIXTURE-PASS-2-{category.upper()}"
                item = copy.deepcopy(template)
                item["id"] = evidence_id
                item["claim"] = f"Synthetic complete-case evidence for {category}"
                item["categories"] = [category]
                payload["evidence"].append(item)
                payload["visual_reviews"][-1]["computed_checks"].append(
                    {"category": category, "evidence_ids": [evidence_id]}
                )
                evidence_by_category[category] = evidence_id
        for category, record in payload["runtime_coverage"].items():
            record["status"] = "verified"
            record["evidence_ids"] = [evidence_by_category[category]]
        if single_pass:
            payload["visual_reviews"] = [payload["visual_reviews"][-1]]
            payload["visual_reviews"][0]["pass"] = 1
            payload["visual_reviews"][0]["findings"] = []
            for item in payload["evidence"]:
                if item["level"] == "browser-computed":
                    item["review_pass"] = 1
        if third_pass:
            review = copy.deepcopy(payload["visual_reviews"][-1])
            review["pass"] = 3
            replacements = {}
            for item in list(payload["evidence"]):
                if item.get("review_pass") == 2:
                    replacement = copy.deepcopy(item)
                    replacement["id"] = item["id"] + "-THIRD"
                    replacement["review_pass"] = 3
                    replacements[item["id"]] = replacement["id"]
                    payload["evidence"].append(replacement)
            for record in review["computed_checks"] + review["findings"]:
                record["evidence_ids"] = [replacements.get(item, item) for item in record["evidence_ids"]]
            for record in payload["runtime_coverage"].values():
                record["evidence_ids"] = [replacements.get(item, item) for item in record["evidence_ids"]]
            payload["visual_reviews"].append(review)
        target_viewport = payload["visual_reviews"][-1]["runtime_capture"]["viewport"]
        target_state = payload["visual_reviews"][-1]["runtime_capture"]["state"]
        target_fingerprint = VALIDATOR._canonical_sha256({"viewport": target_viewport, "state": target_state})
        captures = []
        artifact_contents = []
        runtime_by_pass = {}
        for review in payload["visual_reviews"]:
            for role, capture_name in (("design", "design_capture"), ("runtime", "runtime_capture")):
                capture = review[capture_name]
                capture_id = f"synthetic-pass-{review['pass']}-{role}"
                capture["artifact"] = f"artifact://task/{payload['task_id']}/pass-{review['pass']}-{role}"
                artifact_bytes = f"synthetic {capture_id} bytes".encode("utf-8")
                artifact_sha256 = VALIDATOR._bytes_sha256(artifact_bytes)
                manifest = {
                    "capture_id": capture_id,
                    "pass": review["pass"],
                    "role": role,
                    "artifact": capture["artifact"],
                    "artifact_sha256": artifact_sha256,
                    "artifact_bytes": len(artifact_bytes),
                    "viewport": capture["viewport"],
                    "state": capture["state"],
                    "target_fingerprint": target_fingerprint,
                }
                summary = {"capture_id": capture_id, "artifact": capture["artifact"], "artifact_sha256": artifact_sha256, "artifact_bytes": len(artifact_bytes), "summary": f"Synthetic {role} capture summary"}
                capture.update({
                    "capture_id": capture_id,
                    "artifact_sha256": artifact_sha256,
                    "artifact_bytes": len(artifact_bytes),
                    "capture_manifest_sha256": VALIDATOR._canonical_sha256(manifest),
                    "content_summary_sha256": VALIDATOR._canonical_sha256(summary),
                    "target_fingerprint": target_fingerprint,
                })
                record = {"capture_id": capture_id, "pass": review["pass"], "role": role, "artifact": capture["artifact"], "artifact_sha256": artifact_sha256, "artifact_bytes": len(artifact_bytes), "capture_manifest": manifest, "capture_manifest_sha256": VALIDATOR._canonical_sha256(manifest), "content_summary": summary, "content_summary_sha256": VALIDATOR._canonical_sha256(summary), "viewport": capture["viewport"], "state": capture["state"], "target_fingerprint": target_fingerprint}
                captures.append(record)
                artifact_contents.append({"artifact": capture["artifact"], "bytes_base64": base64.b64encode(artifact_bytes).decode("ascii")})
                if role == "runtime":
                    runtime_by_pass[review["pass"]] = record
        for item in payload["evidence"]:
            if item["level"] == "browser-computed":
                runtime = runtime_by_pass[item["review_pass"]]
                item.update({key: runtime[key] for key in ("capture_id", "artifact_sha256", "artifact_bytes", "capture_manifest_sha256", "content_summary_sha256", "target_fingerprint")})
                if ("responsive_breakpoints" in item.get("categories", [])
                        and item["review_pass"] == payload["visual_reviews"][-1]["pass"]):
                    item["matrix_target_id"] = payload["required_runtime_matrix"][0]["id"]
                    item["source"] = runtime["artifact"]
        final_runtime = runtime_by_pass[payload["visual_reviews"][-1]["pass"]]
        before_browser_state = {"tab_id": "synthetic-user-tab", "url": "https://synthetic.invalid/original", "viewport": {"width": 1280, "height": 720, "zoom": 1}, "scroll": {"x": 0, "y": 96}}
        final_receipt = {"receipt_id": "synthetic-final-restoration", "status": "final", "operation_id": "synthetic-restoration-operation", "before_state": before_browser_state, "authorized_restoration_actions": [{"action_id": "synthetic-restoration-action", "action": "restore synthetic target", "authorized": True}], "post_readback": {"operation_id": "synthetic-restoration-operation", "browser_state": copy.deepcopy(before_browser_state)}, "final_pass": payload["visual_reviews"][-1]["pass"], "target_fingerprint": target_fingerprint, "artifact_sha256": final_runtime["artifact_sha256"], "artifact_bytes": final_runtime["artifact_bytes"], "capture_manifest_sha256": final_runtime["capture_manifest_sha256"], "content_summary_sha256": final_runtime["content_summary_sha256"]}
        final_receipt["receipt_canonical_sha256"] = VALIDATOR._canonical_sha256(final_receipt)
        payload["capture_closure"] = {
            "target": {"viewport": final_runtime["viewport"], "state": final_runtime["state"], "target_fingerprint": target_fingerprint},
            "artifact_contents": artifact_contents,
            "captures": captures,
            "restoration_receipts": [final_receipt],
            "canonical_final_receipt_id": "synthetic-final-restoration",
        }
        return payload

    def reuse_payload(self, *, matrix: bool = False, third_pass: bool = False) -> dict[str, object]:
        payload = self.complete_payload(third_pass=third_pass)
        if matrix:
            self.add_mobile_runtime_target(payload)
            evidence_id = "FIXTURE-MOBILE-RESPONSIVE"
            item = next(item for item in payload["evidence"] if item["id"] == evidence_id)
            record = next(record for record in payload["capture_closure"]["captures"]
                          if record["capture_id"] == item["capture_id"])
            record["pass"] = 1
            self.refresh_capture_record(record)
        else:
            evidence_id = payload["runtime_coverage"]["font_fallback"]["evidence_ids"][0]
            item = next(item for item in payload["evidence"] if item["id"] == evidence_id)
            record = next(record for record in payload["capture_closure"]["captures"]
                          if record["pass"] == 1 and record["role"] == "runtime")
            checks = payload["visual_reviews"][-1]["computed_checks"]
            check = next(check for check in checks if evidence_id in check["evidence_ids"])
            checks.remove(check)
            payload["visual_reviews"][0]["computed_checks"].append(check)
        item["review_pass"] = 1
        item["source"] = record["artifact"]
        item.update({field: record[field] for field in (
            "capture_id", "artifact_sha256", "artifact_bytes", "capture_manifest_sha256",
            "content_summary_sha256", "target_fingerprint"
        )})
        contract = VALIDATOR._canonical_sha256({key: payload[key] for key in (
            "selected_source", "delta_table", "implementation_mapping", "required_runtime_matrix"
        )})
        for review in payload["visual_reviews"]:
            review["reviewed_basis"] = {
                "implementation_sha256": VALIDATOR._bytes_sha256(f"synthetic source pass {review['pass']}".encode()),
                "contract_sha256": contract,
                "environment_sha256": VALIDATOR._bytes_sha256(b"synthetic unchanged runtime inputs"),
            }
        for previous, review in zip(payload["visual_reviews"], payload["visual_reviews"][1:]):
            diff = f"synthetic desktop card geometry correction {previous['pass']} to {review['pass']}".encode()
            locator = f"artifact://task/{payload['task_id']}/source-diff-{review['pass']}"
            payload["capture_closure"]["artifact_contents"].append({
                "artifact": locator, "bytes_base64": base64.b64encode(diff).decode(),
            })
            review["change_impact"] = {
                "from_pass": previous["pass"],
                "before_basis_sha256": VALIDATOR._canonical_sha256(previous["reviewed_basis"]),
                "after_basis_sha256": VALIDATOR._canonical_sha256(review["reviewed_basis"]),
                "diff_artifact": locator, "diff_sha256": VALIDATOR._bytes_sha256(diff),
                "scope_complete": True, "affected_categories": ["card_dimensions"],
                "affected_matrix_target_ids": [payload["required_runtime_matrix"][0]["id"]],
                "reason": "Synthetic reviewed local desktop geometry change; fonts and mobile branch unchanged.",
            }
        payload["evidence_reuse"] = [{
            "evidence_id": evidence_id, "evidence_sha256": VALIDATOR._canonical_sha256(item),
            "through_pass": payload["visual_reviews"][-1]["pass"],
            "reason": "Retain the original unaffected observation with its original capture.",
        }]
        return payload

    def test_focused_correction_reuses_unaffected_font_without_relabeling(self) -> None:
        payload = self.reuse_payload()
        original = copy.deepcopy(next(item for item in payload["evidence"]
                                      if item["id"] == payload["evidence_reuse"][0]["evidence_id"]))
        self.assertEqual([], self.errors(payload))
        self.assertEqual([], VALIDATOR.semantic_errors(payload))
        self.assertEqual(1, original["review_pass"])
        self.assertEqual(original, next(item for item in payload["evidence"] if item["id"] == original["id"]))
        del payload["evidence_reuse"]
        self.assertIn("font_fallback lacks matching final-pass", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_focused_correction_reuses_unaffected_independent_matrix_target(self) -> None:
        payload = self.reuse_payload(matrix=True)
        self.assertEqual([], self.errors(payload))
        self.assertEqual([], VALIDATOR.semantic_errors(payload))
        payload["visual_reviews"][-1]["change_impact"]["affected_matrix_target_ids"].append("synthetic-mobile-populated")
        self.assertIn("was affected and requires fresh evidence", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_reuse_rejects_affected_categories_without_recheck(self) -> None:
        payload = self.reuse_payload()
        payload["visual_reviews"][-1]["change_impact"]["affected_categories"].append("font_fallback")
        self.assertIn("was affected and requires fresh evidence", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_reuse_checks_every_intervening_change_not_only_last(self) -> None:
        payload = self.reuse_payload(third_pass=True)
        self.assertEqual([], self.errors(payload))
        self.assertEqual([], VALIDATOR.semantic_errors(payload))
        payload["visual_reviews"][1]["change_impact"]["affected_categories"].append("font_fallback")
        self.assertIn("across pass 1->2 was affected", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_reuse_rejects_missing_or_nonadjacent_impact_review(self) -> None:
        for mutation in ("missing", "wrong-pass", "scope-incomplete", "wrong-before", "wrong-after"):
            with self.subTest(mutation=mutation):
                payload = self.reuse_payload(third_pass=True)
                review = payload["visual_reviews"][1]
                if mutation == "missing":
                    del review["change_impact"]
                elif mutation == "wrong-pass":
                    review["change_impact"]["from_pass"] = 2
                elif mutation == "scope-incomplete":
                    review["change_impact"]["scope_complete"] = False
                else:
                    review["change_impact"][mutation.removeprefix("wrong-") + "_basis_sha256"] = "sha256:" + "f" * 64
                self.assertIn("complete adjacent change-impact", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_reuse_rejects_unbound_or_changed_contract_environment_basis(self) -> None:
        for field in ("implementation_sha256", "contract_sha256", "environment_sha256"):
            payload = self.reuse_payload()
            payload["visual_reviews"][-1]["reviewed_basis"][field] = "sha256:" + "f" * 64
            self.assertTrue(VALIDATOR.semantic_errors(payload))
        payload = self.reuse_payload()
        payload["selected_source"]["revision"] = "changed-source"
        self.assertIn("unchanged bound contract", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_reuse_rejects_unresolved_tampered_or_empty_diff_bytes(self) -> None:
        for mutation in ("missing", "tampered", "empty", "external"):
            with self.subTest(mutation=mutation):
                payload = self.reuse_payload()
                impact = payload["visual_reviews"][-1]["change_impact"]
                artifact = payload["capture_closure"]["artifact_contents"][-1]
                if mutation == "missing":
                    payload["capture_closure"]["artifact_contents"].pop()
                elif mutation == "external":
                    impact["diff_artifact"] = "https://synthetic.invalid/diff"
                else:
                    value = b"" if mutation == "empty" else b"tampered source diff"
                    artifact["bytes_base64"] = base64.b64encode(value).decode()
                    if mutation == "empty":
                        impact["diff_sha256"] = VALIDATOR._bytes_sha256(value)
                self.assertIn("hash-bound source-diff bytes", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_reuse_rejects_original_evidence_relabeling_or_binding_drift(self) -> None:
        for field, value in (("review_pass", 2), ("artifact_bytes", 5),
                             ("capture_id", "other"), ("target_fingerprint", "sha256:" + "f" * 64)):
            with self.subTest(field=field):
                payload = self.reuse_payload()
                item = next(item for item in payload["evidence"] if item["id"] == payload["evidence_reuse"][0]["evidence_id"])
                item[field] = value
                self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_reuse_requires_original_computed_check_and_passing_observation(self) -> None:
        for mutation in ("check", "finding"):
            payload = self.reuse_payload()
            evidence_id = payload["evidence_reuse"][0]["evidence_id"]
            source = payload["visual_reviews"][0]
            if mutation == "check":
                source["computed_checks"] = [check for check in source["computed_checks"] if evidence_id not in check["evidence_ids"]]
            else:
                source["findings"][0]["evidence_ids"].append(evidence_id)
            self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_reuse_does_not_replace_final_capture_or_restoration_receipt(self) -> None:
        payload = self.reuse_payload()
        payload["capture_closure"]["restoration_receipts"][0]["final_pass"] = 1
        self.assertIn("bind the final runtime capture", " ".join(VALIDATOR.semantic_errors(payload)))
        payload = self.reuse_payload()
        payload.pop("capture_closure")
        self.assertIn("requires capture_closure", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_reuse_rejects_unknown_duplicate_or_unused_evidence_and_target(self) -> None:
        for mutation in ("unknown", "duplicate", "unused", "target"):
            payload = self.reuse_payload()
            if mutation == "unknown":
                payload["evidence_reuse"][0]["evidence_id"] = "missing-evidence"
            elif mutation == "duplicate":
                payload["evidence_reuse"].append(copy.deepcopy(payload["evidence_reuse"][0]))
            elif mutation == "target":
                payload["visual_reviews"][-1]["change_impact"]["affected_matrix_target_ids"] = ["missing-target"]
            else:
                payload["runtime_coverage"]["font_fallback"]["evidence_ids"] = []
            self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_reuse_rejects_sparse_huge_pass_labels_with_bounded_work(self) -> None:
        # A subprocess deadline makes a regression fail without hanging this suite
        # or accumulating millions of errors in the test process. Startup is not
        # used as a performance score; the assertion is bounded rejection.
        for labels in ((1, 2, 10**9), (1, 10**9, 3), (1, 2, 10**30), (1, 2, 2)):
            with self.subTest(labels=labels):
                payload = self.reuse_payload(third_pass=True)
                for review, label in zip(payload["visual_reviews"], labels):
                    review["pass"] = label
                payload["evidence_reuse"][0]["through_pass"] = labels[-1]
                if labels[1] == 2:
                    self.assertEqual([], self.errors(payload))
                result = subprocess.run(
                    [sys.executable, "-B", "-c", (
                        "import importlib.util,json,sys; "
                        "s=importlib.util.spec_from_file_location('validator',sys.argv[1]); "
                        "m=importlib.util.module_from_spec(s); s.loader.exec_module(m); "
                        "print(json.dumps(m.semantic_errors(json.load(sys.stdin))))"
                    ), str(SCRIPT)],
                    input=json.dumps(payload), text=True, capture_output=True,
                    timeout=5, check=True,
                )
                errors = json.loads(result.stdout)
                self.assertIn("evidence reuse requires contiguous review passes starting at 1", errors)
                self.assertLess(len(errors), 100)

    def test_reuse_fields_fail_schema_when_proof_is_incomplete(self) -> None:
        for owner, field in (("reuse", "evidence_sha256"), ("impact", "affected_categories"),
                             ("impact", "affected_matrix_target_ids"), ("basis", "implementation_sha256")):
            payload = self.reuse_payload()
            record = {"reuse": payload["evidence_reuse"][0], "impact": payload["visual_reviews"][-1]["change_impact"],
                      "basis": payload["visual_reviews"][-1]["reviewed_basis"]}[owner]
            del record[field]
            self.assertTrue(self.errors(payload))

    def test_example_fixture_is_valid(self) -> None:
        self.assertEqual([], self.errors(self.fixture))
        self.assertEqual([], VALIDATOR.semantic_errors(self.fixture))
        VALIDATOR.validate_artifact(FIXTURE_PATH, SCHEMA_PATH)

    def test_const_uses_json_instance_equality(self) -> None:
        # JSON numbers compare by value, but booleans are a separate type,
        # including inside arrays and objects (JSON Schema Core 4.2.2).
        cases = (
            (True, True, True), (False, False, True),
            (True, 1, False), (1, True, False),
            (False, 0, False), (0, False, False),
            (True, 1.0, False), (0.0, False, False),
            (1, 1.0, True), (1.0, 1, True), (0, -0.0, True),
            (1, 2, False), (True, False, False),
            (None, None, True), (None, False, False),
            ("true", True, False), ("1", 1, False),
            ("same", "same", True), ("same", "different", False),
            ([1, {"flag": True}], [1.0, {"flag": True}], True),
            ([1, {"flag": True}], [1, {"flag": 1}], False),
            ({"items": [False]}, {"items": [0]}, False),
            ({"a": 1, "b": [True]}, {"b": [True], "a": 1.0}, True),
            ({"a": 1}, {"a": 1, "b": 2}, False),
            ({"a": 1}, {"b": 1}, False),
            ([1], [1, 2], False), ([1, 2], [2, 1], False),
            ([], {}, False), ({}, [], False),
        )
        for value, expected, equal in cases:
            with self.subTest(value=value, expected=expected, equal=equal):
                errors = VALIDATOR.schema_errors(value, {"const": expected})
                self.assertEqual(not equal, bool(errors), errors)

    def test_visual_review_true_constants_reject_non_booleans(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            artifact = Path(directory) / "visual-evidence.json"
            for field in ("same_state", "same_viewport"):
                for value in (True, 1, 1.0, False, 0, 0.0, "true", None):
                    with self.subTest(field=field, value=value):
                        payload = self.complete_payload(single_pass=True)
                        payload["visual_reviews"][0][field] = value
                        artifact.write_text(json.dumps(payload), encoding="utf-8")
                        if value is True:
                            VALIDATOR.validate_artifact(artifact, SCHEMA_PATH)
                        else:
                            with self.assertRaisesRegex(ValueError, field + ": must equal True"):
                                VALIDATOR.validate_artifact(artifact, SCHEMA_PATH)

    def test_restoration_authorized_const_rejects_non_booleans(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            artifact = Path(directory) / "visual-evidence.json"
            for value in (True, 1, 1.0, False, 0, 0.0, "true", None):
                with self.subTest(value=value):
                    payload = self.complete_payload(single_pass=True)
                    receipt = payload["capture_closure"]["restoration_receipts"][0]
                    receipt["authorized_restoration_actions"][0]["authorized"] = value
                    # Keep the receipt internally consistent so hash rejection
                    # cannot mask a broken const check. This is not host authority.
                    receipt.pop("receipt_canonical_sha256")
                    canonical = json.dumps(receipt, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
                    receipt["receipt_canonical_sha256"] = "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()
                    artifact.write_text(json.dumps(payload), encoding="utf-8")
                    if value is True:
                        VALIDATOR.validate_artifact(artifact, SCHEMA_PATH)
                    else:
                        with self.assertRaisesRegex(ValueError, "authorized: must equal True"):
                            VALIDATOR.validate_artifact(artifact, SCHEMA_PATH)

    def test_aggregate_image_metrics_are_diagnostic_only(self) -> None:
        self.assertIn("Whole-image RMSE", self.protocol)
        self.assertIn("diagnostic only", self.protocol)
        self.assertIn("never inferred as a universal pixel rule", self.protocol)

    def test_committed_fixture_is_portable(self) -> None:
        self.assertEqual([], portable_fixture_errors(self.fixture))

    def test_portability_hygiene_rejects_nonportable_structure(self) -> None:
        payload = copy.deepcopy(self.fixture)
        payload["delta_table"][0]["acceptance_id"] = "ACCEPTANCE-ONE"
        payload["implementation_mapping"][0]["owner_file"] = "../neutral.component"
        payload["evidence"][0]["source"] = "https://example.invalid/synthetic"
        payload["visual_reviews"][0]["design_capture"]["artifact"] = "artifact://other/source"
        errors = portable_fixture_errors(payload)
        self.assertGreaterEqual(len(errors), 4)

    def test_all_four_stages_are_valid_without_future_fields(self) -> None:
        for stage in ("spec-ready", "mapped", "pass-1", "final"):
            with self.subTest(stage=stage):
                payload = self.stage_payload(stage)
                self.assertEqual([], self.errors(payload))
                self.assertEqual([], VALIDATOR.semantic_errors(payload))

    def test_user_design_checklist_applies_before_implementation(self) -> None:
        payload = self.stage_payload("spec-ready")
        payload["selected_source"]["origin"] = "user-provided-design"
        self.assertIn("requires a design_fidelity checklist", " ".join(VALIDATOR.semantic_errors(payload)))
        payload["design_fidelity"] = {"targets": [{
            "target_id": payload["required_runtime_matrix"][0]["id"],
            "rows": [{"id": "title", "criterion": "Title order", "critical": True}],
        }]}
        self.assertEqual([], VALIDATOR.semantic_errors(payload))

    def test_complete_design_fidelity_scores_and_checks_critical_rows(self) -> None:
        payload = self.complete_payload()
        payload["selected_source"]["origin"] = "user-provided-design"
        rows = [
            {"id": "title", "criterion": "Title order", "critical": True, "outcome": "passed",
             "weight": 9, "evidence_ids": ["RUNTIME-PASS-2-GEOMETRY"]},
            {"id": "spacing", "criterion": "Spacing", "critical": False, "outcome": "not-verified"},
        ]
        payload["design_fidelity"] = {"targets": [{
            "target_id": payload["required_runtime_matrix"][0]["id"], "rows": rows,
        }]}
        proof = next(item for item in payload["evidence"] if item["id"] == "RUNTIME-PASS-2-GEOMETRY")
        proof.update(fidelity_target_id=payload["required_runtime_matrix"][0]["id"],
                     fidelity_row_ids=["title", "spacing"])

        def fidelity_errors():
            return [error for error in VALIDATOR.semantic_errors(payload) if "design fidelity" in error]

        self.assertEqual([], fidelity_errors())
        payload["design_fidelity"]["minimum_percent"] = 91
        self.assertIn("below 91%", " ".join(fidelity_errors()))
        payload["design_fidelity"]["minimum_percent"] = 90
        rows[0]["evidence_ids"] = ["missing"]
        self.assertIn("critical row must pass", " ".join(fidelity_errors()))
        rows[0]["evidence_ids"] = ["RUNTIME-PASS-2-GEOMETRY"]
        rows[0]["weight"] = 1
        rows[1].update(weight=9, outcome="passed", evidence_ids=["RUNTIME-PASS-2-GEOMETRY"])
        rows[0]["outcome"] = "failed"
        self.assertIn("critical row must pass", " ".join(fidelity_errors()))
        self.assertNotIn("below 90%", " ".join(fidelity_errors()))

    def test_complete_design_cli_compares_approved_checklist_and_assertions(self) -> None:
        artifact = self.complete_payload()
        artifact["selected_source"]["origin"] = "user-provided-design"
        target = artifact["required_runtime_matrix"][0]["id"]
        geometry_id = "RUNTIME-PASS-2-GEOMETRY"
        action_id = "RUNTIME-PASS-2-PRIMARY-ACTION"
        geometry = next(item for item in artifact["evidence"] if item["id"] == geometry_id)
        geometry.update(fidelity_target_id=target, fidelity_row_ids=["size"])
        action = copy.deepcopy(geometry)
        action.update(id=action_id, claim="Synthetic primary action check passes",
                      fidelity_row_ids=["primary-action"])
        artifact["evidence"].append(action)
        rows = [
            {"id": "size", "criterion": "Card size", "critical": True},
            {"id": "primary-action", "criterion": "Primary action visible", "critical": True},
            {"id": "secondary", "criterion": "Secondary marker", "critical": False},
        ]
        spec = self.stage_payload("spec-ready")
        spec["selected_source"] = copy.deepcopy(artifact["selected_source"])
        spec["design_fidelity"] = {"targets": [{"target_id": target, "rows": copy.deepcopy(rows)}]}
        rows[0].update(outcome="passed", evidence_ids=[geometry_id])
        rows[1].update(outcome="passed", evidence_ids=[action_id])
        rows[2].update(outcome="passed", evidence_ids=[geometry_id])
        geometry["fidelity_row_ids"].append("secondary")
        artifact["design_fidelity"] = {"targets": [{"target_id": target, "rows": rows}]}

        with tempfile.TemporaryDirectory() as directory:
            basis_path = Path(directory) / "approved.json"
            report_path = Path(directory) / "final.json"
            def validate(result, basis=spec):
                report_path.write_text(json.dumps(result), encoding="utf-8")
                if basis is not None:
                    basis_path.write_text(json.dumps(basis), encoding="utf-8")
                return VALIDATOR.validate_artifact(
                    report_path, SCHEMA_PATH,
                    approved_spec=basis_path if basis is not None else None,
                )

            validate(artifact)
            # A supplied null baseline must never be treated as an omitted option,
            # including when the final artifact no longer declares its design origin.
            basis_path.write_text("null", encoding="utf-8")
            report_path.write_text(json.dumps(self.complete_payload()), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "approved spec must be a JSON object"):
                VALIDATOR.validate_artifact(report_path, SCHEMA_PATH, approved_spec=basis_path)
            validate(artifact)
            # Exercise the packaged public entry, not only the internal validator.
            packaged = SCRIPT
            command = [sys.executable, str(packaged), str(report_path)]
            good = subprocess.run(command + ["--approved-spec", str(basis_path)],
                                  capture_output=True, text=True, check=False)
            self.assertEqual(0, good.returncode, good.stderr)
            no_basis = subprocess.run(command, capture_output=True, text=True, check=False)
            self.assertEqual(1, no_basis.returncode)
            self.assertIn("independently approved", no_basis.stderr)
            self.assertEqual("", no_basis.stdout)
            revised = copy.deepcopy(artifact)
            revised["design_fidelity"]["targets"][0]["rows"].pop(1)
            report_path.write_text(json.dumps(revised), encoding="utf-8")
            missing_row = subprocess.run(command + ["--approved-spec", str(basis_path)],
                                         capture_output=True, text=True, check=False)
            self.assertEqual(1, missing_row.returncode)
            self.assertIn("differs from the approved checklist", missing_row.stderr)
            self.assertEqual("", missing_row.stdout)

            with self.assertRaisesRegex(ValueError, "independently approved"):
                validate(artifact, None)
            with self.assertRaisesRegex(ValueError, "not a valid approved"):
                validate(artifact, artifact)
            for mutate in (
                lambda p, rows: rows.pop(1),
                lambda p, rows: rows[1].update(criterion="Changed"),
                lambda p, rows: rows[1].update(weight=2),
                lambda p, rows: rows[1].update(critical=False),
                lambda p, rows: p["design_fidelity"].update(minimum_percent=91),
                lambda p, rows: p["selected_source"].pop("origin"),
                lambda p, rows: p["selected_source"]["rights"].update(redistribution="allowed"),
                lambda p, rows: p["selected_source"]["use"].append("Unapproved scope"),
                lambda p, rows: p["delta_table"][0]["target_contract"].update(value="Different target"),
            ):
                candidate = copy.deepcopy(artifact)
                mutate(candidate, candidate["design_fidelity"]["targets"][0]["rows"])
                with self.assertRaisesRegex(ValueError, "differs from the approved checklist"):
                    validate(candidate)
            stricter = copy.deepcopy(spec)
            stricter["required_comparison_passes"] = 3
            with self.assertRaisesRegex(ValueError, "lowers the approved required_comparison_passes"):
                validate(artifact, stricter)
            candidate = copy.deepcopy(artifact)
            candidate["design_fidelity"]["targets"][0]["rows"][1]["evidence_ids"].append("MISSING")
            with self.assertRaisesRegex(ValueError, "references unknown evidence"):
                validate(candidate)
            candidate = copy.deepcopy(artifact)
            candidate["design_fidelity"]["targets"][0]["rows"][1]["evidence_ids"] = [geometry_id]
            with self.assertRaisesRegex(ValueError, "lacks matching final-pass browser evidence"):
                validate(candidate)
            candidate = copy.deepcopy(artifact)
            candidate["design_fidelity"]["targets"][0]["rows"][2].update(
                outcome="not-applicable", exclusion_reason="Approved scope")
            with self.assertRaisesRegex(ValueError, "differs from its approved exclusion"):
                validate(candidate)
            approved = copy.deepcopy(spec)
            approved["design_fidelity"]["targets"][0]["rows"][2].update(
                outcome="not-applicable", exclusion_reason="Approved scope")
            validate(candidate, approved)
            with self.assertRaisesRegex(ValueError, "differs from its approved exclusion"):
                validate(artifact, approved)

    def test_ready_requires_approved_selected_source(self) -> None:
        for approval_status in ("pending", "rejected", "Not verified"):
            with self.subTest(approval_status=approval_status):
                payload = self.stage_payload("spec-ready")
                payload["selected_source"]["approval"]["status"] = approval_status
                self.assertTrue(self.errors(payload))
                self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_ready_rejects_blockers(self) -> None:
        payload = self.stage_payload("spec-ready")
        payload["readiness"]["blockers"] = ["asset ownership unresolved"]
        self.assertTrue(self.errors(payload))
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_non_ready_requires_a_blocker(self) -> None:
        for readiness_status in ("Partial", "Not Ready"):
            with self.subTest(readiness_status=readiness_status):
                payload = self.stage_payload("spec-ready")
                payload["readiness"]["status"] = readiness_status
                self.assertTrue(self.errors(payload))
                self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_implementation_stages_require_ready(self) -> None:
        for stage in ("mapped", "pass-1", "final"):
            for readiness_status in ("Partial", "Not Ready"):
                with self.subTest(stage=stage, readiness_status=readiness_status):
                    payload = self.stage_payload(stage)
                    payload["readiness"] = {
                        "status": readiness_status,
                        "blockers": ["selected source is not implementation-ready"],
                    }
                    self.assertTrue(self.errors(payload))
                    self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_spec_ready_rejects_future_stage_evidence(self) -> None:
        payload = self.stage_payload("spec-ready")
        payload["visual_reviews"] = copy.deepcopy(self.fixture["visual_reviews"])
        self.assertTrue(self.errors(payload))

    def test_complete_first_pass_needs_no_duplicate_comparison(self) -> None:
        payload = self.complete_payload(single_pass=True)
        self.assertEqual([], self.errors(payload))
        self.assertEqual([], VALIDATOR.semantic_errors(payload))

    def test_project_required_pass_count_is_preserved(self) -> None:
        payload = self.complete_payload(single_pass=True)
        payload["required_comparison_passes"] = 2
        self.assertIn("required_comparison_passes", " ".join(VALIDATOR.semantic_errors(payload)))
        payload = self.complete_payload()
        payload["required_comparison_passes"] = 2
        self.assertEqual([], self.errors(payload))
        self.assertEqual([], VALIDATOR.semantic_errors(payload))

    def test_failed_first_pass_cannot_claim_completion(self) -> None:
        payload = self.complete_payload(single_pass=True)
        payload["visual_reviews"][0]["verdict"] = "fail"
        self.assertIn("final visual review to pass", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_pass_order_is_fixed(self) -> None:
        payload = copy.deepcopy(self.fixture)
        payload["visual_reviews"][1]["pass"] = 3
        self.assertTrue(self.errors(payload))

    def test_source_and_runtime_columns_are_both_required(self) -> None:
        payload = copy.deepcopy(self.fixture)
        del payload["delta_table"][0]["current_runtime"]
        self.assertTrue(self.errors(payload))

    def test_runtime_value_cannot_use_an_unknown_evidence_label(self) -> None:
        payload = copy.deepcopy(self.fixture)
        payload["delta_table"][0]["current_runtime"]["evidence_level"] = "already-aligned"
        self.assertTrue(self.errors(payload))

    def test_all_runtime_coverage_categories_are_required(self) -> None:
        payload = copy.deepcopy(self.fixture)
        del payload["runtime_coverage"]["font_fallback"]
        self.assertTrue(self.errors(payload))

    def test_visual_passes_must_use_same_viewport_and_state(self) -> None:
        payload = copy.deepcopy(self.fixture)
        payload["visual_reviews"][0]["same_viewport"] = False
        self.assertTrue(self.errors(payload))

    def test_semantics_require_mapping_for_every_delta(self) -> None:
        payload = copy.deepcopy(self.fixture)
        payload["implementation_mapping"] = payload["implementation_mapping"][:-1]
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_semantics_reject_unknown_evidence_references(self) -> None:
        payload = copy.deepcopy(self.fixture)
        payload["delta_table"][0]["selected_source"]["evidence_ids"] = ["MISSING"]
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_delta_declared_level_must_match_referenced_evidence(self) -> None:
        payload = copy.deepcopy(self.fixture)
        payload["delta_table"][0]["selected_source"]["evidence_ids"] = [
            "RUNTIME-PASS-1"
        ]
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_source_and_target_columns_reject_runtime_evidence(self) -> None:
        for column in ("selected_source", "target_contract"):
            with self.subTest(column=column):
                payload = copy.deepcopy(self.fixture)
                payload["delta_table"][0][column]["evidence_level"] = "browser-computed"
                payload["delta_table"][0][column]["evidence_ids"] = [
                    "RUNTIME-PASS-1"
                ]
                self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_proposed_target_requires_approval(self) -> None:
        payload = self.stage_payload("spec-ready")
        target = payload["delta_table"][0]["target_contract"]
        target.update({
            "value": "13px synthetic proposed target",
            "evidence_level": "proposed",
            "evidence_ids": ["TARGET-PROPOSED"],
        })
        payload["evidence"].append({
            "id": "TARGET-PROPOSED",
            "level": "proposed",
            "claim": "Synthetic proposed target",
            "source": "Synthetic proposal record",
            "viewport": {"width": 1280, "height": 800, "zoom": 1},
            "state": "synthetic populated state at scroll origin",
            "limitation": "Requires approval",
        })
        self.assertTrue(self.errors(payload))
        self.assertTrue(VALIDATOR.semantic_errors(payload))

        target["approval"] = "synthetic owner approval"
        self.assertEqual([], self.errors(payload))
        self.assertEqual([], VALIDATOR.semantic_errors(payload))

    def test_semantics_compare_capture_viewports(self) -> None:
        payload = copy.deepcopy(self.fixture)
        payload["visual_reviews"][0]["runtime_capture"]["viewport"]["height"] = 1080
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_complete_verdict_rejects_not_verified_coverage(self) -> None:
        payload = copy.deepcopy(self.fixture)
        payload["final_verdict"]["status"] = "Complete"
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_complete_verdict_accepts_closed_evidence(self) -> None:
        self.assertEqual([], VALIDATOR.semantic_errors(self.complete_payload()))

    def test_complete_rejects_pending_source(self) -> None:
        payload = self.complete_payload()
        payload["selected_source"]["approval"]["status"] = "pending"
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_verified_coverage_requires_evidence(self) -> None:
        payload = self.complete_payload()
        payload["runtime_coverage"]["real_assets"]["evidence_ids"] = []
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_complete_rejects_failed_final_pass(self) -> None:
        payload = self.complete_payload()
        payload["visual_reviews"][-1]["verdict"] = "fail"
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_complete_tracks_findings_by_stable_identity(self) -> None:
        payload = self.complete_payload()
        payload["visual_reviews"][0]["findings"].append({
            "id": "FINDING-OPEN-SECOND",
            "severity": "P1",
            "acceptance_id": "ACCEPTANCE-001",
            "evidence_ids": ["RUNTIME-PASS-1"],
            "status": "open",
            "summary": "Independent synthetic blocker",
        })
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_explicit_finding_ids_are_unique_within_each_pass(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            artifact = Path(directory) / "visual-evidence.json"
            for stage in ("pass-1", "final"):
                for acceptance in ("ACCEPTANCE-001", "ACCEPTANCE-002"):
                    for statuses in (("open", "fixed"), ("fixed", "open"), ("fixed", "fixed")):
                        with self.subTest(stage=stage, acceptance=acceptance, statuses=statuses):
                            payload = self.stage_payload(stage) if stage == "pass-1" else self.complete_payload(single_pass=True)
                            evidence_id = "RUNTIME-PASS-1" if stage == "pass-1" else "RUNTIME-PASS-2-GEOMETRY"
                            finding = {
                                "id": "F-SAME", "severity": "P1", "acceptance_id": "ACCEPTANCE-001",
                                "evidence_ids": [evidence_id], "status": statuses[0],
                                "summary": "Synthetic first acceptance finding",
                            }
                            payload["visual_reviews"][0]["findings"] = [
                                finding, {**finding, "acceptance_id": acceptance, "status": statuses[1]},
                            ]
                            self.assertEqual([], self.errors(payload))
                            artifact.write_text(json.dumps(payload), encoding="utf-8")
                            with self.assertRaisesRegex(ValueError, "finding IDs must be unique within a pass"):
                                VALIDATOR.validate_artifact(artifact, SCHEMA_PATH)

    def test_explicit_finding_id_retains_acceptance_across_passes(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            artifact = Path(directory) / "visual-evidence.json"
            for complete in (False, True):
                with self.subTest(complete=complete):
                    payload = self.complete_payload() if complete else copy.deepcopy(self.fixture)
                    payload["visual_reviews"][1]["findings"][0]["acceptance_id"] = "ACCEPTANCE-002"
                    self.assertEqual([], self.errors(payload))
                    artifact.write_text(json.dumps(payload), encoding="utf-8")
                    with self.assertRaisesRegex(ValueError, "finding FINDING-001 must retain its acceptance_id across passes"):
                        VALIDATOR.validate_artifact(artifact, SCHEMA_PATH)

    def test_distinct_finding_ids_on_one_acceptance_remain_independent(self) -> None:
        payload = self.complete_payload(single_pass=True)
        finding = {
            "id": "F-OPEN", "severity": "P1", "acceptance_id": "ACCEPTANCE-001",
            "evidence_ids": ["RUNTIME-PASS-2-GEOMETRY"], "status": "open",
            "summary": "Synthetic independent acceptance failure",
        }
        payload["visual_reviews"][0]["findings"] = [finding, {**finding, "id": "F-FIXED", "status": "fixed"}]
        self.assertEqual([], self.errors(payload))
        self.assertIn("open P0/P1 findings", " ".join(VALIDATOR.semantic_errors(payload)))
        finding["status"] = "fixed"
        self.assertEqual([], VALIDATOR.semantic_errors(payload))
        # Reusing one ID in a later pass for the same acceptance is a valid fix.
        self.assertEqual([], VALIDATOR.semantic_errors(self.complete_payload()))

    def test_inferred_observation_is_not_comparison_pass_finding(self) -> None:
        payload = self.complete_payload()
        payload["visual_reviews"][0]["findings"][0]["evidence_ids"] = ["SOURCE-002"]
        self.assertEqual([], self.errors(payload))
        self.assertIn(
            "finding ACCEPTANCE-001 lacks matching browser-computed evidence",
            " ".join(VALIDATOR.semantic_errors(payload)),
        )

    def test_inferred_delta_remains_directional(self) -> None:
        payload = self.complete_payload()
        payload["delta_table"][0]["current_runtime"] = {
            "value": "directional observation only",
            "evidence_level": "visually-inferred",
            "evidence_ids": ["SOURCE-002"],
        }
        self.assertEqual([], self.errors(payload))
        self.assertEqual([], VALIDATOR.semantic_errors(payload))

    def test_v1_accepts_legacy_findings_without_ids_without_masking(self) -> None:
        payload = self.complete_payload()
        for review in payload["visual_reviews"]:
            for finding in review["findings"]:
                finding.pop("id")
        self.assertEqual([], self.errors(payload))
        self.assertEqual([], VALIDATOR.semantic_errors(payload))

        payload["visual_reviews"][0]["findings"].append({
            "severity": "P1",
            "acceptance_id": "ACCEPTANCE-001",
            "evidence_ids": ["RUNTIME-PASS-1"],
            "status": "open",
            "summary": "Independent legacy blocker",
        })
        self.assertTrue(VALIDATOR.semantic_errors(payload))
        # Two ID-less findings on one acceptance retain separate occurrence
        # identities; both may close in the later pass without requiring IDs.
        payload["visual_reviews"][1]["findings"].append(
            copy.deepcopy(payload["visual_reviews"][1]["findings"][0])
        )
        self.assertEqual([], VALIDATOR.semantic_errors(payload))

    def test_complete_rejects_not_verified_list(self) -> None:
        payload = self.complete_payload()
        payload["final_verdict"]["not_verified"] = ["responsive"]
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_complete_rejects_capture_manifest_or_summary_drift(self) -> None:
        payload = self.complete_payload()
        payload["visual_reviews"][-1]["runtime_capture"]["content_summary_sha256"] = "sha256:" + "f" * 64
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_schema_rejects_non_sha256_closure_values(self) -> None:
        payload = self.complete_payload()
        payload["capture_closure"]["captures"][0]["capture_manifest_sha256"] = "not-a-digest"
        self.assertTrue(self.errors(payload))

    def test_complete_rejects_manifest_bytes_or_summary_replacement(self) -> None:
        for field, value in (
            ("capture_manifest", {"capture_id": "replaced"}),
            ("content_summary", {"capture_id": "replaced", "artifact": "artifact://task/synthetic-visual-evidence-example/replaced", "summary": "replaced"}),
        ):
            with self.subTest(field=field):
                payload = self.complete_payload()
                payload["capture_closure"]["captures"][0][field] = value
                self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_external_artifacts_are_verified_without_inline_bytes(self) -> None:
        payload = self.reuse_payload()
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for entry in payload["capture_closure"]["artifact_contents"]:
                data = base64.b64decode(entry.pop("bytes_base64"))
                digest = hashlib.sha256(data).hexdigest()
                entry["sha256"] = "sha256:" + digest
                (root / digest).write_bytes(data)
            self.assertEqual(self.errors(payload), [])
            self.assertEqual(VALIDATOR.semantic_errors(payload, root), [])
            self.assertTrue(VALIDATOR.semantic_errors(payload))
            first = root / payload["capture_closure"]["artifact_contents"][0]["sha256"][7:]
            first.write_bytes(b"changed")
            self.assertTrue(VALIDATOR.semantic_errors(payload, root))
            first.unlink()
            target = root / "other"
            target.write_bytes(b"untrusted target")
            first.symlink_to(target)
            self.assertTrue(VALIDATOR.semantic_errors(payload, root))

    def test_complete_rejects_replaced_artifact_bytes(self) -> None:
        payload = self.complete_payload()
        payload["capture_closure"]["artifact_contents"][0]["bytes_base64"] = base64.b64encode(b"replaced").decode("ascii")
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_complete_rejects_local_capture_hash_refresh_without_downstream_regeneration(self) -> None:
        payload = self.complete_payload()
        replacement = b"synthetic replacement capture bytes"
        record = payload["capture_closure"]["captures"][0]
        payload["capture_closure"]["artifact_contents"][0]["bytes_base64"] = base64.b64encode(replacement).decode("ascii")
        record["artifact_sha256"] = VALIDATOR._bytes_sha256(replacement)
        record["artifact_bytes"] = len(replacement)
        capture = payload["visual_reviews"][0]["design_capture"]
        capture["artifact_sha256"] = record["artifact_sha256"]
        capture["artifact_bytes"] = record["artifact_bytes"]
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_complete_rejects_restoration_receipt_operation_or_hash_drift(self) -> None:
        for mutate in (
            lambda receipt: receipt.update({"operation_id": "replaced-operation"}),
            lambda receipt: receipt.update({"receipt_canonical_sha256": "sha256:" + "0" * 64}),
        ):
            payload = self.complete_payload()
            mutate(payload["capture_closure"]["restoration_receipts"][0])
            self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_complete_rejects_restoration_to_capture_target_instead_of_before_state(self) -> None:
        payload = self.complete_payload()
        receipt = payload["capture_closure"]["restoration_receipts"][0]
        target = payload["capture_closure"]["target"]
        receipt["post_readback"]["browser_state"]["viewport"] = target["viewport"]
        receipt["post_readback"]["browser_state"]["url"] = "https://synthetic.invalid/capture-target"
        receipt["receipt_canonical_sha256"] = VALIDATOR._canonical_sha256(
            {key: value for key, value in receipt.items() if key != "receipt_canonical_sha256"}
        )
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_complete_accepts_restoration_to_distinct_before_browser_state(self) -> None:
        payload = self.complete_payload()
        receipt = payload["capture_closure"]["restoration_receipts"][0]
        self.assertNotEqual(receipt["before_state"]["viewport"], payload["capture_closure"]["target"]["viewport"])
        self.assertEqual([], self.errors(payload))
        self.assertEqual([], VALIDATOR.semantic_errors(payload))

    def test_complete_rejects_target_viewport_state_or_fingerprint_mismatch(self) -> None:
        for field, mismatch in (
            ("viewport", {"width": 1440, "height": 900, "zoom": 1}),
            ("state", "synthetic mismatched state"),
            ("target_fingerprint", "sha256:" + "f" * 64),
        ):
            with self.subTest(field=field):
                payload = self.complete_payload()
                payload["capture_closure"]["target"][field] = mismatch
                self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_complete_rejects_browser_evidence_with_wrong_closure_viewport_or_state(self) -> None:
        for field, mismatch in (
            ("viewport", {"width": 1440, "height": 900, "zoom": 1}),
            ("state", "synthetic wrong runtime state"),
        ):
            with self.subTest(field=field):
                payload = self.complete_payload()
                payload["evidence"][-1][field] = mismatch
                self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_complete_rejects_conflicting_final_restoration_receipts(self) -> None:
        payload = self.complete_payload()
        payload["capture_closure"]["restoration_receipts"].append({
            **payload["capture_closure"]["restoration_receipts"][0],
            "receipt_id": "synthetic-conflicting-restoration",
        })
        self.assertTrue(VALIDATOR.semantic_errors(payload))


    def test_proposed_evidence_cannot_verify_runtime_coverage(self) -> None:
        payload = self.complete_payload()
        payload["runtime_coverage"]["real_assets"]["evidence_ids"] = [
            "TARGET-TYPOGRAPHY"
        ]
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_runtime_coverage_requires_matching_evidence_category(self) -> None:
        payload = self.complete_payload()
        payload["runtime_coverage"]["real_assets"]["evidence_ids"] = [
            "RUNTIME-PASS-2-GEOMETRY"
        ]
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_computed_check_requires_matching_evidence_category(self) -> None:
        payload = copy.deepcopy(self.fixture)
        payload["visual_reviews"][-1]["computed_checks"][0]["category"] = (
            "responsive_breakpoints"
        )
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    @staticmethod
    def refresh_capture_record(record: dict[str, object]) -> None:
        # Build fixture bindings independently of the production hash helper.
        record["capture_manifest"] = {
            key: record[key] for key in (
                "capture_id", "pass", "role", "artifact", "artifact_sha256",
                "artifact_bytes", "viewport", "state", "target_fingerprint",
            )
        }
        record["content_summary"].update({
            key: record[key] for key in ("capture_id", "artifact", "artifact_sha256", "artifact_bytes")
        })
        for field in ("capture_manifest", "content_summary"):
            canonical = json.dumps(record[field], sort_keys=True, ensure_ascii=False, separators=(",", ":"))
            record[field + "_sha256"] = "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    def add_mobile_runtime_target(self, payload: dict[str, object]) -> None:
        viewport = {"width": 390, "height": 844, "zoom": 1}
        state = "synthetic mobile populated state at scroll origin"
        target_fingerprint = VALIDATOR._canonical_sha256(
            {"viewport": viewport, "state": state}
        )
        payload["required_runtime_matrix"].append(
            {
                "id": "synthetic-mobile-populated",
                "viewport": viewport,
                "state": state,
                "target_fingerprint": target_fingerprint,
            }
        )
        artifact = f"artifact://task/{payload['task_id']}/responsive-mobile"
        artifact_bytes = b"synthetic responsive mobile capture"
        review_pass = payload["visual_reviews"][-1]["pass"]
        evidence = copy.deepcopy(
            next(
                item
                for item in payload["evidence"]
                if "responsive_breakpoints" in item.get("categories", [])
            )
        )
        evidence.update(
            {
                "id": "FIXTURE-MOBILE-RESPONSIVE",
                "claim": "Synthetic mobile responsive evidence",
                "source": artifact,
                "review_pass": review_pass,
                "matrix_target_id": "synthetic-mobile-populated",
                "viewport": viewport,
                "state": state,
                "target_fingerprint": target_fingerprint,
                "artifact_sha256": VALIDATOR._bytes_sha256(artifact_bytes),
                "artifact_bytes": len(artifact_bytes),
            }
        )
        payload["evidence"].append(evidence)
        payload["runtime_coverage"]["responsive_breakpoints"]["evidence_ids"].append(
            evidence["id"]
        )
        payload["capture_closure"]["artifact_contents"].append(
            {
                "artifact": artifact,
                "bytes_base64": base64.b64encode(artifact_bytes).decode("ascii"),
            }
        )
        record = {
            "capture_id": f"synthetic-pass-{review_pass}-mobile-runtime",
            "pass": review_pass,
            "role": "runtime",
            "artifact": artifact,
            "artifact_sha256": evidence["artifact_sha256"],
            "artifact_bytes": len(artifact_bytes),
            "viewport": viewport,
            "state": state,
            "target_fingerprint": target_fingerprint,
            "content_summary": {"summary": "Synthetic independent mobile measurement summary"},
        }
        self.refresh_capture_record(record)
        payload["capture_closure"]["captures"].append(record)
        evidence.update({
            key: record[key] for key in ("capture_id", "capture_manifest_sha256", "content_summary_sha256")
        })

    def test_verified_responsive_coverage_requires_every_frozen_target(self) -> None:
        payload = self.complete_payload()
        self.add_mobile_runtime_target(payload)
        self.assertEqual([], self.errors(payload))
        self.assertEqual([], VALIDATOR.semantic_errors(payload))

        missing_mobile = self.complete_payload()
        target = copy.deepcopy(payload["required_runtime_matrix"][-1])
        missing_mobile["required_runtime_matrix"].append(target)
        self.assertTrue(VALIDATOR.semantic_errors(missing_mobile))

    def test_matrix_capture_is_independent_without_extra_comparisons(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            artifact = Path(directory) / "visual-evidence.json"
            for single_pass in (False, True):
                payload = self.complete_payload(single_pass=single_pass)
                reviews = copy.deepcopy(payload["visual_reviews"])
                receipt = copy.deepcopy(payload["capture_closure"]["restoration_receipts"])
                self.add_mobile_runtime_target(payload)
                self.assertEqual(reviews, payload["visual_reviews"])
                self.assertEqual(receipt, payload["capture_closure"]["restoration_receipts"])
                self.assertEqual(2 * len(reviews) + 1, len(payload["capture_closure"]["captures"]))
                for ordering in ("original", "reversed", "rotated"):
                    with self.subTest(single_pass=single_pass, ordering=ordering):
                        if ordering == "reversed":
                            payload["capture_closure"]["captures"].reverse()
                            payload["evidence"].reverse()
                        elif ordering == "rotated":
                            records = payload["capture_closure"]["captures"]
                            records.append(records.pop(0))
                        self.assertEqual([], self.errors(payload))
                        self.assertEqual([], VALIDATOR.semantic_errors(payload))
                        artifact.write_text(json.dumps(payload), encoding="utf-8")
                        VALIDATOR.validate_artifact(artifact, SCHEMA_PATH)

    def test_matrix_evidence_cannot_skip_capture_closure(self) -> None:
        # Reconstruct the old false-positive mobile fixture: real mobile bytes
        # but desktop capture/manifest/summary bindings and no mobile record.
        for field, value in (
            (None, None), ("review_pass", 999), ("review_pass", 1),
            ("capture_id", "ABSENT-CAPTURE"),
            ("capture_manifest_sha256", "sha256:" + "0" * 64),
            ("content_summary_sha256", "sha256:" + "0" * 64),
        ):
            with self.subTest(field=field, value=value):
                payload = self.complete_payload()
                self.add_mobile_runtime_target(payload)
                payload["capture_closure"]["captures"].pop()
                evidence = payload["evidence"][-1]
                desktop = payload["visual_reviews"][-1]["runtime_capture"]
                evidence.update({key: desktop[key] for key in ("capture_id", "capture_manifest_sha256", "content_summary_sha256")})
                if field is not None:
                    evidence[field] = value
                self.assertEqual([], self.errors(payload))
                self.assertIn("must close to its final-pass runtime capture", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_matrix_capture_rejects_each_evidence_binding_drift(self) -> None:
        for field, value in (
            ("review_pass", 999), ("capture_id", "ABSENT-CAPTURE"),
            ("capture_id", "synthetic-pass-2-runtime"),
            ("capture_manifest_sha256", "sha256:" + "0" * 64),
            ("content_summary_sha256", "sha256:" + "0" * 64),
            ("artifact_sha256", "sha256:" + "0" * 64), ("artifact_bytes", 36),
            ("source", "artifact://task/synthetic-visual-evidence-example/pass-2-runtime"),
            ("viewport", {"width": 391, "height": 844, "zoom": 1}),
            ("state", "synthetic other state"), ("target_fingerprint", "sha256:" + "0" * 64),
        ):
            with self.subTest(field=field, value=value):
                payload = self.complete_payload()
                self.add_mobile_runtime_target(payload)
                payload["evidence"][-1][field] = value
                self.assertEqual([], self.errors(payload))
                self.assertIn("must close to its final-pass runtime capture", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_matrix_capture_requires_real_final_pass_and_runtime_role(self) -> None:
        for field, value in (("pass", 1), ("pass", 999), ("role", "design")):
            with self.subTest(field=field, value=value):
                payload = self.complete_payload()
                self.add_mobile_runtime_target(payload)
                record = payload["capture_closure"]["captures"][-1]
                record[field] = value
                self.refresh_capture_record(record)
                evidence = payload["evidence"][-1]
                evidence["review_pass"] = record["pass"]
                evidence["capture_manifest_sha256"] = record["capture_manifest_sha256"]
                self.assertEqual([], self.errors(payload))
                self.assertIn("must close to its final-pass runtime capture", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_matrix_capture_digests_are_recomputed_not_just_equal(self) -> None:
        for field, diagnostic in (
            ("capture_manifest_sha256", "capture manifest SHA-256 does not match canonical manifest bytes"),
            ("content_summary_sha256", "content summary SHA-256 does not match canonical summary bytes"),
        ):
            with self.subTest(field=field):
                payload = self.complete_payload()
                self.add_mobile_runtime_target(payload)
                payload["capture_closure"]["captures"][-1][field] = "sha256:" + "0" * 64
                payload["evidence"][-1][field] = "sha256:" + "0" * 64
                self.assertEqual([], self.errors(payload))
                self.assertIn(diagnostic, " ".join(VALIDATOR.semantic_errors(payload)))
        payload = self.complete_payload()
        self.add_mobile_runtime_target(payload)
        alias = copy.deepcopy(payload["capture_closure"]["artifact_contents"][-1])
        alias["artifact"] += "-alias"
        payload["capture_closure"]["artifact_contents"].append(alias)
        payload["evidence"][-1]["source"] = alias["artifact"]
        self.assertEqual([], self.errors(payload))
        self.assertIn("must close to its final-pass runtime capture", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_unknown_matrix_target_cannot_bypass_browser_evidence_closure(self) -> None:
        payload = self.complete_payload()
        self.add_mobile_runtime_target(payload)
        unknown = copy.deepcopy(payload["evidence"][-1])
        unknown.update({"id": "UNKNOWN-MATRIX-EVIDENCE", "matrix_target_id": "undeclared-target"})
        payload["evidence"].append(unknown)
        self.assertEqual([], self.errors(payload))
        self.assertIn("runtime matrix evidence references undeclared target undeclared-target", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_additional_capture_requires_actual_matrix_binding(self) -> None:
        for role in ("design", "runtime"):
            with self.subTest(role=role):
                payload = self.complete_payload()
                self.add_mobile_runtime_target(payload)
                extra = copy.deepcopy(payload["capture_closure"]["captures"][-1])
                extra.update({"capture_id": "synthetic-unreferenced-capture", "role": role})
                self.refresh_capture_record(extra)
                payload["capture_closure"]["captures"].append(extra)
                self.assertEqual([], self.errors(payload))
                self.assertIn("additional capture synthetic-unreferenced-capture requires bound final-pass or reviewed retained runtime matrix evidence", " ".join(VALIDATOR.semantic_errors(payload)))
        payload = self.complete_payload()
        self.add_mobile_runtime_target(payload)
        payload["capture_closure"]["captures"].append(copy.deepcopy(payload["capture_closure"]["captures"][-1]))
        self.assertEqual([], self.errors(payload))
        self.assertIn("capture_closure capture IDs must be unique", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_primary_capture_id_does_not_replace_pass_role_checks(self) -> None:
        for field, value in (("pass", 999), ("role", "runtime")):
            with self.subTest(field=field):
                payload = self.complete_payload()
                record = payload["capture_closure"]["captures"][0]
                record[field] = value
                self.refresh_capture_record(record)
                payload["visual_reviews"][0]["design_capture"]["capture_manifest_sha256"] = record["capture_manifest_sha256"]
                self.assertEqual([], self.errors(payload))
                self.assertIn("primary capture pass or role differs for pass 1 design", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_mobile_capture_cannot_replace_primary_final_receipt(self) -> None:
        payload = self.complete_payload()
        self.add_mobile_runtime_target(payload)
        mobile = payload["capture_closure"]["captures"][-1]
        receipt = payload["capture_closure"]["restoration_receipts"][0]
        receipt.update({key: mobile[key] for key in ("target_fingerprint", "artifact_sha256", "artifact_bytes", "capture_manifest_sha256", "content_summary_sha256")})
        receipt.pop("receipt_canonical_sha256")
        canonical = json.dumps(receipt, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
        receipt["receipt_canonical_sha256"] = "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()
        self.assertEqual([], self.errors(payload))
        self.assertIn("canonical final restoration receipt must bind the final runtime capture exactly", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_complete_requires_matrix_closure_even_if_responsive_is_not_applicable(self) -> None:
        payload = self.complete_payload()
        self.add_mobile_runtime_target(payload)
        payload["evidence"].pop()
        payload["capture_closure"]["captures"].pop()
        payload["runtime_coverage"]["responsive_breakpoints"].update({"status": "not-applicable", "evidence_ids": []})
        self.assertEqual([], self.errors(payload))
        self.assertIn("Complete verdict lacks runtime matrix evidence for synthetic-mobile-populated", " ".join(VALIDATOR.semantic_errors(payload)))

    def test_complete_requires_every_frozen_target_even_when_coverage_is_not_applicable(self) -> None:
        payload = self.complete_payload()
        mobile = copy.deepcopy(payload["required_runtime_matrix"][0])
        mobile["id"] = "synthetic-required-mobile"
        mobile["viewport"] = {"width": 390, "height": 844, "zoom": 1}
        mobile["target_fingerprint"] = VALIDATOR._canonical_sha256(
            {"viewport": mobile["viewport"], "state": mobile["state"]}
        )
        payload["required_runtime_matrix"].append(mobile)
        payload["runtime_coverage"]["responsive_breakpoints"] = {
            "status": "not-applicable",
            "evidence_ids": [],
            "reason": "Synthetic invalid bypass attempt",
        }
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_runtime_matrix_rejects_duplicate_targets_and_fingerprint_drift(self) -> None:
        duplicate = self.complete_payload()
        duplicate_target = copy.deepcopy(duplicate["required_runtime_matrix"][0])
        duplicate_target["id"] = "duplicate-desktop"
        duplicate["required_runtime_matrix"].append(duplicate_target)
        self.assertTrue(VALIDATOR.semantic_errors(duplicate))

        stale = self.complete_payload()
        stale["required_runtime_matrix"][0]["target_fingerprint"] = "sha256:" + "f" * 64
        self.assertTrue(VALIDATOR.semantic_errors(stale))

    def test_responsive_matrix_evidence_rejects_viewport_or_artifact_mismatch(self) -> None:
        payload = self.complete_payload()
        self.add_mobile_runtime_target(payload)
        mobile = next(
            item for item in payload["evidence"] if item["id"] == "FIXTURE-MOBILE-RESPONSIVE"
        )
        mobile["viewport"] = {"width": 391, "height": 844, "zoom": 1}
        self.assertTrue(VALIDATOR.semantic_errors(payload))

        payload = self.complete_payload()
        self.add_mobile_runtime_target(payload)
        mobile = next(
            item for item in payload["evidence"] if item["id"] == "FIXTURE-MOBILE-RESPONSIVE"
        )
        mobile["artifact_sha256"] = "sha256:" + "0" * 64
        self.assertTrue(VALIDATOR.semantic_errors(payload))

    def test_responsive_matrix_rejects_uncited_duplicate_that_masks_bad_evidence(self) -> None:
        payload = self.complete_payload()
        self.add_mobile_runtime_target(payload)
        cited = next(
            item for item in payload["evidence"] if item["id"] == "FIXTURE-MOBILE-RESPONSIVE"
        )
        valid_duplicate = copy.deepcopy(cited)
        valid_duplicate["id"] = "FIXTURE-MOBILE-RESPONSIVE-UNCITED"
        cited["artifact_sha256"] = "sha256:" + "0" * 64
        payload["evidence"].append(valid_duplicate)
        self.assertTrue(VALIDATOR.semantic_errors(payload))


if __name__ == "__main__":
    unittest.main()
