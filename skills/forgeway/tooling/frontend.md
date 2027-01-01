# 前端按改动回归

页面规范、源码实现与用例编写按[前端任务](frontend/README.md)选读。

## 回归范围

按任务范围选择项目原生命令或宿主工具。以下辅助命令以目标项目为工作目录，用 `forgeway` 简写实际加载的 Skill 下的 `node tooling/forgeway.mjs`。**纯静态审查不跑测试**，可用 `check` 和 `plan` 只读核对。`test` 和 `review` 都会运行测试，须已获运行授权。

点名原生测试文件时，计划和执行都用 `--file` 选完整文件。涉及关联回归时，两步都加 `--related`，展开包含该文件的已登记套件。核对两步的 `scope` 和 `checks[].files`，若误跑单文件，按 `excludedRelatedFiles` 复核并补齐。未限定用例名时不按标题截选。已授权测试但要求不改项目文件时，可在系统临时目录创建并清理样例，明确禁止临时写入时遵从限制并报告缺口。

1. 可先运行 `frontend plan`，默认按改动选例。核对目标版本、调用方、触发分组和可执行文件。未动代码用 `--file` 预选，已提交的范围用 `--base <ref>` 指定任务基线。补上同角色副本、运行端与间接依赖。工作区干净时按任务改用 `--file`、`--group` 或指定基线。只有[分级验证](../standards/evidence.md#incremental-verification-and-stopping)要求全量时才用 `--all`；正式发版前还须核对项目原生全量回归和产物验收。零匹配须复核，不能算通过。
2. 收尾按相同范围核对实际结果，直接复用已有且仍有效的证据，仅补未覆盖、已失效或上轮失败的范围。优先复用项目原生测试或获准的宿主工具；如显式选用 `frontend test` 或 `frontend review`，它们会重新选例并执行已登记的 Node 脚本。浏览器映射需另行显式加 `--browser`，不因读到映射就启动浏览器、服务或真实账号流程。执行前核对可信来源、授权与环境；缺少证据就单列。
3. 结合[原生测试与回读](../standards/evidence.md#native-test-execution)执行未映射的项目检查，补充交互、真实页面、最低支持端、低资源、弱网及[所需证据](../standards/frontend-cases.md)。核对标题、操作和断言，不凭文件名、执行次数或一个套件的成功判业务通过。发现重复问题优先补相应项目的失败样本。结果写入项目原有测试工作区，按项目、版本、入口、角色和变体拆分，无跨端代证。

## 选例与执行

```sh
forgeway frontend plan --changed --summary
forgeway frontend test --file tests/unit/component.test.ts
forgeway frontend test --file tests/unit/component.test.ts --related
forgeway frontend test --changed
forgeway frontend review --base main
forgeway frontend test --group FORM,SPACE
forgeway frontend plan --id CAR-16
forgeway frontend review --all
forgeway frontend report --input run.json
```

### 交接到指定版本

在[验证阶段](../workflows/08-verification.md)，从目标源码仓或已核实的构建记录独立取得完整提交号（不是从报告抄出），在授权的工作区执行已选范围并填写实际结果。交接时运行：

```sh
forgeway frontend report --input run.json --expect-source-head "$TARGET_SOURCE_SHA"
```

先校验报告内部一致性（无效返回 2），再核对唯一的源码根 `.`，不以测试仓 HEAD 代替。提交不符（`mismatch`）或缺少唯一且受摘要绑定的源码提交（`unbound`）返回 3，暂停采用该报告，只补验目标版本受影响的范围。匹配（`match`）后仍按原有结果判定通过、失败或受阻；只证明**报告所记的提交**匹配，不证明工作区干净、产物已构建或已部署。不传此参数仍可按原方式汇总历史报告。

## 自动校验

`forgeway frontend check` 只读核对受管规则版本、仓库入口到项目用例的链接、各应用用例数及测试文件，不运行项目脚本。接入不完整时返回 3。已配置项目的 `plan`、`test`、`review` 自动附带 `registration`，问题列入 `gaps`，结合实际选例和执行结果核实。

将项目用例的相对链接放在可达 `AGENTS.md` 的受管段外，不要求写入工具命令。子目录维护时，从仓库入口链接过去。检查会提示“审查跑 `forgeway frontend review`”这类无条件执行指令，其他表述仍需人工核对。对含项目配置的目录执行 `workspace guidance --apply --expect <sha256>` 会回读写入内容并返回 `frontend` 校验结果。校验失败时规则可能已写入，先检查 `applied` 和 `frontend.issues`。

非 Git 父目录在 `AGENTS.md` 中写入 `forgeway frontend check`，用 Markdown 相对链接指向各直接子仓的 `AGENTS.md`。父目录的审查指令也接受上述检查。在已链接子仓内选例或执行时，CLI 自动只读检查这些仓库，结果见 `parent`，问题列入 `gaps`。也可在父目录用 `--file` 指向同一子仓内的文件。每次只执行目标仓的测试。

## 选例范围

仅指定原生测试文件时，CLI 按规范化路径精确匹配 `checks[].files`。默认 `scope.mode=test-files`，只执行点名文件。加 `--related` 时为 `related`，同组以外的套件不会因关键词重叠而加入。未登记文件、应用不匹配或非法组合会报错。两种模式都保留浏览器前提和业务模板的独立状态。仅当应用、运行方式（Node 或浏览器）和实际执行的文件集合都相同时，合并命中组并运行一次。部分重叠的关联套件保持完整。传入源码、混合改动、`--changed` 或 `--base` 时仍按影响选例，不加 `--related`。

子应用同时检查源码根到仓库根之间的 `AGENTS.md` 和 `AGENTS.override.md`，排除同级应用的代码。仅改规则时选取本应用全量，混合改动按实际文件选例。

默认读取工作区、暂存区、未跟踪文件及分开的测试仓。指定基线时另加源码仓共同祖先到 HEAD 的提交差异。`--base` 和 `--file` 同用仍包含独立测试仓的本地改动，不在该仓解析源码基线；其已提交变更须按其版本另查。按文件名和变更行判断，删除和重命名保留旧路径。改动命中已登记的原生测试文件或浏览器前置脚本时，合并所选应用中所有依赖该文件的登记组，不受文件名关键词或其他应用的目录归属限制。未识别的改动扩大到应用全量。路径和关键词只提供候选范围。计划因规则或未识别路径选中全量时，先核对实际影响和已有证据；可缩小时，用明确的文件、分组或用例复验，并记录依据。对受影响的同角色结构、交互或视觉合同，沿真实调用方核 COMP-02、COMP-08；涉及普通同级按钮组的实际组容器几何时同时核 SPACE-02。若计划缺项，按 ID 补选并绑定已有实际消费者证据。项目已确认的公共变体和可机判越界使用同一原生门禁、合同测试，语义同类判定及实际命中／显示不能由原生测试或静态扫描自动代证。

常规前端文案资源路径（locales、i18n、translations、messages）自动追加 COMP-15；仅由该用例追加 COMP 组时，不扩展到组件组的其他用例；仅选包含明确必选文件、显式绑定 COMP-15 的既有登记套件，套件保持原登记范围。独立命中的原影响组照常选择。页面脚本、普通 TS/JS 及项目自定义数据中的字符串不自动判为文案；沿实际渲染、间接数据和公共组件查消费者，若可见文案受影响而计划缺 COMP-15，补 `frontend plan --id COMP-15` 并绑定具体页面状态和证据，复用有效原生结果，不必重跑已有套件。后端、API、诊断和纯逻辑变更不因字符串增加文案检查；若实际传到用户界面，仍补该用例。

`--file` 可重复，接受仓库相对路径、源码根相对路径或源码内绝对路径，与 `--changed` 同用时追加影响。源码根为 `apps/web` 时，`apps/web/src/Card.vue` 和 `src/Card.vue` 在 `basis.changed` 中合并为 `src/Card.vue`。用 `--summary --compact` 核对路径、`selection` 和 `checks`。用 `--app` 限定应用。指定 ID、分组或全量时单独使用，逗号分隔。跨应用共用的文件须覆盖全部调用方。

按实际选中的套件判断范围。若间接选中某应用的全部原生套件（去重后至少两套），`plan` 标出 `native_scope: full`，`test` 和 `review` 跳过该应用并保留缺口。共享前置脚本变化、`--id`、`--group` 和 `--related` 同样适用。先核对影响与可复用证据，按需缩小范围。全部直接点名或直接变更的测试文件可按原范围执行。

确认需要全量回归时用 `--all`。仅需保留指定业务用例但确需全部原生套件时，可对上述三种显式选例加 `--confirm-full-native`，按应用核对 `confirmed-full`。此参数不接受按源码改动自动推断的范围，不授予执行或浏览器权限。

## 项目配置

自动查找测试工作区的 `forgeway.frontend.json`，也可指定仓内 `--profile <路径>`。默认查找当前目录至 Git 根之间的 tests、tests/frontend、docs/tests/frontend、docs/testing、apps/web/tests 和直接子项目的独立文档测试目录。缺少配置时只列通用库，按项目原生入口补验并说明覆盖缺口。示例位于 tests 目录，使用合成编号。

```json
{
  "sourceRoot": "..",
  "apps": {
    "web": {
      "paths": [],
      "include": ["CAR-16"],
      "notes": {"CAR-16": "被动圆点不截获图面激活。"},
      "cases": [
        {"id":"LOCAL-01","title":"入口","steps":"首次进入再返回","expect":"入口可达且返回一次","evidence":"录态"}
      ],
      "requiredChecks": {"CAR-16":["unit/carousel.test.mjs"]},
      "checks": [
        {"groups":["CAR","LOCAL"],"files":["unit/carousel.test.mjs"]}
      ]
    }
  }
}
```

- `sourceRoot` 是测试目录的祖先。应用 `paths` 为相对该根的专属目录前缀，其他路径共享。通用项默认加入，能力项由 `include` 引用，`notes` 补项目合同，`cases` 只放专属编号。将需要随本应用每次改动检查的专属组列入 `always`，例如 `["LOCAL"]`。共用编号只能补充，不能覆盖通用断言。
- `checks` 只登记测试目录内的 Node 原生测试文件。按组触发，保持项目 Node 版本和原依赖。默认工作目录是配置所在目录，`runFromRoot: true` 改为源码根。`sourceRootEnv` 可指定以 `_SOURCE_ROOT` 结尾的源码绑定变量名。浏览器套件标 `browser: true`，可通过 `browserSetup` 指向本测试目录的 `scripts/*.mjs` 初始化文件。新入口先在可信项目中审查。未经验证的远端脚本和命令字符串不属于配置。
- 采用本 CLI 承接[前端研发铁律](../standards/ui-components-and-tokens.md#component-reuse-red-lines)时，各业务应用将实际全域扫描封装在原生非浏览器测试文件中，登记在 COMP 组并用 `requiredChecks["COMP-01"]` 绑定（COMP-12 同样依赖此门禁）；`frontend check` 必须发现此绑定，选取 COMP-01、COMP-12 或整个 COMP 组却缺实际映射时返回非零；项目原有 check／CI 直接要求该扫描通过。不使用本 CLI 的项目沿用自己的强制入口。未登记、未执行或仅登记无关测试，不能宣称铁律已落地。其余可选的 `requiredChecks` 只列关键用例和必选文件。`check` 核对同一应用的 `--id` 是否逐一命中。按编号或分组选例时，在指定应用内分别核对所选编号或组的必选项，其他应用的同名用例不能代替。缺失用例或其必选文件会随选例进入 `basis.missing_required_checks`，其余套件通过时 `test`、`review` 和 `report` 仍返回 3。点名测试文件只核该范围。新报告通过 `basis.scope_sha256` 核对 `scope` 内容及字段是否存在，旧报告另查原始命令。用 `plan --file <源码路径>` 另核实际触发和原故障断言。
- CLI 只向标准输出返回 JSON。`--summary` 仅供浏览。完整结果中的 `checks` 按套件记录退出码与 TAP 统计，`results` 初始均为 `NOT RUN`。逐例替换默认行，保留 `app`、`id`，将 `variant` 改为可区分端、入口和样本的值，多个变体分别列行。PASS、FAIL 需 `actual` 及非空 `evidence` 引用数组，BLOCKED、N/A 需 `reason`。COMP-02、COMP-08、COMP-15、SPACE-02 的 N/A 还须记录 `actual`（影响追踪的实际排除观察）及可回读 `evidence`：仅分别确实无同角色合同、用户可见文案或适用组容器／动作影响时允许，不能以共用组件名、静态检查通过或仅正确 emit 作为排除理由。适用时按真实语义验收及合同规定的最终可见状态、路由或数据结果判定；复用仍有效结果用 PASS 和原证据。report 读完整 JSON 文件或标准输入，校验编号、分母和必填字段，不自动判断共享行为、文案必要性或证据真实性；审查人须回读可定位的页面及状态、源合同、排除观察，不以报告退出 0、不可访问的引用或单方声明作通过依据。没有额外常驻进程或结果账本。
- `basis.native_inputs_sha256` 只绑定本次选中的原生测试和浏览器前置脚本在计划或执行前的文件内容。同一提交下修改这些文件也要重新核对；未选文件、间接依赖和业务代码另查。缺失、不可读或非本地文件列入 `unavailable_native_inputs`，不等同于空文件。
- 只编辑产品实例 `results`。原生检查不得手填 N/A 或替换成其他轮次的结果。`report` 核对应用、运行方式、文件及登记组的清单摘要，并将原生命令、基线和实际回执一并校验。摘要用于检出误改和错配，不是签名。缺其中一项返回 2；两项均无的旧版仍检查计数和执行信息，标记 `native_plan: legacy-unbound`，保留失败，不能确认原生通过。
- `report` 从现有结果逐次计算 `summary.first_outstanding`，分别给出首个未跑、失败和受阻实例的应用、编号和变体。回到原记录核对依赖，继续能独立运行的获准项。缺少某个实例状态不代表原生套件已通过。
- 退出码 0 表示命令完成，1 表示有失败，2 表示参数、配置或输入错误，3 表示执行受阻或没有可运行的映射。`report` 对空计划、未执行的实例或套件也返回 3。无原生映射的 `plan` 可单独汇总手工验收；`test` 和 `review` 无原生执行时补手工通过仍返回 3。
