# {{PROJECT_OR_APP}} UI Components Adoption

This record declares project-specific adoption of the Forgeway UI Components and Design Tokens Standard. Replace every placeholder with current source evidence, an explicit decision, or `Not verified`.

## Basis and owners

- Repository/component basis:
- UI implementation owner:
- Shared visual authority (`DESIGN.md` or project equivalent):
- Feature UI contract locations:

## Project-owned UI boundary

- UI owner root:
- Stable public imports:
- Controlled component admission rule:
- Actual business pages/render sources (all applicable runtime ends):
- Shared layout, module, control, Icon and Text public entrypoints:
- Declared slots allowing necessary non-interactive structure; native implementation nodes remain inside shared owners:
- Global style/variant and typography role owner:
- Component retirement rule:

## Third-party dependency policy

- Restricted UI packages or import patterns:
- Allowed adapter roots:
- Separately governed dependency categories such as icons, charts, maps or editors:
- Deep-import policy:

## Controlled escape hatches

Only inside a shared implementation or its adapter, record the exact consumer path, dependency/import, owner, reason, review condition, and expiry or retirement decision. Never exempt a business page, feature renderer or historical raw markup. Write `none` when no exception exists.

## Components documentation and optional Registry

- Human component contract path:
- Structured Registry: `applicable | not-applicable`
- Registry source path and format when applicable:
- Named owner and producer:
- Non-LLM consumer:
- Semantic version:
- Executable validator:
- Drift policy:
- Retirement rule:
- Source and public-import coverage rule:

Do not copy complete Props, slots or events here. Current source and types remain their authority.

## Optional Design Token pipeline

- Status: `applicable | not-applicable`
- Logical layers: `Primitive -> Semantic -> optional Component`
- Token source and actual supported format/subset:
- Builder and generated outputs:
- Third-party theme adapters:
- Token usage gate:
- Generated drift check:
- Cross-project package decision and real consumers:

Do not claim complete compatibility with an external token specification or builder until the declared pipeline has run successfully on this basis.

## Validation commands and evidence

- Mandatory project-wide command, existing check/CI binding and tested nonzero exit:
- Inventory and enumerated/covered/unresolved counts by app, render entry and parser (including TSX/native platform templates where used):
- Same gate's legal real-slot/native implementation cases and failing raw-node, false-slot, nested-control, text/style bypass cases:
- Native static results versus affected runtime evidence and unverified gaps:
- Component Registry validation:
- Restricted-import validation:
- Token syntax/build/generated-drift/usage validation:
- Type/lint/test/build validation:
- Browser or desktop runtime evidence:
- Evidence integrity (basis, artifact hashes, overwrite policy):
- Critical runtime assertions and contract-owned tolerances:
- Whole-image similarity metrics: `diagnostic only | not used`
- Current `Not verified` boundaries:

## Adoption verdict

- Status: `Ready | Partial | Not Ready`
- Owner decision reference:
- Open conflicts and stale records:
