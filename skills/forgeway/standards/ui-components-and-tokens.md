# UI Components and Design Tokens Standard

本标准定义目标项目如何拥有自己的 UI 公共层、隔离第三方组件库，并在确有机器消费者时采用 Design Token 或组件 Registry。它补充 [`ui.md`](./ui.md)，不取代目标项目的 `DESIGN.md`、feature UI spec、真实组件源码、类型或运行证据。

## Authority and dependency direction

- 项目 `DESIGN.md` MUST 拥有共享视觉语义、治理规则、命名边界和采用状态；feature UI spec MUST 继续拥有页面布局、状态、响应式、交互和验收。
- 真实组件源码和类型 MUST 拥有 Props、slots、events、DOM、原生键盘行为和运行实现。组件文档或 Registry 不得复制完整 API 并成为平行真值。
- 项目采用结构化 Design Token 源时，token 文件 MAY 拥有可序列化的值与引用；`DESIGN.md` MUST 记录其 owner、路径、分层、生成和消费边界，而不是人工复制同一组值。
- 推荐的逻辑依赖为 `Component -> Semantic -> Primitive`。这是 Forgeway 的推荐架构合同，不得表述为任何外部格式强制的唯一分层。
- `Primitive` SHOULD 取代容易误解为跨品牌共享的 `Global`。项目 MAY 将 Primitive 进一步区分为真正共享的 core primitives 与品牌 primitives。
- 业务页面 MUST 消费 Semantic Token。Primitive 只能在 token 定义、生成器或经声明的 adapter 中使用；Component Token 只能由已准入的共享组件按需消费。

## Accepted product feedback

**🔴 前端红线：界面文案最少且必要。** 所有项目按正式界面验收，覆盖初始、正常、成功、空数据和失败状态。沿用已确认的同类页面和公共组件，不得自行添加文案、操作教学或实现说明。默认界面只显示任务所需的业务数据、标题、字段、操作和必要状态，禁止在每页重复品牌、口号、栏目题义、同义副标题或把自明的操作及业务逻辑写成常驻说明。表格、字段或状态已表达结果时，禁止再用横幅、气泡、轻提示或弹窗重复解释。保留项目约定的业务状态、必要校验、风险确认和无障碍名称，不得为减字让信息、操作结果或后果变得不明。必要且不适合常驻的说明按已确认交互在相关情境呈现，不把无用说明挪到提示框或新增入口。

审查按 [COMP-15](frontend-cases.md#comp--统一组件与主题)，在授权范围内看完整页面及可达状态（含导航、弹层、反馈、共享组件的实际调用方），不是只看新增字符串。逐项问：删去后是否丢失用户完成任务所需的事实、状态、操作、必要告知或可访问名称？例如费用页标题、总费用、流水、金额与必要退款结果有业务含义；若项目标题和操作已清楚表达用途，“一起看账”“课时是上课记录，费用是实际支出。记一次上课不会重复记账”之类同义复述或实现说明不应常驻。必要的异常、权限、空态、不可逆操作告知或法规要求不以同样词语一律删除。已确认文案的改变仍须有授权；没有依据的新冗余文案必须阻断审查。

在同一审查／验收记录中按页面、状态定位违规及删留依据，核对真实可见结果；授权全量文案巡检时覆盖全部适用页面，普通改动复用仍有效的历史证据、仅验影响范围。项目可在原生门禁断言已确认的文案、可见性和缺失项，不用全局词表、字符数或单纯截图替代语义审查；自动检查通过不能证明没有多余文案，缺失语义审查证据不得将 COMP-15 判通过。已确认有可见影响时不得以 N/A 排除；确实无用户可见影响时才能用 N/A，记录实际影响追踪结果、理由及可回读证据。适用且仍有效的原语义验收沿用 PASS 及原回执，不用 N/A 代替。

测试只替换数据，页面不增加说明。测试进度、模拟条件、调试信息和验收结论留在外部记录。按审查范围核对页面及操作前后的反馈。未经确认的新提示或空占位不能通过审查。获准修复时一并移除，不得换位置或组件继续展示。

Preserve the accepted copy, layout and interaction during performance,
loading, refresh and recovery changes. Use the existing feature's approved
failure behavior. A test finding does not authorize new retry controls,
disabled states or submission guards.
Before changing source, each addition or change to visible copy, controls,
feedback type/timing or its placement MUST trace to the original user request
or an explicitly accepted Product/UI decision in the existing task or authority.
This applies to failure-only paths and shared feedback components. A candidate
spec, implementation or test supplies no approval. A reachable change with no
such authority MUST be corrected before review can pass.

Keep synthetic records and debug controls in the test setup. Verify the actual
product response to each case.

Product surfaces MUST NOT render raw exception messages, stack traces, transport
errors, response bodies or internal state as user feedback. This applies to inline
text, dialogs, toasts and shared request handlers, including fallbacks for unrecognized
errors. Use the project's accepted failure behavior and map documented error codes
to approved copy where that behavior calls for feedback. Use server-provided copy
only when the native contract explicitly designates that field for end users and
Product/UI accepts its use. Keep technical details in the existing sanitized
[diagnostics channel](security-and-privacy.md#operational-diagnostics).

For changes that affect failure handling, verification MUST exercise the affected
user entry with a recognized business rejection and an unexpected error where
applicable. Compare the rendered result and notifications with the accepted UI,
including expected absences of extra text, controls and layout regions. Check for
raw diagnostics, preserve user input as specified, and record failure
separately from success and successful empty results.

## Text and interaction boundaries

- 遵守 [UI 平台默认值](ui.md#平台默认值)；组件消费方不得为视觉反馈重复添加键盘处理。
- 输入和回显分别覆盖多行、长文本与项目长度限制；说明何时换行、截断、省略或允许查看全文，不让重要信息被遮挡。
- 按实际重复风险选择搜索防抖和点击节流，不拖慢输入回显，不让过期结果、错误或反馈覆盖新状态；写操作仍须遵循[操作规则](business-scenarios.md#state-and-action-rules)；不能用一个全局锁误拦无关交互。Loading、空态、错误及重试按已确认的公共组件和产品行为实现，不临时另造。
- 核对实际渲染的文字、箭头及整行命中、悬停与按下；纯文案变更不强制重跑未受影响的交互。

- 普通详情首个有效点击应直接进入目标路由，不等待详情数据；权限、签名等合同明确的必要前置仍须执行。拖动本身不应触发跳转。涉及轮播、懒加载或弱网时，用手滑后只点一次、冷入口及挂起详情请求验证，确认其他入口可用。
- 文本按原生契约明确长度单位；中文输入法组合期间不提前搜索、提交或截断。覆盖组合结束、粘贴、多行及超长回显。省略只作用于展示，不截断允许保存的值；需要查看全文时，触屏和鼠标可到达。
- Loading 归到实际操作、区域或页面，不叠加未经确认的遮罩。核对成功、空、失败和取消的结束状态；已过时请求不得改变新操作的 Loading。
- 改图标时沿用项目公共入口和图标家族，在目标尺寸与状态检查清晰度、基线、裁切和命中；纯图标按钮由按钮提供可访问名称，不以导入路径或图标展示页代替真实调用处。

## Component reuse red lines

**🔴 前端研发铁律（红线）：必须遵守，严禁越线。**

1. **页面只组合统一组件。** 从页面布局、模块、行列、交互到 Icon、文字，一律走项目公开组件入口。业务页面和它调用的业务组件都禁止直接写原生 DOM／平台节点，包括无交互的外层容器。路由出口、条件和循环等不产生原生节点的框架语法不是违规。组件内部保留真正的语义节点、表单提交、焦点和输入法，不为通过扫描而破坏原生行为。
2. **slot 只承接合同声明的内容。** 只有统一组件已声明允许自定义结构的 slot 内，才可按该合同放必要的非交互结构（如 `div`）。默认 slot 也须有可核实的结构合同。插槽名、祖先是公共组件、外套卡片都不构成豁免。不得用插槽、别名、透传、临时 wrapper 或业务子组件重建页面布局、交互、Icon 或裸文字。
3. **文字由组件负责。** 优先用组件自带文本及其公开的 `title`、`label`、`value`、内容和对齐参数，不重复套组件。无对应能力的独立文本必须用统一 Text 的语义角色（如一级至三级标题、一级至二级正文）；页面只选角色，项目统一维护其字号、字重、行高和颜色。单独的 H1 或 span 加公共类不能替代 Text 的语义入口。按钮文案水平、垂直居中；信息栏按字段合同左对齐、右对齐或两端对齐，不把信息值强行居中。
4. **样式只有一个维护入口。** 首选默认样式和公开参数、变体。仍不能满足已确认的差异时，在全局样式 owner 定义一次有名样式或 token，并由组件支持的公开入口接收；页面只引用，不散写内联样式、局部选择器、重复样式对象或深度覆盖。仅支持 class/style 透传不等于授权覆盖。缺组件或缺参数时说明场景和缺口，标注“待用户确认”；获准后扩展公共层，不私造替代品。页面覆盖组件样式即使外观相同也不得通过。
5. **同角色共用一个公开行为合同，公共实现不分叉。** 同一产品内承担同等业务角色、同等操作的页面入口，必须复用同一公共实现及其已确认的公开变体。共享 owner 负责信息层级和结构、主动作和实际命中范围、事件及数据载荷、独立内嵌动作、主题与文字展示合同；页面只通过公开参数及合同声明的插槽提供业务数据、公开变体和业务回调，不自行实现点击层、额外同义按钮、事件分发或视觉结构。共同套用一个基础 Card、Text 或布局壳不证明行为已统一。查实际公开导入、解析版本与承担渲染或交互的实现；禁止深引、业务直引第三方基础控件、只换名字或创建空壳。合法的逐组件公开路径和有业务职责的组合不违规。跨仓出现等价副本时登记 Gap，由公共 owner 评估抽取；共享包须声明 owner、语义版本，并按各受影响应用实际解析的版本验证。
6. **界面文案最少且必要。** 按[正式界面文案和反馈](#accepted-product-feedback)及 COMP-15 核对实际可见页面；无依据的额外说明是审查阻断项，不以统一 Text 组件或机器门禁通过放行。
7. **机器门禁默认阻断。** 在项目原有 check／CI 强制执行同一个全项目扫描命令；本地 CLI 或提交 hook 复用它，不能只依赖可跳过的 hook。按各端实际路由、业务组件和渲染入口全域枚举（不止本次 diff），用框架解析器和真实公开来源、slot 合同、样式 owner 判定；违规非零退出，定位文件、行和规则。项目已确认且可机械判定的公共行为合同（如公开变体来源、越界的自制触发或私有样式）归同一原生门禁和合同测试；跨页面角色语义与实际命中、视觉结果仍须按 COMP-02、COMP-08 对照真实消费者，不用组件名、事件关键词或一张截图代替。空匹配、文件漏扫、无法解析的动态入口或缺命令不能算绿；未覆盖范围须明确标红，补齐再通过。禁止按目录泛豁免或用截图、文本搜索、导入数量替代。用同一命令实测合法组合通过，原生外层、伪 slot、slot 内裸控件、绕过 Text、页面私有样式均被拦截。全域静态扫描不等于重跑全量行为回归；运行验收按[变更影响](evidence.md#incremental-verification-and-stopping)选例，分别报告。

### 同一角色的判定与验收

- 按项目已确认的 UI 合同先比较用途、主动作、值和事件、交互状态、内容及运行环境，不凭组件名、数据类型或现有差异倒推角色。各调用方一致的行为归公共默认值，已确认的真实角色或形态差异用公开变体，组件的实际源码和类型拥有 API。不要为合并造无职责的巨型组件，也不要按页面、业务类型各造外观相同的入口。迁移时保留已配置值、缺省值及合法的组合状态。跨框架或原生端可共用语义和验收用例，各自沿用适用的实现入口。
- **App 主导航项默认整行／整卡可点。** App（含小程序、H5）中有明确详情、编辑等主导航动作的列表 item、行或卡片（包括同类业务入口），标题、内容、有效边缘、留白及从属于该动作的导航箭头均由共享行／卡实现统一命中、跳转入口、反馈、图标和稳定记录身份，一次点击进入对应目标；不另设同义“详情”按钮或仅令小箭头接收该主动作。普通详情按[交互边界](#text-and-interaction-boundaries)首个有效点击直达目标。独立收藏等内嵌动作只产生自身事件及正确记录标识，不冒泡触发主动作。仅展示且无约定主导航动作，或当前用户对目标主导航无权限的入口，不可伪装可点；有查看权限但无编辑权的只读详情仍默认整行／整卡进入，按合同执行必要的目标动作权限前置，不以编辑权限代替查看权限。需要独立小控件、仅按钮触发或确有不同业务角色时，按已有明确合同用公共变体，不破坏原生语义节点及可访问名称。其他平台沿用已确认交互合同。已提供的公共动作或状态切换直接复用，不在各页维护等价实现。
- **普通同级按钮组默认同行、等分。** Web 和 App 中同一普通操作组由共享 ButtonGroup／操作栏等实际组容器负责，在受支持宽度下同排平均分配容器可用空间（扣除统一间距后按当前可见同级按钮数等分），同组按钮同高、等间距且文字居中；主次视觉层级可由公共变体表现，不以页面局部固定宽度／逐按钮样式挤压占位。数量或可用宽度变化由同一组容器调整，保留真实可读及可触达内容；确需换行时使用已确认的公共布局变体，不因普通按钮而强制所有区域满宽。导航小图标、工具栏、独立退款／删除等特殊风险操作和真实不同角色按其既有合同使用明确公共变体，不一律改等宽或并入普通组。验收按 SPACE-02 核组容器及全部同级按钮的实际几何、同排、对齐和操作结果，按项目支持视口与布局像素舍入处理，不以一个 Button 的截图或内部尺寸代证。仅确实无适用组影响且有实际排除证据才可 N/A；有适用且仍有效的旧验收则沿用 PASS 及原回执。
- 信息展示同理：同一角色的名称、数值、单位、日期、星期等信息顺序、强调层级、对齐、取舍及换行规则由共享组件／全局变体维护。仅在合同要求单行时不任意折行；用真实允许的长数据、不同实际容器、支持的主题和字号对照，保留必要信息可读性及合同确定的长文本处理。相同 Token、同一公开组件名或单个宽容器示例通过，不证明其他调用方视觉一致。
- 沿真实调用检查条件分支、插槽、全局样式和浮层挂载处。对齐到实际绘制、裁切、显示文字、命中和接收焦点的节点。覆盖边缘与相邻独立操作，从真实消费者触发、事件数据及已绑定业务回调，核到合同规定的最终可见状态、路由或实际数据结果；一次有效操作产生一次指定结果，取消、禁用及约定阻止操作的加载态不产生目标动作。仅事件侦听器收到一次正确载荷或初始截图通过，不能证明页面接通了对应功能。只验证实际适用的公开动作与结果，不要求所有组件都暴露统一的一组 API。
- 成对操作要走完两个方向，如展开和收起、输入和清空。核对可访问名称、操作去向和恢复后的内容。相邻标签不保证已关联控件。继承禁用的控件要测父级切换、自身覆盖和恢复。
- COMP-02、COMP-08 按实际影响审查，选中且适用的语义验收不得 N/A。只有可追溯影响检查确认本次确实无该合同或同角色相关影响时才能排除，记录实际观察、原因和可回读证据；已有且仍有效的语义结果用 PASS 及原回执复用，不借 N/A 代替。套壳、扫描通过或单方声明均不能作为排除证据。
- 跨应用检查须分别确认每个目标发现了预期调用、解析到预期实现并执行了相应用例。零匹配、只读到类型或工具、跳过安装核验均须单列，不能用其他应用的通过结果补齐。示例渲染与业务页面验收分别判定。

## Project-owned UI boundary

- 前端项目 MUST 明确统一组件的实现边界和公开入口；沿用项目拥有的公共 UI 路径，惯例为 `components/ui` 或框架等价目录，并声明一个或多个稳定 public import。
- 公共 UI MAY 同时持有第三方控件适配、基础组件和无业务规则的组合组件；“第三方／自定义”或封装层数不构成独立目录的充分理由。布局外壳、业务数据与规则按其实际 owner 归属；跨页面复用本身不使业务组件成为基础 UI。具体目录沿用项目决定，不强制建立 `common` 或统一合并已有目录。
- public import MAY 是逐组件路径。标准不得强制总 barrel；项目 MUST 根据 tree shaking、client/server boundary、bundle 和框架约束决定是否提供聚合入口。
- 使用聚合入口时，内部组件 SHOULD 直接引用其实际依赖，避免回引自身入口形成循环；图表、编辑器等重型能力按项目加载边界单独消费。调整入口 MUST 同步第三方适配白名单、真实调用方、测试 harness 和路径文档，并检查公开消费者及越界反例。
- 本地 wrapper MUST 拥有至少一项真实职责：稳定语义、token 映射、状态策略、可访问性、行为、跨页面复用或底层替换边界。只改名或无差别透传的零价值 wrapper MUST NOT 准入。
- Component Token 不是组件准入前提。仅改变颜色、字体、圆角或间距且第三方主题 adapter 已能稳定满足时，SHOULD 优先使用 Semantic Token 映射而不是再包装一层。
- hidden input、表单、画布等专用原生宿主由统一组件或它的适配层拥有。不得以“无交互”或“必要宿主”为由豁免业务页面。

## Third-party adapters and escape hatches

- 项目 MAY 将图标、图表、地图或编辑器作为独立依赖类别治理；同类受控依赖仍按[导入红线](#component-reuse-red-lines)执行。
- 第三方库的主题变量 SHOULD 由 Semantic Token adapter 映射；不得在项目 token 源中复制第三方完整内部 token 系统。
- 深层内部 import MUST 默认禁止。只有目标依赖的公开合同明确支持、版本和构建边界已固定且项目 validator 覆盖时，才 MAY 作为有期限例外。
- 对虚拟表格、富文本、地图等尚未准入的复杂能力，项目 MAY 在组件实现或适配层使用 controlled escape hatch；不豁免业务页面，也不把历史违规纳入白名单。每个例外 MUST 记录精确 consumer path、dependency/import、owner、reason、review condition、expiry 或 retirement decision。
- 逃生通道不得通过宽域 lint disable、目录级永久白名单或无 owner 注释扩散。

## Adapter replacement and consumer preservation

Before replacing a library component or changing a shared adapter, the implementation
owner MUST trace reachable consumers and preserve their accepted value/null shapes,
event payloads and invocation count, callback/Promise failure behavior, slots,
imperative methods, selection identity, overlay mounting and keyboard/focus behavior.
Matching component names or a successful template compile MUST NOT establish API
equivalence. Unsupported props and fallthrough attributes MUST be checked against
the effective rendered consumer; a stale prop or a test matching commented code does
not prove that a required style or interaction still works.

Select the affected consumer seams for regression: for example input/clear, one
upload notification per action, failed validation, pagination slots, merged cells or
image preview. Execute the actual adapter and consumer path where possible; helpers
that bypass their integration do not close that seam. Shared visual changes MUST
also distinguish the shared surface/token owner from approved globally maintained
variants consumed by a feature. Theme verification MUST cover the affected persisted preference and
configuration states, including missing or stale theme values when reachable;
testing only a newly initialized profile cannot prove an existing user's state.

For source-based layout corrections, the owner MUST identify which surface belongs
to each semantic group before changing padding or wrappers. One enclosing card and
several independently surfaced cards are different compositions; using the same
primitive does not establish equivalence. A shared control's library defaults MUST
be checked in its rendered consumers, including effective size, typography, parent
background, value/clear behavior and accessible name. Raw design measurements retain
their own scale and source identity; project dimensions are not portable defaults.

For affected overlays, resolve the library container and content owners for height,
scrolling and safe-area inset. Verify that close, fields and terminal actions remain
reachable at the applicable constrained viewport and with content growth, and that
closing restores focus. Parent and child inset consumption MUST NOT silently double
the accepted safe area. A desktop resize or injected inset proves only that simulated
layout, not a physical keyboard, device safe area or native WebView.

## Components documentation and Registry

- 项目 SHOULD 维护人类可读的 `components.md` 或现有等价文档，记录组件语义、复用边界、必须状态、可访问性底线、准入规则和反例；不得镜像完整 Props、slots 或 events。
- 仅当存在 named owner、producer、非 LLM consumer（non-LLM consumer）、semantic version、executable validator、drift policy 和 retirement rule 时，项目 MAY 增加 JSON 或 YAML Component Registry。
- 同一 Registry MUST 只有一个人工维护格式。其它 JSON、YAML、Markdown 表格或类型投影必须由生成器产生或删除，不得双写。
- Registry SHOULD 只记录稳定机器事实，例如 component id、source owner、public import、status、semantic roles、required states、token groups、underlying dependencies 和 bounded exceptions。
- Registry validator MUST 至少检查 schema/version、路径 containment、重复 id/import、source 与 public import 可解析、声明目录覆盖、受限依赖边界、例外完整性和 stale source references。
- LLM 读取不是单独创建 Registry 的充分理由。若没有非 LLM gate，AI MUST 读取 `components.md` 与当前源码，项目不得创建声称机器权威的 sidecar。

## Optional token pipeline

- 简单项目 MAY 只使用 `DESIGN.md`、Semantic CSS variables 和真实组件源码。标准不得强制品牌、暗色主题、Component Token、token package 或独立构建链。
- 采用结构化 token 源的项目 MUST 声明 source format、supported subset、builder、generated outputs、validator 和消费方。在实际构建验证前，MUST NOT 声称完整兼容某个 DTCG 或工具版本。
- DTCG、CTI 或其它外部约定 MAY 作为格式与命名参考；项目 MUST 明确其实际采用子集。外部标准不得自动成为项目 token authority。
- CSS variables、TypeScript constants、主题文件和第三方 adapter 若声明为 generated，MUST 由同一权威 token 源重建并保持不可手改。
- CI MUST 重新生成并检查漂移；仅验证 JSON 语法不得证明 CSS、类型、主题或第三方 adapter 已同步。
- `DESIGN.md` 声明的每个视觉值 MUST 有对应 token 承载；组件不得用 fallback 默认值或字面量承载已声明视觉值（有值无变量）。Token gate MUST 按声明值清单覆盖核验声明值到定义的映射，缺失或 fallback 兜底按违规处理。声明值清单 MUST 是可枚举产物（如 `DESIGN.md` 的视觉值声明节或项目 validator 登记的清单）；清单不可枚举时不得声称覆盖核验。
- Token usage gate MUST 区分 Primitive、Semantic 和 Component，而不能只检查 `var(...)` 或禁止硬编码值。业务页面引用 Primitive、未准入 Component Token 或未知 token 时必须失败。
- Token gate MUST 拒绝未知引用、循环引用、Component 到 Primitive 的越层引用，以及 authored CSS custom-property self-reference；生成文件中不存在自引用不能证明手写样式没有自引用。
- 只有至少两个真实项目需要同步发布同一 token 边界，且版本、兼容、发布和回滚 owner 已存在时，才 SHOULD 抽取跨项目 token package。

## Page contracts remain separate

- Design Tokens 只拥有颜色、字体、间距、尺寸、形状、阴影、层级和动效等设计值；不得拥有页面信息架构、权限、状态机、交互流程或验收。
- Page/UI contract MUST 继续记录页面区域、组件选择、loading/empty/error/populated、responsive、权限呈现、交互和验收。
- Markdown 是默认的人类 UI 合同。只有目标项目已声明非 LLM consumer、schema、validator、drift 和 retirement 时，才 MAY 增加 Page UI JSON/YAML；Forgeway 不要求项目为 AI 单独建立该格式。
- Build、lint、token generation 和 Registry validation 只证明各自静态边界。responsive、theme、视觉和真实交互仍需对应 browser 或 desktop evidence；未执行项保持 `Not verified`。键盘专项默认不执行，缺少自定义键盘支持不判缺陷；仅在需求明确要求时核按键到达与实际焦点，直接聚焦目标或仅用鼠标打开不算可达证据。
- 声称视觉等价时，immutable evidence MUST 绑定当前实现 basis、任务拥有的截图字节和 viewport/state；baseline 与 candidate 不得静默覆盖。全图 RMSE、像素相似度或其它聚合图像指标是 diagnostic only，不能替代关键状态、可访问性、computed style 和 geometry 断言。容差必须来自页面合同或已接受基线，不得把某个项目的 `1px` 规则升级为通用常量。
- 像素基线须记录实际渲染引擎及版本、平台、视口和影响结果的环境项。环境不同先核对差异来源，禁止自动重采或放宽容差消除失败。对焦点等小范围反馈，用默认态和目标态做对照，验证反馈丢失时断言确实失败。只命中状态选择器不能证明反馈可见。
- 新增或改动页面，在实际页面入口逐个切换项目支持的主题，核对受影响控件的可读性、状态反馈和[公共实现来源](#component-reuse-red-lines)；默认主题截图、组件 Demo 或存在 import 均不能代替。只复验受影响的页面和状态。多主题、多视口或多状态报告须保留各自结果，判定和报告使用同一轮观测。项目声明自动执行的检查须核对工作流触发条件、实际命令和适用基线，区分本地通过、已配置和远端执行结果。
- 证据采集 MUST 到达真实可访问的目标状态或页面。为截图方便而使用不可达 DOM、拼接失真的 full-page capture 或静态 mock，不得证明运行等价；限制必须记录为 `Not verified`。

## Adoption and validation minimum

采用本标准的项目 MUST 在靠近实现 owner 的 adoption record 中声明：

1. UI owner root 与 public imports；
2. 受控组件清单与准入/退役规则；
3. restricted third-party imports、adapter roots 和 bounded exceptions；
4. `DESIGN.md`、feature UI spec、token source、generated outputs 和源码的职责边界；
5. Registry/token pipeline 是否 applicable；不适用时记录理由；
6. 原生全项目 UI 扫描及 check/CI 的必选绑定、项目原生 lint、registry、token generation、drift、type/test/build 和 runtime evidence 命令；
7. runtime evidence 的 basis、不可覆盖策略、关键状态/geometry/assertion 及聚合图像指标用途；
8. 当前 basis、逐端路由与渲染源清单、扫描覆盖数量及解析缺口（如 TSX、Vapor）、同一原生命令的合法和实质违规反例与 `Not verified` 边界。CLI 退出 0 或原生测试标记 PASS 本身不能证明全项目红线合规。

Implementation owner MUST 在新增公共 UI 组件、直接引入第三方 UI 依赖或新增 token 之前，先核对 adoption record 与当前源码。边界缺失、冲突或 stale 时进入 UI stop state，由 UI/Design System owner 决定，不得由实现 Agent 自行创建第二套组件层或 token authority。

## Shared motion and overlay lifecycle

For an authorized shared-motion change, the target project's Product/UI authority MUST
own preference precedence, unknown/capability-missing behavior and the affected state
matrix. Numeric timing, sampling, thresholds and cache policy MUST remain project-owned.
The implementation SHOULD map one application policy through route, teleported-library
and applicable scripted consumers while preserving loading indicators, positioning,
keyboard behavior and business requests. External embedded surfaces retain their owner.

Reusable module, shell and form/request-session lifetimes MUST be distinguished where
reuse or asynchronous preparation changes an overlay. Verification MUST cover the
changed close/deactivation/reopen boundary using the library's actual callback order;
old responses and completion events MUST NOT affect a newer session. First-painted
shell/mask/content, hit-testing, focus and perceived latency claims require matching
rendered evidence. Component fixtures and zero-duration declarations alone do not
establish those claims. Select only the criteria affected by the change.

For example, close an editor for A, open a new item or B, then let A's pending
validation, response or exit callback finish. Check the new fields, selection,
available actions and focus, including any state held by a nested picker.
