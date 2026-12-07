---
name: forgeway
description: 按项目规范直接开发、测试、审查和交付。用于采用 Forgeway 的项目、明确请求 Forgeway 的研发任务，或独立的项目接口 Mock。无需安装或调用其他 Skills。
---

# Forgeway

按任务选用宿主已有且获准的能力和项目原生命令。规范约束结果、授权和证据，不指定工具；默认路线不可用时，主动改用满足同一要求的已授权路线。不依赖或自动安装外部 Skills；宿主能力仍按其原生说明使用。不要求 Skill 目录、能力注册、任务账本或全套交付流程。旧工作流记录和兼容工具只在用户明确要求核查或恢复该记录时使用；其输出不授权执行。

## 读项目 → 做本次任务 → 验证

1. 定目标、范围和基线。读当前项目及子目录生效的 `AGENTS.md`、相关源码、实际调用方和项目命令；有 Git 时确认根、分支、提交及未提交改动。保留现有修改。只读任务不改文件、Git 或宿主状态，不运行会改状态的命令。
2. 在授权范围内直接做。小改动只读相关规则和代码，不补无关文档、表格或任务。项目的 PRD 决定业务，接口事实在原生契约，设计和组件在项目原处；冲突只停受影响工作，不猜需求。初始化或补规范，按[项目 AGENTS.md](standards/project-capabilities.md#project-agentsmd)；不覆盖已有目录或规则。
3. 先按[增量复验](standards/evidence.md#incremental-verification-and-stopping)复用适用证据，再跑必要的原生检查。跨模块、多轮或交接任务按[主线推进](standards/evidence.md#long-running-task-focus)收口。必要时看[测试与审查意图](standards/evidence.md#test-and-review-intent)、[项目测试归属](standards/evidence.md#project-test-asset-ownership)与[验收覆盖](standards/evidence.md#functional-acceptance-inventory)。根据真实场景核对成功、失败、空态和边界，不为跑绿改验收。区分源码、测试、浏览器、打包、安装、加载、部署；证据缺失就明确未验。只汇报改动、实际检查和剩余风险。

## 按需规则

按本次改动查[研发规范索引](standards/README.md#按任务选读)：前端、后端、接口、PRD、UI、测试、浏览器。不复读无关条款。规范源在本包；项目 `AGENTS.md` 只用短规则和项目自己的约定。明确要求独立审查、准确尺寸或正式设计验收时，按相应证据门槛，不把静态检查当运行验证。

## 审查与交付

- 审查固定改动和证据，定位可达问题，按[审查流程](workflows/09-review.md#procedure)给结论；对提交资格、禁用、提前返回或共享写入状态读[状态与操作规则](standards/business-scenarios.md#state-and-action-rules)，对异常读[已确认反馈](standards/ui-components-and-tokens.md#accepted-product-feedback)，两者适用就都读。异常直显、前端替服务端决定资格等可达违规不能因为测试绿而放行。
- 要求独立审查时，仅使用宿主已有且获准的独立只读审查方式；没有就标未做独审，不让实现者自批。提交、推送、合并、部署各按实际授权执行；有交付要求才核目标和产物读回。

## 需要时才用工具

- CLI 从实际加载的本包定位：在目标项目目录执行 `node "<loaded-skill-root>/tooling/forgeway.mjs" <arguments>`，不要误用另一份同名安装。[工具入口](tooling/README.md)。
- 明确需要项目 Mock、录制或产物检查才调本包工具。Mock 在项目认定的隔离测试区，保留代码写入边界，区分页面结果与真实接口证据；用例适用时核依赖查询和刷新读回。打包不是构建或发布。
- Forgeway 本体的更新走[维护](workflows/maintenance.md)，已结束批次的复盘走[事后复盘](workflows/post-task-retrospective.md)。普通改动不新增调度、角色、交接表或归档。
