# Forgeway Product Foundation

## Product definition

Forgeway 是一份研发入口、按需规则和本地 CLI。当前 AI 读取项目事实和本次授权，直接开发、测试、审查或交付。不发现、安装或调用外部 Skills，不要求任务账或完整阶段。PRD、接口、设计、实现和验收仍由原项目权威定义；证据不足的结论保持 `Not verified`。

历史 Platform Spec、PDS 和 AEF 不是当前依赖。已有阶段、回执和运行记录可以按需核查，不作为日常前置。

## 用户入口和交付方向

用户可以用两种入口启动同一个 Forgeway 产品：

- **新项目入口**：给出产品想法、目标和可用的空目录。Forgeway 固定范围和 owner，建立缺失的产品、需求、设计、领域、数据、接口、架构和测试资产，并在进入实现前请求必要确认。
- **现有项目入口**：给出已有仓库或目标目录。Forgeway 先固定 basis，发现并引用项目已有的产品文档、源码、迁移、原生接口、设计、测试和运行证据，再区分已存在、需扩展、缺失和不适用的资产，识别 Gap 和需要用户决定的冲突。

项目约定或用户明确请求可启用 Forgeway，见[激活](../standards/project-capabilities.md#activation)。单项任务不强制完整流程，启用不增加授权。

两条入口都可以沿两个方向推进：

- **自顶向下**：已确认的产品意图 → Requirement → 领域/数据/接口/UI/架构引用 → Task → 实现 → 验证 → 审查 → Evidence → 交付。
- **自底向上**：固定项目 basis → 发现项目资产和实现事实 → 与已有产品意图对照 → 标记 Gap、推断或待决策 → 用户确认 → 补齐或修正产品/需求资产 → Task、实现、验证、审查和交付。

代码、迁移或测试只能证明实现及验证事实，不能在没有确认的情况下自动成为产品意图。自底向上发现的结论必须保留来源和证据等级；缺失、冲突或无法复查的内容保持 `Not verified`，不得静默补全。

## 用户体验与内部能力

Forgeway 自有 CLI 也提供构建产物打包与安装入口：Skill 安装时将 `forgeway` 命令指向已安装运行包，显式构建成功后才可调用 `pack create`。见 [Pack and Skill CLI Installation](./features/REQ-FORGEWAY-003-pack-and-cli-install.md)。

Forgeway 自有 CLI 可提供边界明确的机器能力。浏览器定步录制由调用方先固定流程、目标和权限，CLI 在单次运行中执行并核对 MP4；它不取得目标项目的页面或视觉权威。具体行为见 [Deterministic Browser Recording](./features/REQ-FORGEWAY-002-browser-recording.md)。

Forgeway 内置真实页面 Mock 验证能力：按项目、环境和场景补齐缺失数据，显式保留可用的真实只读接口，并可启动、保留独立本地浏览器。目标项目继续拥有页面模块和业务样例，Mock、真实接口与页面消费分别验收。见 [Browser Mock Verification](./features/REQ-FORGEWAY-005-browser-mock.md)。

Forgeway 也可对已有构建产物执行离线检查，记录文件哈希、可观察架构与 ZIP/TAR 成员和路径安全结果；检查结论只覆盖传入产物。具体行为见 [Artifact Inspection](./features/REQ-FORGEWAY-004-artifact-inspection.md)。

用户只需要向 Forgeway 提供项目或目标，查看已发现的事实和缺口，确认产品决策，授权范围内的变更，并审阅结果与证据。Forgeway 应明确当前可执行的下一步、所需输入、影响范围，以及受阻动作的原因和恢复条件。

直接使用宿主和项目原生工具。工具缺失只影响依赖它的动作，不要求寻找、安装或转派外部 Skills；已授权且独立的工作继续进行。

## Forgeway 负责什么，项目负责什么

Forgeway 负责一条完整的项目感知交付链：

- 固定项目 basis，发现项目组成、已有资产、owner 和适用范围；
- 创建、扩展、引用和维护缺失的项目资产，并把 Gap、冲突和推断显式化；
- 组织产品、UX/UI、领域、数据、接口、架构、测试、实现、验证、审查、Evidence 和交付；
- 为每次 handoff 约束输入 Artifact、能力边界、确认、权限、结果和恢复信息；
- 只在证据满足相应 gate 时推进结论，不把源码、构建或静态检查误报为运行或生产事实。

目标项目继续拥有自己的产品事实、业务规则、领域模型、源码、数据库迁移、原生 API/事件定义、UI 设计权威、配置、测试和运行真相。Forgeway 优先发现并引用这些原生权威，不复制其正文或建立平行 DTO、Schema、设计系统或业务模型。缺失资产可以在得到对应 owner 授权后创建在目标项目认可的位置；Forgeway 不强制统一的 `forgeway/` 或 `.forgeway/` 文档目录，运行期状态与正式项目资产分开处理。

## 事实、意图和决定的分类

| 分类 | 定义与来源 | 处理规则 |
| --- | --- | --- |
| **Implementation fact**（实现事实） | 在固定 basis 上由源码、迁移、原生接口、测试、命令或已授权运行检查直接观察到的事实。 | 保留来源、命令和 evidence；它描述当前实现，不自动改变产品目标。 |
| **Product intent**（产品意图） | 由产品 owner 明确确认，或由目标项目已有产品权威明确表达的用户行为、范围、规则和验收。 | 作为 Requirement 和后续交付判断的产品事实；与实现不一致时登记 Gap 或 Change。 |
| **Inference**（推断） | Forgeway 根据实现事实、现有资产或上下文提出的可能解释、补全或建议。 | 必须标为推断并说明依据；不能冒充已确认意图，也不能直接授权变更或交付。 |
| **Decision required**（待决策） | 会影响行为、范围、权限、数据、失败语义、兼容性或验收，但尚未由有权 owner 选择的事项。 | 停止受影响阶段，向用户列出选项、影响和所需 owner；未确认前不得进入相应实现或交付 gate。 |

权威冲突不通过复制、兼容层或静默改写来解决。目标项目的原生权威、Forgeway 交付合同和外部审查建议必须分别保留；无法判定的关系进入 Gap 或 `change-required`。

## 确认、验证和交付门禁

Forgeway 的门禁是用户和系统都可识别的产品边界：

- **Basis/authority gate**：在开始推断或修改前固定目标身份、basis、范围、owner 和既有 dirty 状态。basis 漂移或权威冲突时停止并返回 `basis-conflict`。
- **Product confirmation gate**：产品行为、范围、规则或验收仍含有未确认的推断时停止并返回 `product-confirmation-required`。
- **Scope gate**：源码和测试只在本次授权及已确认的项目意图内修改；项目明确采用正式 Task 时按该门禁。
- **Verification gate**：自动化、Artifact、运行时和审查证据分层记录。证据缺失或环境未实际执行时保持 `Not verified`，不能以计划、静态文本或模型判断代替。
- **Delivery gate**：commit、merge、push、发布、部署或远端改名必须有独立的交付授权；没有授权时返回 `delivery-authorization-required`，验证通过不等于已交付。
- **Environment gate**：浏览器、登录、数据库、Provider 或生产环境不可用或未授权时返回 `environment-blocked`，不扩大权限、不自动换能力、不重试到改变边界。

普通任务只保留基线、决定和实际证据；项目明确采用结构化交付时才写入既有记录。门禁只约束依赖它的结论和动作；失败先在授权范围内诊断、修复并复验受影响部分，仍无法闭合时进入 Gap 或 Change，同时继续独立且已授权的工作。任何未验证项都不能被最终结论隐藏。

## 产品完成标准与边界

Forgeway 的一个交付结果只有在以下条件同时满足时才可标记为完成：

- 从新项目意图或现有项目仓库均可进入同一条生命周期，不要求先准备 Platform Spec、PDS 或 AEF；
- 项目原生权威被发现、引用并保持唯一 owner，未因 Forgeway 的便利而复制成第二套事实；
- 产品意图、实现事实、推断和待决策事项可区分，必要确认已经记录；
- 至少完成适用的实现、验证、审查和证据门禁，未执行的浏览器、部署或生产状态仍为 `Not verified`；
- 结果可以依据固定 basis 和持久 Artifacts 恢复，不依赖同一个模型的隐式记忆。

Forgeway 不拥有目标项目业务代码、数据库、原生接口、UI 设计、凭据、部署平台或生产发布；不维护固定 Skill catalog，不绑定某个项目、语言、模型、Provider、CLI 或安装方式，也不以自动修复、自动批准或隐式 fallback 代替用户和项目 owner 的决定。
