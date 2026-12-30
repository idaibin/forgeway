# Forgeway

[前端任务](skills/forgeway/tooling/frontend/README.md)覆盖 UI 规范、设计还原、框架与组件实现、Playwright 用例编写和视觉证据校验。`ui-spec` 与 `dev-frontend` 沿用原路由名称，共用一个 Forgeway 安装。

Forgeway 是一份研发入口、按需参考的规范和本地 CLI。日常由当前 AI 直接读取项目规则、改动并运行原生检查，不需要安装或调用其他 Skills。已有工作流或交付记录仍可通过 CLI 核查，不是日常开发前置。

[应用操作](skills/forgeway/tooling/operations/README.md)可独立使用。例如“在后台检查已打开的网页”“读取桌面客户端任务进度”“在指定模拟器上验证已安装的应用”。按目标加载对应流程，沿用本机浏览器配置。路由和预检脚本使用 Python 3，Android 辅助脚本使用 Bun 1.4+ 和 adb。其他流程不要求这些工具。维护时运行 `npm run test:operations` 检查三个流程，使用合成设备和页面数据。

[操作验收用例](tests/operations/cases.json)保留路由场景和行为判据。离线测试检查覆盖范围和约束。验证宿主行为时，用每条 `prompt` 与配套合成输入独立执行，再核对实际选用的流程、目标、允许的动作、停止原因和结果。

[仓库任务](skills/forgeway/tooling/repository/README.md)支持独立的存量审计、变更审查和 Git 交付。可以直接要求“只读审计 Java 服务”“审查暂存区并建议提交分组”或“只提交已审文件，不推送”。维护时运行 `npm run test:repository` 复核入口、共享引用、路由用例和回放工具。行为用例在 [tests/repository](tests/repository)，使用合成输入，离线检查不代表实际执行或授权。

## 安装到 Codex

常规安装和更新直接使用 GitHub 仓库，无需签名标签或配置签名密钥。需要独立核实发布者时，见[可选验签](skills/forgeway/tooling/maintenance/README.md#optional-publisher-verification)。

安装前先确认是否已有可用的 Forgeway。希望多个项目共用一份时，新装一次即可：

```sh
npx skills@latest add idaibin/forgeway --skill forgeway --agent codex --global --yes
```

用户级入口是 `~/.agents/skills/forgeway`。已有受管安装就沿原方式更新同一路径，不再到各项目重复安装。只有团队明确要随项目分发时，才在项目根目录执行不带 `--global` 的安装命令，入口为 `.agents/skills/forgeway`。不要同时保留可被同一工作目录发现的两份同名 Skill。

Codex 中可用 `$forgeway` 显式启用。CLI 随 Skill 安装，以实际使用的 `SKILL.md` 所在目录定位，并以目标项目目录为工作目录。打包、接口 Mock 等功能需要运行时依赖，请使用符合包中 `engines.node` 的受支持 Node.js 与能读取锁文件的兼容 npm。依赖按锁文件安装，不要求固定补丁版本。下面以用户级安装为例：

```sh
FORGEWAY_DIR="$HOME/.agents/skills/forgeway"
npm --prefix "$FORGEWAY_DIR" ci --omit=dev --ignore-scripts
node "$FORGEWAY_DIR/tooling/forgeway.mjs" version
```

本地已有本仓源码时，也可从仓库根目录一次安装或更新 Skill、依赖和命令。使用上述 Node 和 npm 版本，并将 `~/.local/bin` 加入 PATH。

```sh
node skills/forgeway/scripts/install-skill.mjs --target "$HOME/.agents/skills/forgeway" --bin-dir "$HOME/.local/bin"
forgeway version
```

进入目标项目后，可用 `forgeway frontend plan --summary` 预览选例；按授权选择项目原生命令或显式调用 Forgeway 的 `frontend test` / `frontend review`。默认按改动筛选，已提交的范围加 `--base <ref>`。详见[执行与证据](skills/forgeway/tooling/frontend.md)。

## 更新项目规范

新项目初始化会写入规则段。既有项目先用 `forgeway workspace guidance <项目根>` 预览，核对目标、规则版本和同目录 override，项目规则有冲突先确认，再用同一目标、`--apply --expect <current_sha256>` 更新。只改指定目录 `AGENTS.md` 中的一段；有 `AGENTS.override.md` 时停止写入。子项目有独立规则，就点名子项目目录单独检查，不递归更新。更新后重新预览，并从实际开发目录核实宿主加载；`workspace check` 不能代替。

旧项目的预览会按文件和行号列出疑似旧研发 Skill 引用。文档名、历史说明和禁止调用等文本命中只作待审提示，应用规则段后仍可复查。结果最多列出 100 条命中，超出时标记 `legacy_skill_references_truncated`。无法读取规则入口时拒绝应用。根据项目上下文核对实际调用入口，必要时改用项目 PRD、UI 规格、接口契约和原生验收。

## 维护与回归

UI 规范和前端实现共用[前端任务入口](skills/forgeway/tooling/frontend/README.md)。维护时在具备 `tests/frontend/requirements.txt` 所列 Python 依赖的环境中，将 `DESIGN_MD_PACKAGE_ROOT` 指向已安装的 `@google/design.md@0.4.0` 包目录，运行 `npm run test:frontend:profiles`。该项覆盖规范、实现、视觉证据和 Google 格式，合成提示与样例位于 `tests/frontend/`。常规开发不要求项目采用该格式。

[前端回归](skills/forgeway/tooling/frontend.md)按改动选择通用与项目用例。测试项目维护自己的 `forgeway.frontend.json`，已有测试继续使用原生入口。

本仓库是 Forgeway 的维护入口。运行规范和 CLI 位于 `skills/forgeway/`，可重跑的项目测试位于 `tests/`。在同一提交中更新实现和相应测试。历史评测、录屏和原始日志按项目归档。

根级维护测试使用仓库根 `package.json` 声明的 Node 范围和兼容 npm。先按包内锁文件安装依赖，再运行测试。当前入口执行内置契约校验、分发和只读源码包回归，固定版本的只读入口与审查重开回归，以及 HTTP、SQLite 两份基准。浏览器启动诊断和 Android 操作使用替身进程。运行下列两项专项回归还需要 Python 3，Android 脚本集成测试需要 Bun。

```sh
npm --prefix skills/forgeway ci --include=dev --ignore-scripts
node skills/forgeway/tooling/validate.mjs --all
npm test
npm run test:repository
npm run test:operations
```

真实 Chrome MV3 扩展与 Native Messaging 验收在仓库根目录运行 `npm run test:browser:native`。依赖安装、必填参数和结果文件位置见 [真实运行验证](skills/forgeway/tooling/browser/mock/NATIVE.md#真实运行验证)。

维护者执行浏览器矩阵时，从包目录运行 `npm ci --include=dev --ignore-scripts` 准备锁定的开发依赖；已安装 Skill 的生产依赖不包含 Playwright。

隔离 Chrome 前端矩阵随 `npm test` 串行运行 COMP-16 裁剪几何与 COMP-17 DOM 层级等价两套全矩阵，浏览器由 playwright-core 的 channel 解析发现，不下载浏览器。未安装对应浏览器时，`npm test` 打印 SKIP 原因后继续；需要强制执行时用 `npm run test:frontend:browser`，缺浏览器或 `--chrome` 指向无效路径都以非零退出，检查失败一律向上传递。两套矩阵只用合成页面与本地 data URL，不访问网络、业务页面或现有浏览器会话。

按需运行 QUALITY-15：`node tests/workspace/test-frontend-http-cache.mjs --chrome /path/to/chrome`，或选 `--channel chrome`。仅用 `127.0.0.1` 临时端口和隔离浏览器；回环监听受阻或浏览器缺失返回 3。对照条件请求、服务端状态和页面内容：[Fetch](https://fetch.spec.whatwg.org/#http-network-or-cache-fetch) 可以在服务端返回 304 时读到 200；开启 [Playwright 路由](https://playwright.dev/docs/api/class-page#page-route) 会禁用 HTTP 缓存，仅在最后作反例。这里强制再验证，不代替项目自然过期或线上代理验收。

页面巡检和视觉回归可用 [HTML 验收报告样板](skills/forgeway/templates/verification-report.html)，填写方式见[模板说明](skills/forgeway/templates/README.md#html-verification-report)。修改样板交互或统计时，另用已有 Chromium 执行 `npm run test:report -- --chrome /path/to/chrome`；可加 `--output <证据目录>` 保留浏览器检查结果。该检查验证报告的展示与交互，不代表样例项目或 Android、iOS、Harmony 真机验收。

依赖目录由 Git 忽略，锁文件和未忽略的新增源码仍计入只读源码包。

HTTP 基准在临时目录调用包内 CLI 生成示例，检查回环服务响应、分页、同用户双令牌和重启读回。12 个负载阶段共校验 1,440 次列表读取，另计 12 次预热和功能检查，输出逐请求耗时与终态。SQLite 基准直接执行示例服务的列表查询。两个隔离内存库采用相同迁移与合成数据，仅对照库移除示例索引，分别断言全表扫描和索引查找的查询计划；每组预热 10 次、计时 100 次，每次均核对同一组 20 条结果。两项基准的耗时仅用于同条件比较。

修改 HTTP 示例的表结构、索引或升级 SQLite 时，须复核两组 `EXPLAIN QUERY PLAN` 输出。基准按表名、索引名和计划文本识别扫描与查找；调整断言前，先确认实际访问路径仍符合预期。

[Skill 入口](skills/forgeway/SKILL.md) · [CLI 说明](skills/forgeway/tooling/README.md)
