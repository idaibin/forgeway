# 前端规范与实现

按任务选择入口。表中名称用于路由，两个流程都随 Forgeway 分发。只读咨询、规范写入和源码写入分别核对授权。

| 目标 | 按需读取 | 范围 |
| --- | --- | --- |
| 候选方向、设计稿、页面合同、共享视觉规范、就绪判断 | [UI 规范](specification/README.md) · `ui-spec` · `ui.contract.specify` | 仅规范产物。候选方案保持未批准，不能代替选定设计或批准产品行为。 |
| 前端改动、框架适配、组件复用、Playwright 用例编写、无需修改的确认 | [前端实现](implementation/README.md) · `dev-frontend` · `frontend.source.implement` | 仅授权源码与检查。无须修改时指明文件、符号、合同及对应证据。 |
| 选择并执行项目已有用例 | [前端回归](../frontend.md) | 依据变更和实际调用方选例，保留未覆盖项。 |

普通小改动沿用[项目现有依据](../../standards/ui.md)，不强制新建规范或补跑正式流程。已采用正式阶段时才核对 [UI 阶段](../../workflows/04-ui-specification.md)和[实现阶段](../../workflows/07-implementation.md)的相应条件。只有用户要求生成预览时，才转交获准的生成能力。Google 格式和额外完整性策略分别按项目选择启用。

有设计还原要求时共用[视觉证据协议](../operations/browser/references/frontend-visual-evidence.md)。[应用操作](../operations/README.md)负责采集，遵守锁屏可续跑、后台、不抢焦点的要求。审计、变更审查与 Git 交付按[仓库任务](../repository/README.md)分别执行。切换职责不扩大授权，纯静态核对不运行测试。
