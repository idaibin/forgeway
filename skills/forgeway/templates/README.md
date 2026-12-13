# Templates

The opt-in [local HTTP integration fixture](./starters/http-demo/README.md) is
materialized only by `forgeway init --starter http-demo`. It is runnable example
source, not a copied standard, a production auth scaffold or an approved Product/UI.

Copy only the templates needed by a real slice. Replace every placeholder with verified facts or `Not verified`; templates never carry approval or pass status.

Use [`project-profile.example.json`](./project-profile.example.json) only as the committed starter for `project-docs/collaboration/profile.example.json`; the adjacent `profile.local.json` is ignored and contains the actual personal selection. The example intentionally contains no selected role. Use [`handoff.md`](./handoff.md), [`verification-report.html`](./verification-report.html) or [`verification-report.md`](./verification-report.md), and [`release-checklist.md`](./release-checklist.md) for actual bounded work; keep run-local instances in the target's ignored evidence area unless its owner adopts a final receipt.

Machine templates emit schema version 1.1 and validate against the matching contract after placeholders are replaced. Product, interface and UI Markdown retain their own authority boundaries. Existing 1.0 instances remain valid but MUST NOT be silently rewritten or default-filled.

Use [`project-capabilities.md`](./project-capabilities.md) only for a project-owned
standards/capability decision gap. Prefer extending existing guidance. It records
required/optional capability contracts, not a mirrored Skills catalog or executable
installation manifest; the host passes the current slice to `capability check`. For a
new governance repository root, record `/apps/` (plural) only when its nested
application collection is actually adopted and the root `.gitignore` ignores
`/apps/`; the outer directory name stays custom and existing project or framework
paths are not migration targets.

Use [`http-api-adoption.md`](./http-api-adoption.md) when adopting the default HTTP
API profile. It records project decisions and evidence references; native OpenAPI or
code-first output remains authoritative and the resolver does not prove runtime auth.

Use [`ui-components-adoption.md`](./ui-components-adoption.md) only when a frontend project adopts a project-owned UI component boundary, third-party adapter policy, Component Registry, or structured token pipeline. It records target-project decisions and commands; it is not a Forgeway-owned schema for the target project's component API.

## HTML verification report

[`verification-report.html`](./verification-report.html) 是页面巡检与视觉回归的单文件阅读样板，可直接用浏览器打开，不依赖服务、框架或 CDN。默认数据和图片为合成演示，整体结论为 `Not verified`；示例中的通过、失败和修复不证明任何实际项目结果。

只替换文件内 `id="report-data"` 的 JSON。列表、统计和图片引用从这一份数据生成，HTML 不采集、保存或删除证据，不替项目作 gate 判定。已有验收记录继续作为权威源，将当前选定范围映射到此展示结构；不要为使用样板迁移记录或新增平行台账。无现有机器记录的小范围验收可只维护 HTML 中这一份内容，不强制另存 JSON 或 Markdown。

| 展示字段 | 从现有记录取值 |
| --- | --- |
| `title`、`scope`、`recordSource`、`updatedAt`、`basis` | 范围、权威记录位置、更新时间、源码 SHA/相关脏输入、测试版本、环境和数据来源 |
| `targets`、`cases`、各项 `results` | 已冻结清单、原 case ID、模块/页面/状态、需求与独立预期、各端实际结果；同一 target ID 绑定具体端、环境与证据层，混合环境或证据层须分别命名；不适用端显式排除并说明依据 |
| `evidence`、`evidenceIds`、`comparison` | 一次定义证据元数据，按 ID 引用；分别绑定当前结果、修复前后基线和可比性，保留原失败证据 |
| `origin`、`runBasis`、`executedAt`、`reuseReason` | 本轮执行或沿用、原基线和时间；沿用必须说明本轮适用理由；失败、缺口及排除依据写在 `reason` |
| `verdict`、`verdictBasis` | 现有验收结论及判定来源；未判定时保留 `Not verified`，不根据截图或统计自动批准 |

正式报告移除全部合成用例和演示图片、填入真实绑定后才设 `demo: false`。未验证、受阻、未运行和明确排除分别保留，不填入虚构 SHA、命令退出码、图片或通过结果。空清单不构成通过。数据中的文本按纯文本展示；将 JSON 写入 HTML 时先序列化，再把所有 `<` 转为 `\u003c`，例如 `JSON.stringify(data).replace(/</g, "\\u003c")`，避免日志中的结束标签截断 JSON 容器。页面校验不代替文件存在性、哈希匹配及业务证据复核。

原记录总评、统计与本页图像回读状态分开显示。图像按需预览，不做全量预加载或哈希校验；缺图明确列为相关视觉证据 `Not verified`，不因滚动顺序改写原记录判定。图片能打开也不提升判定。正式交付前仍须由生成者核对所有必要文件与引用；该步骤失败时不得用候选报告替换上次有效版本。

样板的计划数为已选范围的用例状态数；适用计划 = 计划 − 明确排除。已有执行结果 = 原记录通过 + 失败 + 部分执行，并分别列出本轮实跑与沿用。完整执行 = 原记录通过 + 失败；完整执行覆盖率 = 完整执行 / 适用计划，通过率 = 有效通过 / 完整执行。缺少必要身份的通过项显示待核验，不计有效通过；部分执行不计完整覆盖，任一分母为 0 时显示 `N/A`。未关闭问题按用例状态与端计数，不等于去重后的缺陷数。搜索和筛选只影响明细，全部汇总保持原范围。

沿用项目已经采用的稳定报告路径和证据目录。生成时先写入任务独占的临时候选文件，校验数据、证据引用与哈希，打开检查后再替换当前有效报告；生成失败保留上次有效版本，在现有任务记录中标明本轮失败。相对图片和日志路径以最终报告目录为基准，候选检查应保持相同解析基准。不要以模板为由生成按日期或轮次命名的整套快照。

同一图像字节可引用同一路径和 SHA-256，但每个目标/环境/断言保留独立证据绑定，不跨端借用通过。修复对照明确各自页面、状态、视口、主题、角色、基线和数据来源；条件不一致或缺图就说明不可比。删除旧文件仍按[证据留存规范](../standards/evidence.md#evidence-volume-and-retention)核引用、使用者与授权，不由报告自动执行。
