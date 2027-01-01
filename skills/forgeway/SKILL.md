---
name: forgeway
description: 按项目规范直接开发、测试、审查和交付。用于采用 Forgeway 的项目、明确请求 Forgeway 的研发任务，或独立的项目接口 Mock。可独立编写 UI 规范、还原设计稿、实现前端页面与组件、编写 Playwright 用例。可独立审计前端、Java、Rust 存量代码，审查工作区、提交或 PR，执行已授权的 Git 交付。也可独立操作和验证浏览器页面、桌面客户端、手机真机与模拟器（Android、iOS、HarmonyOS）。无需安装或调用其他 Skills。
---

# Forgeway

UI 规范和前端开发按[前端任务](tooling/frontend/README.md)选读。所有项目沿用[正式界面文案和反馈](standards/ui-components-and-tokens.md#accepted-product-feedback)，不得擅加文案或提示。测试只替换数据，界面不增加说明。独立任务保留原有范围和权限，不要求完整项目流程。

操作应用先读[后台操作与分流](tooling/operations/README.md)，按验证目标只加载所需流程。独立操作无需进入研发检查。

批量操作或委派按[能力与成本选择](standards/tasks-and-implementation.md#capability-and-authority)执行；长任务或大量输入输出按[上下文与续办](standards/evidence.md#long-running-task-focus)收敛，其余单次简单操作不额外加载。

按任务选用宿主已有且获准的能力和项目原生命令。规范约束结果、授权和证据，不指定工具；默认路线不可用时，主动改用满足同一要求的已授权路线。不依赖或自动安装外部 Skills；宿主能力仍按其原生说明使用。不要求 Skill 目录、能力注册、任务账本或全套交付流程。旧工作流记录和兼容工具只在用户明确要求核查或恢复该记录时使用；其输出不授权执行。

## 每次研发任务的执行检查

开发与审查都必须遵守[最简实现](standards/code-design.md#service-and-code-boundaries)。业务和代码逻辑只保留必要步骤，禁止过度封装、擅加兜底和假设分支。前端页面与业务组件必须遵守[🔴 前端研发铁律（红线）](standards/ui-components-and-tokens.md#component-reuse-red-lines)，核对默认样式和公开参数。参数不支持时标注“待用户确认”，不得自行改样式。

1. **开工核对。** 从原请求固定目标、验收条件和不可改项。续办先读原任务与证据。核对实际路径生效的 `AGENTS.md`、实现与调用方，有 Git 时核对根目录、工作树、分支、提交及暂存、未暂存和未跟踪改动。只读任务不改文件、Git 或宿主状态。
2. **运行前核对。** 首次写入、切换对象及每项[交付动作](standards/evidence.md#delivery-readiness-and-recovery)前，将实际目标和影响逐项对回用户授权。提问、计划和上一步成功不授予下一步权限。提交、推送、合并和部署分别核权。依项目合同[复用环境和产物](standards/evidence.md#reuse-one-build-project)，先定[输出位置、限额和替换方式](standards/evidence.md#evidence-volume-and-retention)。补项目规范沿用[项目 AGENTS.md](standards/project-capabilities.md#project-agentsmd)。
3. **收尾回读。** 日常修改按影响范围[增量验证](standards/evidence.md#incremental-verification-and-stopping)，正式发版前对候选版本做全量回归，已有有效结果直接复用。修复先复验[原失败操作](standards/evidence.md#reported-defect-closure)及相邻反例。按[实际证据](standards/evidence.md)分层说明结果和缺口，核对输出与替换项。按原目标[接续](standards/tasks-and-implementation.md#task-continuity)其余可做项，交回或受阻只更新相应验收项。

## 按需规则

Forgeway 定义研发规范、验收判据和证据校验，不替代执行工具。由 AI 按任务授权选择已有宿主能力或项目原生命令并回读结果；不强制项目接入 AI、Forgeway 或指定浏览器。仓库保留的执行命令是显式调用的兼容工具，不是默认流程，也不授予额外权限。

纯静态审查不跑测试。前端回归按[影响范围](tooling/frontend.md#回归范围)核对调用方和关键用例，可用 `frontend plan` 预览。零匹配或漏登记时，按相同范围定向运行[原生检查](standards/evidence.md#native-test-execution)，逐端列出缺口。

按已确认的改动、调用方和交付物查[研发规范索引](standards/README.md#按任务选读)，先看触发条件，再读命中的原文章节。跨域取并集；发现新调用方时只补新命中项。范围未明先查项目，不将全目录塞入上下文。规范源在本包；项目 `AGENTS.md` 只用短规则和项目自己的约定。明确要求独立审查、准确尺寸或正式设计验收时，按相应证据门槛，不把静态检查当运行验证。

## 审查与交付

按[仓库任务](tooling/repository/README.md)区分存量审计、变更审查和 Git 交付。只要求审计、审查或询问可行性时保持只读。

- 构建、诊断和装机复验先按[构建项目复用](standards/evidence.md#reuse-one-build-project)核对原项目及 Git 分支或 worktree。同一应用的各轮构建禁止复制或重复注册项目。
- 默认[增量审查](standards/evidence.md#test-and-review-intent)，固定改动和证据，定位可达问题，按[审查流程](workflows/09-review.md#procedure)给结论；对提交资格、禁用、提前返回或共享写入状态读[状态与操作规则](standards/business-scenarios.md#state-and-action-rules)，对界面文案和反馈读[已确认反馈](standards/ui-components-and-tokens.md#accepted-product-feedback)，两者适用就都读。异常直显、前端替服务端决定资格等可达违规不能因为测试绿而放行。
- 疑难问题一次有效尝试后没有新假设、或两次仍未解决时，停止重复，改换方法取证。符合条件按需使用[独立反证](workflows/09-review.md#independent-challenge-redblue)。要求独立审查时，仅使用宿主已有且获准的独立只读方式，缺失则标未做独审，不让实现者自批。

## 需要时才用工具

- CLI 从实际加载的本包定位：在目标项目目录执行 `node "<loaded-skill-root>/tooling/forgeway.mjs" <arguments>`，不要误用另一份同名安装。[工具入口](tooling/README.md)。
- Mock、录制与产物检查按需调用。Mock 在项目认定的隔离测试区，区分页面与真实接口证据，标明合成或来源未确认的响应，按需核依赖查询和刷新读回。打包不是构建或发布。
- Forgeway 本体的更新走[维护](workflows/maintenance.md)，已结束批次的复盘走[事后复盘](workflows/post-task-retrospective.md)。普通改动不新增调度、角色、交接表或归档。
