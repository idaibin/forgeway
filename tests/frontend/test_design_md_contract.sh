#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$repo_root"

if [[ -z "${DESIGN_MD_PACKAGE_ROOT:-}" ]]; then
  echo "set DESIGN_MD_PACKAGE_ROOT to an existing @google/design.md@0.4.0 package; no dependency installation is performed" >&2
  exit 2
fi
node -e 'const p = require(process.argv[1] + "/package.json"); if (p.name !== "@google/design.md" || p.version !== "0.4.0") process.exit(2)' "$DESIGN_MD_PACKAGE_ROOT"

design_md_path="skills/forgeway/tooling/frontend/specification/assets/DESIGN.md"
if [[ ! -f "$design_md_path" ]]; then
  echo "missing required DESIGN.md asset: $design_md_path" >&2
  exit 2
fi

export npm_config_cache="${npm_config_cache:-${TMPDIR:-/tmp}/aicraft-design-md-npm-cache}"
export npm_config_registry="${npm_config_registry:-https://registry.npmjs.org/}"
design_md_cli=(node "$DESIGN_MD_PACKAGE_ROOT/dist/index.js")

tmp_dir="$(mktemp -d "${TMPDIR:-/tmp}/aicraft-design-md-XXXXXX")"
trap 'rm -rf -- "$tmp_dir"' EXIT

run_designmd_command() {
  local stdout_file="$tmp_dir/designmd.stdout"
  local stderr_file="$tmp_dir/designmd.stderr"
  local status
  if "${design_md_cli[@]}" "$@" >"$stdout_file" 2>"$stderr_file"; then
    cat "$stdout_file" "$stderr_file"
  else
    status=$?
    printf 'designmd failed (exit %s):' "$status" >&2
    printf ' %q' "$@" >&2
    printf '\nstdout:\n' >&2
    cat "$stdout_file" >&2
    printf 'stderr:\n' >&2
    cat "$stderr_file" >&2
    return "$status"
  fi
}

run_designmd_lint() {
  run_designmd_command lint --format json "$1"
}

extract_warning_count() {
  local output="$1"
  node -e '
const raw = process.argv[2];
const start = raw.indexOf("{");
if (start < 0) {
  process.exit(2);
}

let depth = 0;
let inString = false;
let escaped = false;
let end = -1;
for (let index = start; index < raw.length; index += 1) {
  const character = raw[index];
  if (inString) {
    if (escaped) escaped = false;
    else if (character === "\\") escaped = true;
    else if (character === "\"") inString = false;
    continue;
  }
  if (character === "\"") inString = true;
  else if (character === "{") depth += 1;
  else if (character === "}") {
    depth -= 1;
    if (depth === 0) {
      end = index + 1;
      break;
    }
  }
}
if (end < 0) process.exit(2);

const data = JSON.parse(raw.slice(start, end));
const summary = data.summary || {};
let warnings = summary.warnings;

if (typeof warnings !== "number") {
  const walk = (node) => {
    if (!node) return 0;
    if (Array.isArray(node)) {
      return node.reduce((acc, item) => acc + walk(item), 0);
    }
    if (typeof node === "object") {
      if (node.severity === "warning") {
        return 1;
      }
      return Object.values(node).reduce((acc, item) => acc + walk(item), 0);
    }
    return 0;
  };
  warnings = walk(data);
}

if (!Number.isInteger(warnings) || warnings < 0) process.exit(2);
console.log(String(warnings));
' _ "$output"
}

require_warning_count() {
  local variable_name="$1"
  local label="$2"
  local output="$3"
  local count
  if ! count="$(extract_warning_count "$output")"; then
    echo "$output" >&2
    echo "could not parse DESIGN.md warning count for $label" >&2
    return 1
  fi
  printf -v "$variable_name" '%s' "$count"
}

parser_fixture=$'npm notice before\n{"summary":{"warnings":2}}\nnpm notice after'
require_warning_count parser_fixture_count "parser regression fixture" "$parser_fixture"
if [[ "$parser_fixture_count" -ne 2 ]]; then
  echo "DESIGN.md warning parser ignored or misread trailing tool output" >&2
  exit 1
fi
if extract_warning_count 'npm notice without JSON' >/dev/null 2>&1; then
  echo "DESIGN.md warning parser accepted output without JSON" >&2
  exit 1
fi

guard_duplicate_h2() {
  local file="$1"
  local duplicates
  duplicates="$(node - "$file" <<'NODE'
const fs = require("fs");

const path = process.argv[2];
const lines = fs.readFileSync(path, "utf8").split(/\r?\n/);
const seen = new Map();
const reported = new Set();
const duplicates = [];

for (const line of lines) {
  const match = line.match(/^\s{0,3}##(?:(?:\s|$)(.*))$/);
  if (!match) {
    continue;
  }
  let heading = (match[1] || "").trim();
  heading = heading.replace(/\s+#{1,}\s*$/, "").trim();
  if (heading.length === 0) {
    continue;
  }
  const count = seen.get(heading) || 0;
  seen.set(heading, count + 1);
  if (count > 0 && !reported.has(heading)) {
    duplicates.push(heading);
    reported.add(heading);
  }
}

console.log(duplicates.join("\n"));
NODE
)"

  if [[ -n "$duplicates" ]]; then
    echo "duplicate H2 guard rejection in $(basename "$file"):" >&2
    echo "$duplicates" >&2
    return 1
  fi
  return 0
}

baseline_output="$(run_designmd_lint "$design_md_path")"
baseline_status=$?
if [[ $baseline_status -ne 0 ]]; then
  echo "baseline DESIGN.md lint failed" >&2
  exit 1
fi
if ! guard_duplicate_h2 "$design_md_path"; then
  echo "baseline DESIGN.md should not have duplicate H2 headings" >&2
  exit 1
fi
require_warning_count baseline_warning_count "baseline" "$baseline_output"
if [[ "$baseline_warning_count" -ne 0 ]]; then
  echo "$baseline_output" >&2
  echo "expected baseline DESIGN.md to have zero warnings" >&2
  exit 1
fi

tmp_unknown_h2="$tmp_dir/design_unknown.md"
cp "$design_md_path" "$tmp_unknown_h2"
printf '\n## Unknown H2 Section\n' >> "$tmp_unknown_h2"
if ! guard_duplicate_h2 "$tmp_unknown_h2"; then
  echo "unknown H2 variant should not trigger duplicate H2 guard" >&2
  exit 1
fi
unknown_output="$(run_designmd_lint "$tmp_unknown_h2")"
unknown_status=$?
if [[ $unknown_status -ne 0 ]]; then
  echo "$unknown_output" >&2
  echo "baseline DESIGN.md + unknown H2 lint failed" >&2
  exit 1
fi
require_warning_count unknown_warning_count "unknown H2 variant" "$unknown_output"
if [[ "$unknown_warning_count" -ne 0 ]]; then
  echo "$unknown_output" >&2
  echo "expected no warnings after adding an unknown H2 section" >&2
  exit 1
fi

duplicate_h2_variants=(
  "## Overview"
  "  ## Overview"
  "## Overview ##"
)
blocked_duplicate_count=0

for duplicate_heading in "${duplicate_h2_variants[@]}"; do
  duplicate_variant_file="$tmp_dir/design_duplicate_overview_$(echo "${duplicate_heading// /_}" | tr -cd '[:alnum:]_').md"
  cp "$design_md_path" "$duplicate_variant_file"
  printf '\n%s\n' "$duplicate_heading" >> "$duplicate_variant_file"

  duplicate_output="$(run_designmd_lint "$duplicate_variant_file")"
  duplicate_status=$?
  if [[ $duplicate_status -ne 0 ]]; then
    echo "$duplicate_output" >&2
    echo "duplicate synthetic H2 lint failed for: $duplicate_heading" >&2
    exit 1
  fi
  require_warning_count duplicate_warning_count "duplicate H2 variant: $duplicate_heading" "$duplicate_output"
  if [[ "$duplicate_warning_count" -lt 1 ]]; then
    echo "$duplicate_output" >&2
    echo "duplicate synthetic H2 did not produce warning findings for: $duplicate_heading" >&2
    exit 1
  fi

  if ! guard_duplicate_h2 "$duplicate_variant_file"; then
    blocked_duplicate_count=$((blocked_duplicate_count + 1))
    continue
  fi

  echo "synthetic duplicate H2 was not blocked for: $duplicate_heading" >&2
  exit 1
done

if [[ $blocked_duplicate_count -ne "${#duplicate_h2_variants[@]}" ]]; then
  echo "some synthetic duplicate H2 variants did not trigger duplicate H2 guard" >&2
  exit 1
fi

echo "synthetic duplicate H2 variants were rejected by hard-blocking duplicate H2 guard" >&2

completeness_checker=(python3 skills/forgeway/tooling/frontend/specification/scripts/validate-design-md-completeness.py)
source_artifact="tests/frontend/fixtures/design-md-completeness/source-evidence.txt"
source_hash="$(shasum -a 256 "$source_artifact" | awk '{print $1}')"
complete_fixture="tests/frontend/fixtures/design-md-completeness/complete.md"
prose_fixture="tests/frontend/fixtures/design-md-completeness/prose-only.md"

"${completeness_checker[@]}" "$complete_fixture" \
  --stage candidate \
  --shared-components present \
  --source-ref selected-source:contract-fixture \
  --source-artifact "$source_artifact" \
  --source-sha256 "$source_hash" \
  --source-status approved >/dev/null

prose_lint_output="$(run_designmd_lint "$prose_fixture")"
prose_lint_status=$?
if [[ $prose_lint_status -ne 0 ]]; then
  echo "$prose_lint_output" >&2
  echo "prose-only regression fixture must remain officially format-valid" >&2
  exit 1
fi
if "${completeness_checker[@]}" "$prose_fixture" \
  --stage candidate \
  --shared-components present \
  --source-ref selected-source:contract-fixture \
  --source-artifact "$source_artifact" \
  --source-sha256 "$source_hash" \
  --source-status approved >/dev/null; then
  echo "official lint success was incorrectly promoted to shared-authority completeness" >&2
  exit 1
fi

if "${completeness_checker[@]}" "$design_md_path" \
  --stage candidate \
  --shared-components unknown \
  --source-ref selected-source:template \
  --source-artifact "$source_artifact" \
  --source-sha256 "$source_hash" \
  --source-status approved >/dev/null; then
  echo "unfilled DESIGN.md starter must not be ready for approval" >&2
  exit 1
fi

diff_output="$(run_designmd_command diff "$design_md_path" "$design_md_path" --format json)"
if ! echo "$diff_output" | grep -qE '\"regression\"[[:space:]]*:[[:space:]]*false'; then
  echo "designmd diff did not report regression false for identical files" >&2
  echo "$diff_output" >&2
  exit 1
fi

echo "design md contract regression checks passed"
