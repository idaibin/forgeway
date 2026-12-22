# 前端按改动回归

## 回归范围

由 AI 按任务范围选择项目原生命令或宿主工具；以下 Forgeway 命令为显式选用的辅助入口。以实际加载的 Skill 根目录下的 `node tooling/forgeway.mjs` 为入口，工作目录为目标项目。以下用 `forgeway` 简写。

点名原生测试文件时，计划和执行都用 `--file` 跑完整文件。涉及关联回归时显式选用此入口时，两步都加 `--related`，由 CLI 展开包含该文件的已登记套件。核对两步的 `scope` 和 `checks[].files`，若误跑单文件，按 `excludedRelatedFiles` 复核并补齐。未限定用例名时不按标题截选。要求不改项目文件时，可运行仅在系统临时目录创建并清理样例的测试，明确禁止临时写入时遵从限制并报告缺口。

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

将项目用例的相对链接放在可达 `AGENTS.md` 的受管段外，不要求写入工具命令。子目录维护时，从仓库入口链接过去。对含项目配置的目录执行 `workspace guidance --apply --expect <sha256>` 会回读写入内容并返回 `frontend` 校验结果。校验失败时规则可能已写入，先检查 `applied` 和 `frontend.issues`。

非 Git 父目录在 `AGENTS.md` 中写入 `forgeway frontend check`，用 Markdown 相对链接指向各直接子仓的 `AGENTS.md`。在已链接子仓内选例或执行时，CLI 自动只读检查这些仓库，结果见 `parent`，问题列入 `gaps`。也可在父目录用 `--file` 指向同一子仓内的文件。每次只执行目标仓的测试。

## 选例范围

仅指定原生测试文件时，CLI 按规范化路径精确匹配 `checks[].files`。默认 `scope.mode=test-files`，只执行点名文件。加 `--related` 时为 `related`，同组以外的套件不会因关键词重叠而加入。未登记文件、应用不匹配或非法组合会报错。两种模式都保留浏览器前提和业务模板的独立状态。仅当应用、运行方式（Node 或浏览器）和实际执行的文件集合都相同时，合并命中组并运行一次。部分重叠的关联套件保持完整。传入源码、混合改动、`--changed` 或 `--base` 时仍按影响选例，不加 `--related`。

子应用同时检查源码根到仓库根之间的 `AGENTS.md` 和 `AGENTS.override.md`，排除同级应用的代码。仅改规则时选取本应用全量，混合改动按实际文件选例。

默认读取工作区、暂存区、未跟踪文件及分开的测试仓。指定基线时另加源码仓共同祖先到 HEAD 的提交差异。`--base` 和 `--file` 同用仍包含独立测试仓的本地改动，不在该仓解析源码基线；其已提交变更须按其版本另查。按文件名和变更行判断，删除和重命名保留旧路径。改动命中已登记的原生测试文件或浏览器前置脚本时，合并所选应用中所有依赖该文件的登记组，不受文件名关键词或其他应用的目录归属限制。未识别的改动扩大到应用全量。路径和关键词只提供候选范围。计划因规则或未识别路径选中全量时，先核对实际影响和已有证据；可缩小时，用明确的文件、分组或用例复验，并记录依据。

`--file` 可重复，接受仓库相对路径、源码根相对路径或源码内绝对路径，与 `--changed` 同用时追加影响。源码根为 `apps/web` 时，`apps/web/src/Card.vue` 和 `src/Card.vue` 在 `basis.changed` 中合并为 `src/Card.vue`。用 `--summary --compact` 核对路径、`selection` 和 `checks`。用 `--app` 限定应用。指定 ID、分组或全量时单独使用，逗号分隔。跨应用共用的文件须覆盖全部调用方。

增量计划若因未知影响或间接推断而扩到某应用的全部原生套件（两套及以上），会标明范围，`test` / `review` 不会直接运行该应用的套件。先核对变更文件和既有证据，用项目原生入口或显式 `--file`、`--group`、`--id` 收窄；确认确需全量才用 `--all`。共享变更仍列出全部候选，不静默丢用例。共用前置脚本或部分测试文件的变更，不能当作全部测试文件都直接变更。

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
      "checks": [
        {"groups":["CAR","LOCAL"],"files":["unit/carousel.test.mjs"]}
      ]
    }
  }
}
```

- `sourceRoot` 是测试目录的祖先。应用 `paths` 为相对该根的专属目录前缀，其他路径共享。通用项默认加入，能力项由 `include` 引用，`notes` 补项目合同，`cases` 只放专属编号。将需要随本应用每次改动检查的专属组列入 `always`，例如 `["LOCAL"]`。共用编号只能补充，不能覆盖通用断言。
- `checks` 只登记测试目录内的 Node 原生测试文件。按组触发，保持项目 Node 版本和原依赖。默认工作目录是配置所在目录，`runFromRoot: true` 改为源码根。`sourceRootEnv` 可指定以 `_SOURCE_ROOT` 结尾的源码绑定变量名。浏览器套件标 `browser: true`，可通过 `browserSetup` 指向本测试目录的 `scripts/*.mjs` 初始化文件。新入口先在可信项目中审查。未经验证的远端脚本和命令字符串不属于配置。
- CLI 只向标准输出返回 JSON。`--summary` 仅供浏览。完整结果中的 `checks` 按套件记录退出码与 TAP 统计，`results` 初始均为 `NOT RUN`。逐例替换默认行，保留 `app`、`id`，将 `variant` 改为可区分端、入口和样本的值，多个变体分别列行。PASS、FAIL 需 `actual` 及非空 `evidence` 引用数组，BLOCKED、N/A 需 `reason`。report 读完整 JSON 文件或标准输入，校验编号、分母和必填字段，证据真实性仍需回读。没有额外常驻进程或结果账本。
- `basis.native_inputs_sha256` 只绑定本次选中的原生测试和浏览器前置脚本在计划或执行前的文件内容。同一提交下修改这些文件也要重新核对；未选文件、间接依赖和业务代码另查。缺失、不可读或非本地文件列入 `unavailable_native_inputs`，不等同于空文件。
- 只编辑产品实例 `results`。原生检查不得手填 N/A 或替换成其他轮次的结果。`report` 核对应用、运行方式、文件及登记组的清单摘要，并将原生命令、基线和实际回执一并校验。摘要用于检出误改和错配，不是签名。缺其中一项返回 2；两项均无的旧版仍检查计数和执行信息，标记 `native_plan: legacy-unbound`，保留失败，不能确认原生通过。
- 退出码 0 表示命令完成，1 表示有失败，2 表示参数、配置或输入错误，3 表示执行受阻或没有可运行的映射。`report` 对空计划、未执行的实例或套件也返回 3。无原生映射的 `plan` 可单独汇总手工验收；`test` 和 `review` 无原生执行时补手工通过仍返回 3。
