# UI Standard

页面规范、源码实现与用例编写按[前端任务](../tooling/frontend/README.md)选读。

项目拥有的公共组件层、第三方 UI adapter、可选 Component Registry 与 Design Token
分层 MUST 遵守 [`ui-components-and-tokens.md`](./ui-components-and-tokens.md)。该标准不改变
本文件中的 UI readiness、视觉来源、页面状态和 browser evidence 边界。
维护的页面结构、CSS/Sass/Less、布局 owner、wrapper 和按需视觉纠偏 MUST 同时遵守
[`frontend-css.md`](./frontend-css.md)。

## 平台默认值

- 桌面 Web 以 1920×1080 CSS 像素验收，最低支持宽度为 1440 CSS 像素；涉及布局时在两处核对内容与操作可达。1440 不限定高度，更窄宽度默认不做适配。
- App H5 只做手机布局：宽度随屏幕，普通内容框按内容定高；不为平板或桌面另设断点，不把内容强行撑满屏幕。
- Web、App 默认删除自定义键盘视觉态、快捷键和模拟按键；交互反馈只需鼠标移入、点击，手机用触摸点击。不额外做键盘适配或专项验收。保留系统原生焦点、输入法、按钮和表单行为，以及业务选中态；不得全局禁用焦点或强制失焦。普通同级按钮组与 App 主导航行／卡按[公共交互默认值](ui-components-and-tokens.md#同一角色的判定与验收)。
- App 的 Web 内容（H5、内嵌网页）：CSS、JS 以 iOS Safari 15.0 为兼容下限。按 Safari 官方支持情况核对源码和交付产物实际用到的语法和 API；不支持的优先改用兼容写法，需转译时显式设构建目标，不堆兼容分支。本项不要求 iOS 15 真机验收，兼容性核对不记为真机实测。

## 页面交付

- 有 UI 影响时使用项目已接受的视觉源、现有页面或生效的 UI 合同。普通小改动在当前任务保留依据及验收，不强制新建 Feature UI Spec。
- 仅在项目已采用正式 Requirement/UI 门禁时，记录适用性和对应凭据；不适用时记录 owner/decision reference 与理由。
- 对采用正式门禁且 UI-applicable 的 Requirement，UI readiness 只判断选定视觉源或 `DESIGN.md`
  边界、feature UI spec、适用状态、responsive、accessibility 与未决 UI 决策。
  Product readiness 不得替代或提升 UI readiness。
- 页面 UI 只定义本次影响的内容差异、状态、交互、响应式及可观察的交付标准。业务规则引用已确认权威（如现有 PRD）；页面布局、模块、控件、Icon 和文字均遵循[前端研发铁律](ui-components-and-tokens.md#component-reuse-red-lines)，引用实际公开入口与样式权威，不重抄 token、默认态、props 或事件。页面只写经确认的差异。样式定制只用组件公开参数，不支持时按[组件复用红线](ui-components-and-tokens.md#component-reuse-red-lines)反馈并等待用户确认；不得为填模板新增行为。
- 内容或状态只写实际有区别的情况。例如副题为空不留位、长标题约定如何换行或看全文，失败按产品约定保留或清空内容，UI 则写清提示位置及可用动作。交付按受影响的运行端、视口和状态核实际渲染、可执行的动作与反馈，沿用下列视觉来源、无障碍和运行证据要求。
- MUST 记录 responsive、语义标签、对比度和错误恢复验收；按上述平台默认值界定范围。
- 页面隐藏操作不能证明后端授权；权限必须同时由服务端强制。
- 生成截图、DOM 断言、console/network 记录或桌面窗口证据时，MUST 绑定固定 basis、viewport/运行环境和身份类别。
- 没有选定视觉源时，UI 状态保持 `Not verified`；模板不得自行发明品牌 token 或布局。
- 蓝湖、PSD、图片、mockup 或现有页面等设计源 MUST 保留稳定 identity、revision/hash、
  rights/use、viewport/state coverage 与证据限制。inspect/layer metadata 可作为
  `source-extracted`；仅从画布或截图估算的值保持 `visually-inferred`。
- 多页面还原在编码前 MUST 逐页读取选定设计及可用标注，分别界定摘要、完整列表和详情的范围；不能以一张相似页面或组件测试代替其他画板。运行对照 MUST 固定相同视口、数据、页面状态和滚动位置，长页面覆盖下部；原生控件、字体、接口字段和不可用动作的差异单独记录。
- 从设计源提取可证实的共享语义时，MUST 先识别项目已接受的共享权威。组件库、token、
  原生 CSS 或组件规范可继续作为权威；蓝湖等输入、共享视觉变化以及新项目本身均不构成
  首次采用 Google `DESIGN.md` 或迁移权威的授权。没有既有权威时，先确认由谁、用什么承载。
- 仅项目明确选择 Google `DESIGN.md` 时才建立候选文件，并对新建或变更的文件运行 official
  format lint。仅在另行采用下文 completeness 策略时，才要求该策略的精确 hash 人工审批。
  页面布局与交互仍归 feature UI spec，不把页面像素复制为 shared token authority。
- 新视觉方向未选定时，保持候选，未确认不可当实现或验收依据。仅在任务要求生成预览时，用获准的工具生成；不强制外部能力或固定文档格式。
- 用户提供并确认设计稿时，逐个必验页面、视口和状态对照原始批准清单：每个目标至少 90%，关键项全部通过，不用全局平均抵消失败。清单、权重及排除项须在实现前确认；复验以原始批准版本为准，不能用最终报告或其附件替换。没有实际浏览器证据不判通过。
- UI preview image 和 browser screenshot 是 Product UI 证据，不是 Createway 内容生产；
  图片/视频/音频/海报等独立内容产出仍属于 Createway。
- Product UI implementation Gate MUST 与 browser verification Gate 分开。Build、typecheck、
  静态 DOM 检查或 UI 文本不得替代浏览器证据。按 UI 规格核视口、交互、响应式和可访问性，并记录 console 与覆盖限制。只有项目已采用结构化门禁时，才把观察绑定到现有 Result Package，不为普通验收新建它。
- 组件或 token 可用性按每个受影响应用实际解析的包、版本及导出核对；最新文档或相邻应用不能证明本应用可用，实际交互另验。
- Forgeway 内部 Product UI module MUST 只消费 Delivery Graph 投影或明确的目标项目 API；
  页面不得写回、重算或根据展示状态提升 Gate。
- 项目采用 Google `DESIGN.md` shared authority 时，official format lint 只证明格式可读。仅在项目明确采用该结构化设计门禁时，现有 UI specified/reviewed Gate 才消费 `ui.contract.specify@1.3.0` 的
  `ui-spec-design-completeness/1` 结果、精确 DESIGN/source/approval artifact hashes、Result
  PackageManifest，以及 host-trusted approval authorization receipt。
- `ready-for-human-approval`、`not-ready`、本地
  `awaiting-trusted-approval-verification`、缺失 adapter、失配或 stale package 均不得单独满足 Gate。
  Forgeway 只引用 token group 名或 official omission reason，不复制 DESIGN token 值，也不复制 browser adapter。
