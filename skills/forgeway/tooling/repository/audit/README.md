# Repository Audit

## Entry Gate

Audit declared existing path scope only. Require a language/profile and evidence basis;
do not turn broad exploration into a change-basis review, source fix, or runtime claim.

## Route Map

| Request condition | Read | Result |
| --- | --- | --- |
| Any audit route | [rule priority](references/rule-priority.md) | Resolved evidence authority |
| Frontend baseline | [frontend profile](references/frontend-profile.md) and [frontend checklist](references/frontend-review-checklist.md) | Selected frontend concerns |
| Frontend architecture, state/data, or component ownership applies | [architecture](references/frontend-architecture-and-ownership.md), [state/data](references/frontend-state-data-and-forms.md), and/or [components](references/frontend-component-system.md) | Concern-specific findings |
| Frontend styling, CSS, layout, or design-system concern applies | [styling systems](references/frontend-styling-systems.md), [style/layout](references/frontend-styling-and-layout.md), [CSS](../shared/frontend-css-governance.md), and/or [layout governance](references/frontend-layout-governance.md) | Concern-specific findings |
| Frontend framework, build, accessibility/performance, desktop, or anti-pattern concern applies | [framework](references/frontend-framework-profiles.md), [build](references/frontend-build-tooling.md), [accessibility/performance](references/frontend-accessibility-and-performance.md), [desktop](references/frontend-desktop-tauri.md), and/or [anti-patterns](references/frontend-anti-patterns.md) | Concern-specific findings |
| Frontend selected-source, visual, or DESIGN authority applies | [visual evidence](../../operations/browser/references/frontend-visual-evidence.md), [DESIGN compliance](references/frontend-design-md-compliance.md), [visual direction](references/visual-direction-and-anti-slop.md), and/or [specification authorities](references/specification-authorities.md) | Qualified visual findings/gaps |
| Frontend protocol concern applies | [frontend protocol contracts](references/frontend-protocol-contracts.md) | Qualified contract findings |
| Java audit | [Java profile](references/java-profile.md) and applicable [checklist](references/java-checklist.md) sections | Java baseline |
| Java engineering depth | [Java engineering](references/java-engineering.md) only for the named concern | Qualified Java finding |
| Java protocol concern applies | [Java protocol contracts](references/java-protocol-contracts.md) | Qualified contract findings |
| Rust audit | [Rust profile](references/rust-profile.md) and applicable [checklist](references/rust-review-checklist.md) sections | Rust baseline |
| Rust concern requires depth | Select by concern: [lifecycle](references/rust-project-baseline-and-lifecycle.md), [architecture](references/rust-architecture-and-modules.md), [ownership](references/rust-ownership-and-resources.md), [errors/API](references/rust-errors-and-api-design.md), [async](references/rust-async-and-concurrency.md), or [memory](references/rust-memory.md) | Concern-specific findings |
| Rust unsafe/security, web/desktop, SQLite, performance, testing, or anti-pattern concern applies | [unsafe/security](references/rust-unsafe-and-security.md), [web/desktop](references/rust-web-and-desktop-boundaries.md), [SQLite](references/rust-sqlite.md), [performance](references/rust-performance.md), [testing](references/rust-testing-and-quality.md), and/or [anti-patterns](references/rust-anti-patterns.md) | Concern-specific findings |
| Rust agent-runtime concern applies | [agent runtime](references/rust-agent-runtime-profile.md) | Runtime-boundary findings/gaps |
| Cross-profile quality, OpenAPI, grounding, or design concern applies | [codebase design](../shared/codebase-design.md), [code quality](../shared/code-quality.md), [OpenAPI governance](../shared/openapi-contract-governance.md), and/or [project grounding](../shared/project-grounding.md) | Cross-boundary findings/gaps |

Start with rule priority and the named language baseline. Load detail only for a relevant concern. Distinguish inspected paths, samples and omissions. Report the profile, scope, basis, evidence, reachable findings, exclusions and unverified claims using the [common criteria](../README.md#findings).
