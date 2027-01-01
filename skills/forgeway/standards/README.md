# Standards

## 按任务选读

以下是常用切片的**入口**，不是完整性证明。先用项目合同、受影响的调用方和验收目标确定切片，不凭文件名猜技术栈。跨域时取并集并去重；遇到新的数据边界、运行端或验收要求，再补相应条款。范围不明先查项目；必要条款缺失记缺口，不能以相近规则代替。索引以外的任务继续按下方专项参考选读。

| 切片 | 何时读 | 原文章节 |
| --- | --- | --- |
| `ui-layout` | 改对齐、间距或盒模型；保留组件复用与视觉验收要求 | [平台默认值](./ui.md#平台默认值)、[组件复用](./ui-components-and-tokens.md#component-reuse-red-lines)、[视觉合同](./frontend-css.md#contract-before-correction)、[布局归属](./frontend-css.md#layout-and-box-ownership)、[视觉验收](./frontend-css.md#verification) |
| `ui-component` | 新增、接入或更换公共控件 | [平台默认值](./ui.md#平台默认值)、[组件复用](./ui-components-and-tokens.md#component-reuse-red-lines)、[适配与消费者](./ui-components-and-tokens.md#adapter-replacement-and-consumer-preservation) |
| `ui-feedback` | 异常提示、状态反馈或操作文案变化 | [平台默认值](./ui.md#平台默认值)、[已确认反馈](./ui-components-and-tokens.md#accepted-product-feedback)、[交互边界](./ui-components-and-tokens.md#text-and-interaction-boundaries) |
| `ui-performance` | 需验证前端性能；从固定实验条件进入相关指标 | [固定实验](./frontend-performance-verification.md#freeze-the-experiment) |
| `ui-regression` | 范围涉及前端回归时，再由现有选例入口选 BASE 及受影响的用例，不展开整本通用用例 | [回归范围](../tooling/frontend.md#回归范围)、[选例与执行](../tooling/frontend.md#选例与执行) |
| `service` | 后端服务逻辑或边界变化 | [服务边界](./code-design.md#service-and-code-boundaries)、[定点验收](./code-design.md#backend-verification) |
| `api` | 改动线上请求、响应或跨端消费契约 | [契约](./interfaces-and-data.md#openapi-wire-contract)、[验证状态](./interfaces-and-data.md#contract-state-and-verification) |
| `sql` | 查询、事务或迁移 | [通用 SQL 验收](./interfaces-and-data.md#sql-verification) |
| `rust` | 受影响实现是 Rust，涉及语言细节 | [Rust profile](./profiles/rust-fullstack.md) |
| `java` | 受影响实现是 Java，涉及语言细节 | [Java profile](./profiles/java-fullstack.md) |
| `node` | 受影响实现是 Node.js，涉及语言细节 | [Node.js profile](./profiles/node.md) |

可直接按链接读；需要一次取出已选正文时，在本包目录运行 `node tooling/read-rules.mjs ui-layout` 或 `node tooling/read-rules.mjs ui-feedback service rust api`。不传切片仅列出入口；未知切片或坏链接报错，不输出残缺正文。此入口只读本包，不发现技术栈、不读项目、不执行验收，也不展开正文中的所有链接。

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
- [前端通用用例](./frontend-cases.md)（按既有选例入口返回的编号选读）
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

`MUST` 是体系合规要求，`SHOULD` 允许有记录的例外，`MAY` 是可选能力。Workflow 只按 Stage Contract 排序并应用这些规范，不得建立第二套规则。

采用时先读[规则适用性与验证分层](project-capabilities.md#rule-applicability-and-verification)：
基础原则适用于所有项目，领域规则按当前切片启用；确定性检查与人工/AI 验收分别提供
各自能证明的证据。Handbook 解释、项目原生工具执行、CLI 按需检查，均引用原 owner。

Workspace 按显式 project type/per-app stack 消费共用业务场景/安全/代码设计与对应 profile；
映射由 `tooling/workspace.mjs` 唯一维护，CLI 合同见 Workspace Bootstrap。
已有项目保留原生选型与规范，profile 不是自动迁移或框架脚手架。
