# Standards

## 按任务选读

- 前端按[改动选例与执行](../tooling/frontend.md)引用[通用用例](frontend-cases.md)，先读[组件复用红线](./ui-components-and-tokens.md#component-reuse-red-lines)，再查受影响的交互、反馈、样式或性能规范。
- 后端：读[代码与服务边界](./code-design.md)、按[后端定点验收](./code-design.md#backend-verification)选例；语言细节只选项目对应 profile。
- SQL、事务和迁移：按[通用 SQL 验收](./interfaces-and-data.md#sql-verification)选例，区分目标引擎与替身。
- SQLite 性能：按 [SQLite 数据库设计](./sqlite-design.md)审查写入、查询和回退，按 [SQLite 查询与迁移性能](./system-benchmarks.md#sqlite-查询与迁移性能)做接口对照和容量验收。
- 接口、PRD、UI：分别维护[线上契约](./interfaces-and-data.md#openapi-wire-contract)、[产品规则](./product-and-requirements.md)、[视觉与交互](./ui.md)，不互相复制。
- 生产故障、行为等价重构、新应用：分别执行[生产故障修复](./tasks-and-implementation.md#production-incident-repair)、[行为等价重构](./tasks-and-implementation.md#behavior-preserving-refactoring)、[新应用方案](./tasks-and-implementation.md#new-application-planning)。
- 补测试、代码审查：分别执行[失败场景测试](./evidence.md#failure-focused-test-design)和[审查步骤](../workflows/09-review.md#procedure)。
- 测试与浏览器：按[测试执行](./evidence.md#native-test-execution)和[后台验收](./evidence.md#browser-testing-without-foreground-interruption)取证。
- 项目 `AGENTS.md`：只下发[短规则](../templates/project-agents-rules.md)，按[项目更新](./project-capabilities.md#project-agentsmd)处理。
- Android 模拟器：按[全量页面对照与缺陷复验](./evidence.md#android-emulator-comparison-and-defect-retest)执行。

## 专项参考

- [工作流 Stage Contract](./workflow-stages.md)
- [Project Standards and Capability Dependencies](./project-capabilities.md)
- [Workspace Bootstrap v1](./workspace-bootstrap.md)
- [Project Collaboration and Personal Profile v1](./project-collaboration.md)
- [产品和需求](./product-and-requirements.md)
- [业务场景与复用](./business-scenarios.md)
- [追踪与 Artifact](./traceability.md)
- [接口与数据](./interfaces-and-data.md)
- [Default HTTP API Profile v1](./default-http-api-profile.v1.json)
- [UI](./ui.md)
- [前端性能验证](./frontend-performance-verification.md)
- [Frontend CSS and Markup](./frontend-css.md)
- [UI Components and Design Tokens](./ui-components-and-tokens.md)
- [任务和实现](./tasks-and-implementation.md)
- [变更管理](./change-management.md)
- [系统基准测试](./system-benchmarks.md)
- [SQLite 数据库设计](./sqlite-design.md)
- [AI E2E](./ai-e2e.md)
- [维护](./maintenance.md)
- [不可达代码清理](./dead-code-cleanup.md)
- [证据与完成定义](./evidence.md)
- [安全与隐私](./security-and-privacy.md)
- [Code Design 与基础检查清单](./code-design.md#foundation-checklist)
- [Vue profile](./profiles/vue.md)
- [React profile](./profiles/react.md)
- [Node.js profile](./profiles/node.md)
- [Java profile](./profiles/java-fullstack.md)
- [Rust profile](./profiles/rust-fullstack.md)

`MUST` 是体系合规要求，`SHOULD` 允许有记录的例外，`MAY` 是可选能力。Workflow 只按 Stage Contract 排序并应用这些规范，不得建立第二套规则。

采用时先读[规则适用性与验证分层](project-capabilities.md#rule-applicability-and-verification)：
基础原则适用于所有项目，领域规则按当前切片启用；确定性检查与人工/AI 验收分别提供
各自能证明的证据。Handbook 解释、项目原生工具执行、CLI 按需检查，均引用原 owner。

Workspace 按显式 project type/per-app stack 消费共用业务场景/安全/代码设计与对应 profile；
映射由 `tooling/workspace.mjs` 唯一维护，CLI 合同见 Workspace Bootstrap。
已有项目保留原生选型与规范，profile 不是自动迁移或框架脚手架。
