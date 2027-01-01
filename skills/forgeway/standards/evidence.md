# Evidence and Completion Standard

## 状态

| 状态 | 可证明内容 |
| --- | --- |
| `Declared` | 正式目标或决定存在 |
| `Source-resolved` | 固定 SHA 上的源码和配置链已定位 |
| `Automated` | 指定命令在记录环境执行并得到结果 |
| `Artifact-resolved` | 实际构建或生成物已检查 |
| `Runtime-resolved` | 获准运行路径被执行，并记录身份、环境和结果 |
| `Gap` | 已知不一致或缺失，具有 owner 和关闭条件 |
| `Not verified` | 所需证据缺失或不可访问；含义是未知 |

证据轴独立：Automated 不自动包含 Artifact 或 Runtime。项目 gate 决定每条 Requirement 需要哪些轴。

An absence claim MUST name the searched root, excluded paths, access limits and
actual source or invocation chain. A bounded miss proves only absence within that
scope; an unreadable credential, unavailable host observation or missing telemetry
MUST remain `Not verified`, not a global claim that a component was never configured,
loaded or used. Inspect the named target and its native manifests before proposing
contract or configuration changes based on absence.

Repository-state claims MUST name the observed checkout, branch/revision and boundary:
staged changes, unstaged tracked changes and untracked files remain distinct. A clean
tracked tree or synchronized ref MUST NOT imply another checkout or all local files
are clean. Retained ignored evidence is not a deletion target merely to obtain a
clean-state claim.

For client flows, the coordinator MUST evaluate project navigation, text entry,
submission and capture independently. A capture failure MUST block only claims
that require pixels; independently authorized semantic operations with satisfied
preconditions MUST remain eligible. A selected-project marker proves navigation,
not accepted text or a submitted message. Submission MUST require accepted input
and its own application postcondition. Non-interference and cleanup evidence MUST
remain specific to each operation.

## Cross-target regression and artifact identity

For content fingerprints, declare the included and excluded input classes and bind
application source, test assets and relevant configuration to their respective
results. Task feedback, logs and generated evidence MUST NOT change an application
source fingerprint when they are not execution inputs; do not exclude configuration,
fixtures or other bytes that affect the claim merely because they are ignored or
generated. When a fingerprint implementation is introduced or changed, verify that
changes to relevant inputs alter the appropriate identity and that writing an unrelated
record leaves it stable. A previous fingerprint remains bound to its original scope;
do not rewrite it or infer byte equivalence from a changed digest alone.

When reusing tests across branches or runtimes, record the original test identity,
explicit target/source root, resolved dependencies, adaptation and excluded cases.
Preserve the original behavioral assertions; direct invocation of an old hook proves
only that function, not destination-framework lifecycle dispatch. A known failing
source and corrected source SHOULD be compared under the same applicable oracle.
Separate assertion failures, harness incompatibility and unexecuted cases; keep raw
runner counts and exits alongside the interpretation, without counting failed
assertions as independent defects or omitting lifecycle exclusions.

For a built client, bind source plus relevant uncommitted patches, toolchain,
environment, native configuration, artifact hash and embedded identity before
reusing build or runtime evidence. A filename, version label, old build directory or
special-purpose patched package MUST NOT establish correspondence with the complete
current checkout. Package inspection does not establish which bytes a device loaded;
installation/loading and business behavior retain their separate evidence axes.

Report Mock, real-service and installed-host results against their respective
versions. When the target device still runs an older build, keep the new build’s
device result unverified. For distributed updates, cover eligible, incompatible and
legacy clients under the project’s platform/runtime/base-version rules. Verify the
offered artifact or absence of an offer, then verify rollout inclusion, exclusion
and recovery on the deployed service and the client that actually loaded the result.

## Project test asset ownership

Verification MUST treat the target application's source and runtime configuration as read-only. Test plans,
cases, executable tests, harnesses, synthetic data, fixtures, Mock rules, adapters,
test dependency/configuration files, temporary profiles, logs, recordings and reports
MUST be maintained in a project-adopted test workspace. A separate Git repository is
the default; an explicit project/user decision MAY place the workspace in the same
repository, provided its test assets, dependencies and runtime are isolated from
application source, public resources, ordinary development configuration and release
artifacts. A directory or ignore rule alone does not prove those boundaries. Verify
the selected roots, dependencies, entry points and release boundaries. Business ownership stays
with the target's accepted Product/UI/API authorities; it does not determine storage.

Keep reusable test cases, scripts, fixtures and test configuration in their adopted
test workspace. Default one-off run reports, logs, screenshots, recordings and raw
evidence to a verified ignored `.codex/` location in that workspace, rather than
maintained `docs/`. An explicit user or project requirement for a durable report
may select another authorized location. Do not move or delete historical records
without tracing their consumers and obtaining the applicable authorization.

Bind each test run to the exact target source checkout, source revision,
relevant dirty hashes and test-workspace revision or content identity. Resolve the source path
through an explicit argument or task-local setting; read the real implementation
rather than maintaining a copied production implementation. Keep credentials outside
fixtures and retained evidence. Retain stable case IDs and affected-consumer coverage.

Checks sharing mutable fixture/output directories MUST use supported isolation or
coordinate exclusive use of those paths before running. Do not run competing suites
in the same checkout merely because their callers are separate sessions. Preserve
the first failure and distinguish a shared-fixture race from product assertions;
a serial pass does not prove the runner is safe for concurrent use.

Verification MUST NOT inject test dependencies, fake API implementations, synthetic
records, demonstration notifications, debug controls or Mock middleware into product
source, development configuration, public resources or release artifacts. Select
an authorized external interceptor or isolated test runtime. Missing runtime support
keeps the affected check Not verified; it never authorizes modifying the application
to make a test pass. A user restriction on Mock overrides all Mock fallback guidance.

A stopped interceptor does not prove cleanup. Check for its hooks, saved fake data,
shared or persistent caches and rendered samples; remove only explicitly authorized
synthetic entries and verify the original response and target state. Preserve real
business data, authentication and unrelated settings. Existing asset migration must
trace its consumers and update discovery and external execution together within the
explicitly authorized scope; a test-content prohibition does not authorize silently
deleting an existing suite or skipping its checks.

## Test and review intent

In Forgeway projects the current agent owns execution and result collection. Resolve a compatible verifier or reviewer using the host's available capabilities. Reuse the project's cases, fixtures and runner. Fix the basis to the requested revision or, by default, the current checkout including relevant uncommitted changes. An explicit request for a plan, cases only or review only limits the work accordingly.

| User intent (examples) | Scope and result |
| --- | --- |
| Test current work (测试、测一下、验收一下) | Execute the current task's cases, directly affected paths and necessary failure branches. For user-visible behavior, exercise the relevant user journey. |
| Regression (回归、回归测试) | Include affected consumers, nearby workflows and relevant previous defects. Use the change impact to select existing cases. |
| Full (全量测试、完整测试、全量回归) | Execute the entire existing test plan for the named system, clients and environments within authorization. Reconcile its inventory with passed, failed, blocked and unexecuted cases. If the inventory is incomplete, report what ran and the coverage gap. |
| Boundary (边界测试、异常测试) | Exercise limits and transitions with explicit expected outcomes, e.g. empty/one/full page, just before/at a threshold, duplicate actions, disconnect/reconnect. |
| Failure and race-condition testing (异常与竞态测试) | Combine business actions, timing and recoverable failures to challenge invariants such as single submission, retained input or correct navigation. A separate request concerning access control or security requires its own scope. |
| Failure-focused test additions (补测试、只加测试) | Apply [failure-focused test design](#failure-focused-test-design) and keep product fixes in a separately authorized implementation. |
| Expert review (专家审查、代码评审) | Default to this task's diff and directly affected consumers and contracts. When explicitly reviewing all local changes, or when there is no reliable narrower task boundary, include staged, unstaged and new non-ignored paths, not the repository at large. Respect an explicit revision or range. Expand only on request, an applicable gate, or a traceable dependency. Use an available, authorized independent reviewer or label the result self-review. |

Preserve combinations: “移动端全量回归并做边界测试” selects the complete mobile plan plus relevant boundary cases; “专家审查并全量回归” requests both outputs. A repetition count applies to each specified scenario.

### Optional scope clarification

Ask only when plausible interpretations materially change the work and context does not settle the choice. Ask about the unresolved dimension alone. If the user already said “全量”, keep full depth in every option. For example, if both clients changed and the target of “完整跑一遍” is unclear, offer both affected clients (default), employee only, or mobile only. Show the actual default, its rationale and the 30-second response window before starting it.

Use a host-native choice dialog when available. During the window, prepare only common work such as identifying builds, cases and prerequisites. On reply, apply it once; on timeout, check for a pending answer before selecting the displayed, already-authorized default. Record the selected scope and whether it came from the user or the timeout. A later reply steers remaining work without duplicating completed cases. When the host can continue asynchronously but lacks a dialog, use the same visible choice in chat. On a blocking-only host, offer the choice without promising automatic continuation; if asking is optional and an authorized default is clear, state the assumption and proceed.

Timeout resolves optional scope preferences only. A required decision, missing authority, permission to change production or destructive action remains pending. Reuse the project's evidence policy for simulator, Mock, live gateway and device results. Product defects go to implementation; the verifier reruns the original failing case and affected regression on the corrected basis.

## Incremental verification and stopping

日常修改按影响范围增量验证，正式发版前全量回归。先核对已有结果，再决定需要执行哪些用例。

| 场景 | 验证范围 |
| --- | --- |
| 颜色、间距、图标尺寸等局部调整 | 受影响页面及相关交互，包括点击范围和反馈 |
| 单页业务修复 | 当前模块及关联业务流程 |
| 公共组件、分页、缓存 | 共享实现和受影响的直接、间接调用方 |
| 全局认证、路由、网络请求 | 核对跨模块影响，覆盖受影响的入口、主流程和异常恢复。影响遍及全应用时全量回归 |
| 正式发版前 | 对最终候选版本核对项目全量回归和生产产物验收，已有适用于该版本的有效结果直接复用 |

- 构建完成后核对产物完整性，并使用交付产物验收受影响的关键页面或入口。已有同一产物的有效证据可直接复用。
- 只有原始记录显示验收器可能读错对象、解析出错或取样时机不对时，才保留原失败，用同一原件按原验收条件独立复判。产品不符就修产品；确认验收器误判才修验收器，再验原合格样本通过、坏样本仍被拒绝。证据不足不改判，不重跑无关项；不放宽原门禁，不用复判代替部署或真机证据。
- 本地构建、打包、普通提交或工作区干净本身不触发全量。候选版本变化后，重新判断证据适用性，补齐失效或缺失的覆盖。项目要求整套结果绑定同一版本时，遵守该门禁。
- 续作、交接或修复后，先回读现有用例与证据。只验变更影响、上轮失败及必要证据缺口。大任务分批验，局部改动定向验；禁止每批或每处修改后默认全量复验；同一验收项的预期、目标与运行条件仍等价，且有依据确认未受变更影响时，直接引用已有通过证据。记录原基线与本轮适用理由，不把旧结果记作本轮实跑。
- 影响判断覆盖共享组件、配置、依赖、规则版本和受影响调用方；不能证明等价，就定向复验该项。路由可达不等于业务通过、Mock 不补真实环境证据。除正式发版前外，仅在用户明确要求、到达项目必选门禁，或影响确实覆盖全范围时做全量，并说明依据；不提前在每批重复跑正式门禁。
- 按实际执行的用例判断范围。选例推及全部套件时，先核对全量条件。条件不成立就缩小到受影响项，直接调用原生命令也适用。证据足够即停，同一尝试没有新信息时换方法，不重复搭建环境或保存相同证据。

### Verification levels

1. **正常正确性。** 按受影响的 UI、API、SQL 入口验展示与操作、契约响应、数据归属和持久化结果；写入类按需独立读回。
2. **稳定性与性能。** 按影响验证弱网、多标签和关键状态恢复；按项目预算测量 CPU、内存、长跑稳定性与[代表性负载](system-benchmarks.md#持续吞吐与积压恢复)。长跑、压力测试或 10 倍流量只在对应风险、发版门禁或新容量承诺需要时执行。
3. **输入异常与边界。** 用有效边界和超界对照核类型、大小、取值、错误映射、权限和拒绝后的状态；不把失败当空结果，也不留下非预期写入。
4. **意外环境故障。** 例如 503、离线、断电、数据库不可用。停止有风险的动作，给出适用的安全提示，不作破坏性兜底。已接收或已入队不等于已持久化，结果未知不报成功。按合同保留草稿、标识允许保留的旧数据，并核对已确认持久化的数据不丢不坏。用户提示不直出内部异常；诊断留脱敏原因。不默认自动恢复或重放，合同允许且确有需要时才按[安全重试边界](code-design.md#errors-observability-and-performance)有界执行。

日常测试和回归选第 1 至 3 层受影响的用例，不等于全量回归或全套压测。先验第 1、3 层，再跑第 2 层的重型测试；数据和权限正确性不能为性能让步。第 4 层的真实故障演练仅在有明确恢复承诺、涉及关键风险链路或变更触及对应故障路径时，使用授权隔离环境执行；区分不支持、未执行和实际结果。

## Long-running task focus

- 沿用已有计划或验收记录，只保留当前主目标、通过条件、已验基线、阻断和下一项，不另建平行台账。先定本批要交付的主结果，按变更与风险组织验收、测试及对照：页面看展示和交互，接口看受影响契约及调用方，业务模块看关键流程及结果回读。共用改动合并验证，不把三层都机械跑全。优先关闭影响关键流程或交付的差异；不阻断的细小差异集中处理，不因一个视觉微调重跑未受影响的提交、回读或完整双端流程。
- 每批开始前定一个可核查的产出和复查点（时间、尝试次数或执行额度均可）。用同一合成夹具、隔离环境和已固定的对照基线合并同类检查；每批结束只记录新增通过、修复、仍缺证据或具体阻塞，不用命令、截图、提交数代替进展，也不以汇报频次代替推进。
- 相同失败再次出现却没有新信息，不再原样尝试。先区分产品、夹具与工具故障，再用单个代表用例或最小检查证伪新假设；没有获准的等价路线就标明这项受阻，继续同一主线内可独立完成的工作。入口、业务断言和真实目标分开计数；仅采集对当前判定必要的日志片段或图像，不重复回读整段历史。
- 输入按当前目标、影响范围和证据缺口读取；已有有效记录直接引用。日志优先返回错误、必要前后文及原件位置，批量操作向主任务回传结果、失败项与证据位置，原始材料按既有证据规则保存；按用户要求完整交付文件。需要原件判定时定向读取，不因限额截掉关键反例。
- 交接或长上下文续作时，沿用当前目标、已验基线、产物身份、失败原因、未完成项和下一项。若有失败后撤回的方案，简记方案、失败原因和重试条件。先读此记录再补必要上下文。独立交付切片可用新的执行上下文；同一未闭合切片因上下文不足换会话时，确认原执行者已停止并按现有交接规则续接，不重扫已验范围或另起竞争执行者。必选验收不因为分批而省略。

## Native test execution

1. 计划：确定目标、当前 SHA/工作区、影响面、风险、环境、工具、排除范围；小改动不用另写计划文件。
2. 用例：从原始需求、接口、已确认 UI 或可靠回归建立独立预期。记录前置数据、动作和可观测结果；只选适用的成功、失败、空态、权限和边界。预期未知不能用实际值补写。
   - 修改测试、夹具或基线时，先区分合同变化、产品缺陷与测试错误，核对保留的断言和覆盖范围。不得为通过而降低预期、跳过失败或只跑未改动的用例。
   - 高风险修复或补漏验时，按独立预期写回归断言，验证同一断言在旧版因目标缺陷失败、在修复版通过。旧版不可复现或另有未覆盖的关键防线时，用隔离的单因素反例检验对应断言，保留合法对照；缺少旧版实证须说明，不把反例当成原故障复现。
   - 涉及[状态竞争](code-design.md#errors-observability-and-performance)时，只选能改变结论的事件顺序。控制触发与放行，核对实际送达顺序；在关键中间态和终态分别断言可见结果、数据归属和副作用次数，不能只看请求成功或最终页面。
3. 执行：调用项目原生命令或获准宿主工具，隔离数据。对未知或未完成提交，按适用性验证原请求不重复、其他独立动作仍能触发，并分开核点击、请求发出和业务完成。
   - 必选前置失败时，不启动依赖它的回归或压测，标记为受阻；独立用例可继续。修复后先复验前置。
   - 对「不存在／未触发」的断言，先绑定实际目标并用适用的正对照证明测试可命中；禁用配置本身没有目标时，用对应启用用例作对照。不能因找错选择器、角色或夹具而通过。
   - 改 CLI 入口、启动器、安装或更新链时，从用户实际使用的命令验受影响的参数及结果，覆盖项目已支持且受影响的别名、软链或安装路径；源码直调、构建、安装及实际执行分别取证。
4. 回读：保存实际命令、基线、用例结果和证据位置，分开通过、失败、受阻、未运行和明确排除。Mock、静态、构建、真实接口和部署互不替代；按[增量复验](#incremental-verification-and-stopping)区分本轮实跑与沿用证据。

## Failure-focused test design

- 固定被测函数及实际调用链，列出适用的失败情况，包括无效输入、空值、边界、错误类型、网络失败和竞态。依据实际调用、数据和运行条件，综合后果、发生可能性和影响范围排序；缺少证据的判断标明依据和不确定性。
- 选取会改变验收或发布结论的场景，用现有框架和稳定入口编写测试。除项目门禁或用户明确要求外，不固定数量。保持产品实现原样，按[原生测试执行](#native-test-execution)运行，报告通过、失败和缺口；区分产品缺陷与夹具或环境问题，逐项给出修复建议。

## Functional acceptance inventory

Forgeway owns these common acceptance rules. A testing capability consumes the
applicable workspace standard and owns test design, execution and qualified results;
the target project owns its business oracles, inventories, cases, fixtures, run logs
and evidence index. Existing project case IDs MUST be reused. Execution guidance
MUST NOT create a competing standards or project-results ledger.

Before whole-application acceptance, the verifier MUST freeze a finite inventory of
registered pages and actual entries, business operations, roles/permissions,
interactive controls and options, configuration branches, cache/state, native
capabilities and interface definitions. Interfaces MUST be counted by definitions
and request operations, never by API-file count. Static references, confirmed retired
assets and unresolved assets MUST remain distinct; no static reference found MUST
NOT establish retirement. Dynamic or otherwise unparsed scope MUST be disclosed.

The project MUST preserve stable IDs and trace interface → request wrapper → shared
component/state/cache → page → operation → case, including indirect consumers.
Generated inventories MUST bind source hashes, extraction scope and limitations.
For business-acceptance verdicts, business meanings and expected outcomes MUST
reference accepted Product/UI/native API authorities. For existing-project
regression or exploration, cases MAY instead bind a current-behavior baseline or
provisional inference to the inspected source/interface/page evidence, following
[the existing-project default](ai-e2e.md#existing-project-default). Freeze and label
that basis before execution. A baseline pass proves regression consistency; an
inference pass supports only that hypothesis. Neither establishes business correctness
or approves a business rule. Missing documentation alone MUST NOT block independent
safe checks; unresolved meaning MUST withhold only the dependent business verdict.
Unknown authorization, unsafe effects or denied environments MUST still stop that
operation. Accepted decisions prevail over inference, and contradictions remain
findings rather than automatic rebaselines. A frontend wrapper MUST NOT become the
backend wire authority.

The target project's catalogue check SHOULD validate ID uniqueness, asset/case references,
declared coverage obligations and source/extractor drift. Its result MUST remain
structural evidence, separate from case execution and runtime acceptance.

Every case MUST bind role/project, prerequisite data, ordered actions, expected
request and rendered outcome, necessary independent readback, cleanup and evidence.
Large combinations MUST use a declared role/project/data/configuration/loading/error
and risk matrix rather than claim infinite exhaustiveness. Whole-scope acceptance
MUST reconcile every included page, interface, control and option; opening a page or
clicking once MUST NOT establish its functional acceptance.

Applicable shared-session checks MUST include first login after cache clearing,
relogin/account/identity changes, project changes and A–B–A, page return, empty/old
cache, slow/failed/out-of-order responses, permission allowance/denial, duplicate
operations and recovery/retry. Changes to interfaces, request wrappers, authentication,
project selection, cache, response parsing or timing MUST resolve affected direct and
indirect callers before selecting regression scope.

For latest-intent navigation or results, use distinct destinations or records, deliver
the older response last while its handler can still run, and assert both the final
state and every navigation or write. When reporting a browser receipt, name the UI observation and the data source. If the source was synthetic or its provenance is unknown, record real-service behavior as unverified. An earlier response still pending leaves the late-delivery claim open. For cached switching, exercise first entry,
return to a cached item and a burst of selections. Measure input to selection,
request start/end and target content update separately; record request counts and
the final selection. Local timings are observations unless the project owns a budget.

For repeated release or recovery checks, reconcile the agreed host, scenario and round against actual case outcomes. Keep the initial failing run and the later candidate on their own build and policy basis. A reload claim needs a new main document, navigation evidence, the executing build identity and usable target content. Record manifest-only loss separately from a whole client going offline and returning online.

For asynchronous forms, bind a receipt to the initiating operation and record. Switch to a different target while the old result is outstanding, release it and observe both forms. For media, capture the intended resource before a fallback can replace it. Verify its response and decode separately from the user's ability to continue with the fallback.

For operations with a durable submission key, exercise a lost reply after commit
in an authorized isolated environment. Query by the original key, replay according
to the contract, and compare row identities and durable effects. Include a changed
payload with the same key and distinguish pending from completed. For scoped access,
use the same fixture across allowed, read-only and out-of-scope identities; compare
service decisions, visible actions and readback for unintended changes.

Case results MUST retain PASS, FAIL, BLOCKED, NOT RUN and N/A independently, with
missing required evidence labelled `Not verified`. These case labels do not replace
delivery metadata Verdict enums. Reports MUST state each denominator, failures,
blocked/unexecuted cases, residual risks and exact recovery conditions. Source,
synthetic tests, Mock, real services, H5, physical devices and builds MUST retain
separate evidence; HTTP 200, a toast or a test count MUST NOT establish a business
journey. Completion requires entry → action → request → UI feedback → necessary
independent readback → cleanup. Production testing MUST NOT imply authority to send
notifications, alter real business records or delete data. Defects retain the original
failure; authorized repairs require the original scenario and affected-consumer retest.

When claiming a new regression guard, verification MUST show that the original
error is rejected for the intended reason and a structurally similar valid case
passes. Missing real or safely reproducible evidence MUST keep the corresponding
claim `Not verified`; a synthetic counterexample MUST NOT be presented as a real
historical incident.

Generated file/module dependencies MUST remain separate from exported-symbol
consumers. A file import MUST NOT establish callers of every export; symbol, alias,
namespace member and callback evidence MUST retain their resolution boundary.
Source-derived case scaffolds MUST retain their labeled baseline/inference basis;
business-acceptance verdicts MUST remain provisional until accepted business oracles
supply the required outcomes. This does not block independent safe regression or
exploratory execution.

Case PASS claims MUST identify the assertions actually executed. An intercepted
request or syntactically usable URL alone MUST NOT establish service reachability
or method/path/payload/response conformance; conformance requires an independent
accepted oracle. A runner that owns failure signaling MUST return a failing status
for failed assertions.

Reruns of target-project inventories and mutable result indexes MUST reconcile the
current case IDs without resetting manual results, investigation notes or
owner-specific recovery conditions. Retained verdicts MUST preserve their original
source/environment basis; changed or missing bindings require explicit invalidation
of current applicability or a blocked index update while preserving the previous
evidence. Mixed records MUST delimit tool-owned sections. Evidence writers MUST
refresh digests only for their declared, owned mutable outputs and validate retained
evidence bindings before accepting a new index. Immutable PackageManifest, Attempt,
Observation and Receipt records follow their existing contracts; do not rewrite them
or refresh their digests to carry a prior verdict forward.

## Runtime prerequisites and entry attribution

Before expanding runtime acceptance, resolve the applicable source/artifact/loading
binding, authorized identity/project context and available prerequisite data. Keep
source checks and independent read-only diagnosis eligible while a device/package or
write-operation prerequisite remains unresolved; follow the project's accepted order.

For a missing feature entry, trace the project's actual chain from identity and project
binding through application authorization, delivered configuration, client filtering
and route resolution, where those stages exist. Correlate actual responses with the
rendered entry; do not infer a server configuration cause from a client empty state.
Normal-entry reachability and direct-route behavior are separate claims. A working
deep link MUST NOT close a missing normal entry or authorize changing permissions.

Select acceptance actions from the project's accepted business scope under
[Business Scenario Standard](business-scenarios.md#applicability-and-authority), not
module names or the mere presence of API methods. Unresolved editing, publishing or
administrative actions MUST NOT become migration defects or automatic feature work;
independently authorized baseline checks may continue with their qualified verdicts.

Where applicable, begin with an existing non-empty read journey through entry, query,
filter/paging, detail and return, including the affected identity/project switches.
Empty-state evidence does not replace that journey. Select writes only with the
authorized role, object, initial state, expected effect, independent readback and
cleanup; synthetic-data labeling follows the target project's policy. External
service or device claims require matching object/time-window observations and the
applicable service/device result, not only a UI value or successful request.

## Reported-defect closure

For a reported runtime defect, verification MUST bind the original entry, action,
role/data context and effective source/runtime identity to its failing operation.
For API failures retain the sanitized method/path, parameter placement and
non-authentication values, response and resulting page state. A plausible source
defect or a different failure MUST NOT be reported as that incident's root cause.
If the original operation cannot be reproduced or its evidence recovered, retain
the incident as unresolved while crediting independently verified repairs. Repeated
repairs under the same unverified explanation require a new discriminating check,
not another equivalent patch or larger green suite.

Fixtures used for interface acceptance MUST discriminate the contract conditions
under test, including identifier mapping, parameter omission/emptiness and response
field meaning when applicable. A path-only success responder or correlated fields
can support UI simulation but MUST NOT establish interface conformance. Include a
valid counterexample to each proposed shortcut; absence of child objects, for
example, does not establish absence of directly attached records. An accepted
missing parameter is not a defect merely because another branch requires it.

Compare the original object and expected outcome against an independent readback
on the candidate. A changed total or a new event cannot establish that the original
record changed. If the expected behavior changed, identify the accepted decision
before changing the assertion. A matching edit to code and test proves no such decision.

Closure MUST reconcile each affected consumer's actual journey and distinguish
list/detail, selection, confirmation and required persistence. A selector pass
MUST NOT close its parent list or a saved-result assertion. A newly observed
counterexample makes only the affected current acceptance claim stale or failed;
retain the old observation and rebind its dependent cases and review. When
resuming, reconcile later evidence and corrections across linked reports before
stating that real verification never occurred or that an old pass is current.

## Evidence 最小字段

本节用于研发、审查和交付证据；[普通文件上传](../tooling/operations/README.md#操作与回读)不因文件属于产物或截图而自动成为正式证据。同一已绑定且确认未变的产物复用已有 SHA-256，不重复计算；字节身份未建立或存疑时，仅补足所需校验。

- 固定 repository identity 和 commit SHA。
- Requirement、Task 或 Change 引用。
- category、status、执行 owner、环境类别。
- 对命令：相对 cwd、argv、开始/结束、被测命令的退出码和日志哈希。管道、记录器或清理步骤的成功不能代替被测结果；无法回读原结果时不判通过。阻塞或未运行时不伪造日志。
- 对产物：类型、路径/locator、identity、version 和 SHA-256。
- 对 runtime：目标环境、身份类别、请求/页面/事件结果和可复查 locator。
- Gap、限制、下一步和关闭 owner。

## Verdict

- `Pass`：全部 required gates 为 `pass`，且每个 gate 都有自己的 Evidence ID；关键 Gap 已关闭。
- `Fail`：必选检查已执行且失败，或合同矛盾未修复。
- `Blocked`：仅当明确环境/权限阻止执行并记录 `ENVIRONMENT_BLOCKED`；相关轴保持 `Not verified`。
- `Partial`：已有部分结果但未满足 Pass/Fail；包括 `partial`、`not-run`、adoption mode，或 Portfolio 中的 Blocked 项目。

`not-run` 表示没有执行，`partial` 表示执行或取证只覆盖了部分要求，二者不得互换。Project gate MUST 聚合声明该 gate 为 required 的 component：全部 pass 才是 pass，任一 fail 为 fail；混合结果为 partial。不得用扁平 `evidence_ids` 同时证明多个 1.1 gate。

1.1 中每个 campaign/project required gate 必须至少由一个 component 声明为 required，且不得为 `not-applicable`。Required gate 的 `pass`、`fail`、`partial` 和 `blocked` 都 MUST 绑定非空 `gate_evidence`；只有 `not-run` 可以没有 attempt evidence。同一 project 或 component scope 内，一个 Evidence ID 不得跨不同 gate 复用。

文档、评审或源码存在不能替代测试；构建不能替代运行；本地运行不能替代部署和生产。

## Rule adoption evidence

When maintaining standards or Skill instructions, MUST freeze the original request,
project rules and preserved behavior as the oracle before judging candidate output.
Inventory existing rule owners first; record coverage, overlapping references and
actual gaps in the existing maintenance result. A rule written, distributed or read
is not evidence that the AI followed it.

For claimed behavior, select bounded positive and negative examples from a real
project with fixed source/diff and accepted authority references. Test both detection
of a demonstrated violation and preservation of a permitted neighboring behavior:

| Concern | Evidence to inspect | Legitimate neighboring case |
| --- | --- | --- |
| Duplicate implementation | Existing public owner, reachable consumer and proposed/actual copy of the same responsibilities | Similar markup with different business ownership, or composition/variant using the shared owner |
| Unsupported inline feedback | Original accepted copy/type/timing, current change scope and actual added presentation | Feedback already required by the accepted Product/UI contract |
| Unsupported retry | Accepted recovery contract, actual retry trigger, limits, idempotency and effects | Explicitly accepted bounded retry; its presence alone is not a defect |

Missing accepted authority MUST remain an unresolved verdict, not an inferred defect
or approval. A controlled mutation of a real sample is a synthetic counterexample,
not a historical incident; retain that label and never inject it into application
source. Preserve case provenance, source/installed/loaded identity, input and actual
actions, expected versus observed decisions, false positives and missed detections.
An AI answer correctly describing the action proves only that observed decision;
implementation compliance requires the resulting diff and applicable verification.

Source review can establish an import/call relationship, but interaction, performance
and business effects require actual target observations. Report unexecuted layers as
`Not verified`; no keyword scan, green count or small selected corpus establishes
general effectiveness. Reuse unaffected evidence with a basis/impact rationale;
changed authority, rule or relevant source invalidates the dependent verdict.

## Reuse one build project

- 先核对仓库、工作树、分支、目标提交和在途改动。基线匹配时复用原工作树，同一工作树只允许一个写入者。已有写入者时由其续办，确认其停止后才能接手。只读复审不默认新开分支。
- 仅在基线冲突、并行写入冲突或确需独立验证时，经授权用同仓分支或 worktree 隔离，不覆盖在途改动。开发、诊断、验收和构建 MUST 复用选定的项目及原生入口。MUST NOT 因版本、平台、环境、轮次、重试或执行者变化复制工程、新建构建项目或重复导入、打开、注册项目。分轮输出放在项目规定位置，不作为项目打开。
- 先复用有效证据。仍需执行时，只核对任务涉及的依赖目录，按清单、锁文件、工具链和安装配置确认所需依赖可用，必要时核对本地归档和原生模块。仅在依赖缺失、失效、不兼容或明确要求干净安装时重装对应目录。优先用缓存，允许联网时按需补缺，避免先强制离线试装再重装。不同工作树不得共用可写的安装目录。
- 三端验收先核对[设备占用与 Mock 包完整性](../tooling/operations/device/references/simulator-operations.md#device-ownership-and-mock-packages)，只清理本任务创建的资源。iOS Mock 验收包统一走[项目专用入口](../tooling/operations/device/references/simulator-operations.md#ios-simulator)。安装前校验完整基座和资源，批量验收前核对安装内容、冷启动、页面回执、截图与崩溃记录，隔离正式构建和在途验收。
- Android、iOS 和 HarmonyOS 测试按[模拟器复用顺序](../tooling/operations/device/references/simulator-operations.md#reuse-existing-simulators)选择实例。优先沿用已启动且符合要求的设备，不因切换用例或重试而重复创建或启停模拟器。 新 iOS 任务先按上述运行时规则筛选，再复用实例。保留指定版本、兼容性矩阵和进行中的验收设备。
- 复验记录 MUST 能追溯到原项目、实际工作树和提交。构建工具无法复用项目时，只暂停受影响的构建并记录具体限制，禁止另建工程绕过。
- 前端、后端和客户端在构建、生成、打包或重验前 MUST 检查同一目标的现有输出和回执。按实际源码及相关未提交输入、依赖锁、工具链、影响结果的配置、构建目标和所需验收覆盖核对身份。现有产物或证据完整且适用时直接复用；仅在输入、目标或所需证据变化、缺失或失效时执行受影响部分。一次正式构建的已核验输出应供后续打包、验包和装机验收复用。

## Delivery readiness and recovery

- 构建和装机复验先应用[构建项目复用](#reuse-one-build-project)。

- 交付 MUST 对齐最终 basis 与项目已有的格式、静态、类型、构建和测试门禁，按目标及授权
  判断适用性。开发期不默认启动独立构建；构建仅在已授权的交付/发版要求或显式请求时
  执行。命令来源与未运行/受阻项如实记录，不能关闭检查、降低断言或移除必测项制造通过。
- 独立安装或构建的交付物 MUST 以实际分发目录或解包后的内容核验完整性；已安装环境或带缓存的安装通过不能替代实物检查。若声明随包交付本地依赖归档，核对依赖清单、锁文件（或发布清单）和实际归档的路径与校验值。变更分发或归档校验时，在隔离副本中验证缺少一项必需文件会被门禁拒绝，不改原交付物。
- 提交或交付说明 MUST 关联功能/缺陷和准确变更范围，说明行为变化、验证层及剩余风险；
  影响安装、配置、API 或使用方式时同步原文档。聚焦当前授权变更，保留无关 dirty work。
  声明源码通过不等于已提交、已推送或已发布。
- 工作树内修好不等于目标分支已交付。先查目标引用是否包含修复提交；若为拣选、压合或等效实现，则核对对应差异。再在目标提交对应的原入口复验失败场景；原故障发生在构建或安装产物时，须用目标产物复验，源码运行不能替代。目标不含修复时标为「未集成」，优先找回原提交而非重写；已包含但缺运行证据时标为「目标未验证」。
- 获准提交时核对实际暂存差异，只提交任务内文件或改动块。无关内容已暂存时停提交，不擅自清空；混合文件不能整份纳入。提交后回读提交内容与剩余改动，不扩大推送授权。
- 获准同步分支前 MUST 固定源与目标的引用、提交和待集成范围，并核对发布状态、已有合并拓扑及占用的工作树。同步后回读实际引用和差异，保留目标外的内容。共享历史改写、强制推送以及可能丢失业务语义的冲突须按各自授权处理；冲突影响未明确时保留现场并停止相关集成。
- 获准清理时，先只读预览，分别判断工作树目录和分支能否移除。预览须枚举未跟踪和被 Git 忽略的文件（如用 `git ls-files --others --ignored --exclude-standard -z` 查 ignored 路径），并核对必要产物与证据；普通 `git status` 为空不代表可以清理。目录内的必要产物与证据须迁至删除范围外，更新原引用并读回验证后，才能移除目录。
- 每个待移除工作树（含 detached）的 HEAD 均须包含在本次清理后仍保留的已确认持久引用中；仅记录 SHA 或依赖该工作树的 HEAD/reflog 不算保留。工作树仍被使用、含未提交改动，或提交、产物与证据的保留无法核实时，不移除目录。
- 分支删除另行检查：仍被使用、其提交未包含在其他确认保留的引用中，或无法核实时，不删除分支。不能用拟删除的分支证明自身或工作树提交已保留。保留分支不能挽回目录里的未提交内容或被忽略的证据；不得强制清理绕过这些检查。
- 部署适用时 MUST 在原发布记录确定包/环境身份、前置检查、发布后验证及回退触发条件、
  owner、目标与方法；对配置和数据影响按 [数据恢复](interfaces-and-data.md#data) 单独
  核对。验证包括原生健康信号和受影响关键业务读回，不把进程存活当作业务成功。
- 发布、安装、回退计划或命令的存在不证明其执行。实际操作及恢复按授权分别取证；未经
  演练的回退/恢复可记录为方案，不能写成“已验证可用”。灰度、高可用及生产演练仅在
  项目明确需要和相应授权时适用。

## Browser testing without foreground interruption

For browser actions, start with the [operation profiles](../tooling/operations/README.md).

Choose an available, authorized route that can verify the required target and
state without interrupting the user. Prefer a task-owned background surface for
automated checks; no browser, driver or headless mode is mandatory. If that route
fails, switch to an authorized equivalent (for example, an isolated browser or
the host's browser or computer controls) rather than retrying a broken route.
A visible browser on an isolated desktop does not count as taking over the user's
foreground. Host-supported locked use is an option only if already enabled and
authorized. Get approval before taking over the user's foreground or expanding
device, account or data access. Where users specify the actual browser or device
as part of acceptance, a different surface is not equivalent.
Apply the [short browser rules](../templates/project-agents-rules.md) for acceptance. Use the built-in browser's effective default viewport unless
acceptance specifies dimensions; for an isolated Playwright context use the accepted
matrix or one representative viewport. Read back the effective state.
For an existing local user browser, use its current viewport without resizing or
blocking ordinary inspection on a size mismatch. Only an explicit responsive or
exact-viewport acceptance requirement makes another size necessary; use an
authorized isolated surface when allowed or mark only that dependent claim
`Not verified`. Do not add unrequested breakpoints or silently replace a user-fixed
local surface. The verifier MUST identify any cross-tab effects and record the
final state; it MUST NOT claim task-level isolation for a shared setting.
A viewport size alone does not prove a physical device or its browser configuration;
report those acceptance layers separately. Evidence for motion, flicker, loading or
state transitions MUST record the actual interaction on the selected surface.
Extracted frames and static views can support analysis but cannot establish a
continuous behavior or a post-fix result.
When verifying hover feedback or a cursor change, move the pointer on the target page and check the element actually hit and its visible feedback or resolved cursor. A recorder-drawn pointer shows location, not the browser's cursor.

Unless the user authorizes foreground interaction for a specific target and scope,
execution MUST preserve their active app, window and selected browser tab. This
includes indirect effects from clicks, `window.open`, popups, redirects and extension previews.
Creating a tab with a background flag alone does not prove that its later interactions
preserve focus. Daily browser tabs MUST NOT be reused as automated test targets merely
to obtain session state. Operations explicitly authorized for a local browser/profile
still require preserving the user's existing state and verifying that the route
does not interrupt their foreground, unless that interaction was expressly authorized.

The test owner MUST inventory task-created targets and correlate each list-to-detail
case with its resulting page. A passing case MUST NOT be reopened repeatedly for extra
confidence; repeat only after a relevant change, failed assertion or new requirement.
Mock detail pages MUST stay inside the background test surface and MUST NOT accumulate
as repeated tabs in the user's browser. Close only identity-matched task-created pages
and read back cleanup without activating or selecting user windows or tabs.

When no authorized equivalent can preserve these conditions, report only the
affected claim as `Not verified` and continue independent work. Record the
actual environment and what the replacement verified; Mock or static evidence
does not replace a required real run.

Parallel page verification MAY use independent agents when the service, accepted
reference state and target sessions are stable and the work packages do not share a
mutable page, account, Mock state or proxy configuration. Host guidance and actual
runtime capacity determine agent count; Forgeway does not impose a personal number.
Assign one controller and one channel per target page, with separate task-owned
contexts or sessions. Each package returns its target, state, assertions and readback;
the coordinator reconciles them against one accepted basis and owns the final gate.
On drift or failure, close the affected package before dispatching an equivalent
retry. Do not claim parallel coverage from agent count alone.

Testing authority MUST remain distinct from source mutation authority. When portal or
other business source is excluded, fixes remain within the authorized Mock extension,
test configuration and fixture boundaries. Do not edit business components, API
clients, routing, state stores or backend code to make a test pass. A necessary change
outside that boundary requires a separate user decision before implementation.

## Native-client background evidence

Use the [operation profiles](../tooling/operations/README.md) to distinguish desktop, physical device and simulator controls.

Client task delegation, submission, progress queries, waiting and result readback
MUST preserve the user's foreground and input state by default. Naming a client as
the worker MUST NOT imply permission to activate, raise or focus its window. An
explicitly requested GUI action retains its existing bounded authority; it does not
authorize recurring activation for monitoring.

For these operations and required background client gates, the coordinator MUST
carry foreground, keyboard/pointer/clipboard and screen-session constraints through
capability selection, handoff, execution and result validation.
The host selects a current operation-capable owner within effective scope; a static
registry entry or successful capability check MUST NOT authorize input or establish
that the route is focus-preserving. Platform mechanics remain with that owner.

The host MUST coordinate operations that share foreground or global input; distinct
tasks or windows do not establish isolation. Independent background sessions MAY run
concurrently only within their established non-interference boundaries. If the user
changes the active app or a route cannot preserve the constraints, stop the affected
GUI operation without reclaiming or restoring focus; continue independently safe work.

The handoff MUST identify the exact app/build/process/window and operation, expected
postcondition, allowed local effects, test-content ownership, restoration and stop
conditions. The coordinator MUST distinguish ordinary execution from an explicitly
authorized bounded capability qualification. Neither mode permits silent activation,
global input, permission changes or manipulation of existing user browser tabs.

For app-owned session protocols, the executable/protocol instance MAY replace native
window binding. The handoff MUST bind executable/build,
protocol/transport, configuration/account boundary, workspace/session, task scope,
tool and path enforcement, submission identity and progress/terminal correlation.
Reuse current matching qualification evidence; drift invalidates only affected
operations. Received/accepted MUST NOT prove completion. Tool tasks MUST include
actual tool arguments/results and the task postcondition; a read-only task MUST NOT
prove write-tool safety. An uncertain send MUST be reconciled before retry, and
approval, cancellation or session deletion MUST retain their own authority. Protocol
state MUST NOT prove desktop selection, visible synchronization or window capture.
Progress monitoring MUST reuse the bound process/session through a non-activating
route, prefer available events and honor a bounded query budget. An unavailable read
MUST NOT fall back to activating or reopening the desktop. Stop monitoring on a
terminal result or budget exhaustion; exhaustion leaves completion unverified and
MUST NOT cancel, delete or resubmit the task. Qualification and version probes MUST
also respect the foreground constraint; a GUI launcher is not a headless entry.
For a headless CLI, the coordinator MUST also bind exact argv/cwd, process exit and
per-turn output to the returned session identity. Requested mode and tool filters
MUST be checked against effective permission evidence; an unchanged test file or a
read-only observed turn MUST NOT establish enforced write prevention. CLI process
completion and persistent-session completion remain separate observations.
Persisted provider/model/variant records MUST correlate with the exact task turn;
local client attribution MUST NOT be reported as server attestation. An empty final
tool list MUST NOT establish that no tools ran. Endpoint hash equality MUST NOT
prove absence of intermediate mutations; equal database counts MUST NOT prove
content equality. Operational diagnostics follow the
[security and privacy standard](security-and-privacy.md#operational-diagnostics).

For emulator-hosted mobile apps, the target binding MUST instead include the owned
virtual device/serial, guest OS/image/ABI and installed artifact identity. A headless
guest does not require a host window. Host desktop lock/sleep and guest app/device
state MUST remain separate: an authorized device-scoped control route can produce
guest interaction and display evidence without host GUI input. Short locked-operation
evidence MUST NOT prove long unattended execution, locked recording or recovery that
occurred after unlock. An older installed artifact MUST NOT verify current source,
missing native plugins, physical devices or vendor-specific behavior.

Evidence MUST separate capability discovery, actual application result,
non-interference observation, native-window or guest-display pixels and cleanup. A declared writable field,
advertised action, permission preflight or successful return with an unchanged value
MUST NOT satisfy the corresponding state-change gate. Foreground endpoint samples
MUST NOT be described as continuous focus proof; missing keyboard-focus signals MUST
remain explicit. Empty, stale, transformed-thumbnail or ambiguously attributed
captures MUST NOT satisfy full-window visual acceptance.

Ordinary background, occluded, hidden, minimized, other-Space and locked conditions
MUST retain independent evidence when required; an untested condition remains
`Not verified`. A failed postcondition, unsupported operation, environment block and
unexecuted check MUST remain distinguishable. The coordinator MUST keep the same
Task/acceptance item and preserve failed Attempts, unverified axes and cleanup gaps;
it MUST NOT spawn an equivalent retry or change transport to conceal a failure or
policy refusal. Resume only affected gates after the required capability, authority
or environment changes; independently authorized checks continue.

### Android emulator comparison and defect retest

- **导航与安全区。** Android 模拟器对照截图默认使用全面屏手势。同一组版本（如 prod 和 Vapor）保持[相同的系统导航设置](../tooling/operations/device/references/simulator-operations.md#android-navigation-for-comparison-screenshots)，逐版回读并保留完整系统栏，便于与 HarmonyOS、iOS 核对底部安全区。三键导航专项单列，禁止混作同组基线。
- **定向视觉与交互复验。** Android 模拟器对照默认使用当前宿主可用的最新 Terra 系列模型，在目标模拟器上实际进入页面并完成相关点击、输入、滚动或状态切换。规范和模板使用系列名，执行记录写明实际使用的模型。宿主无可用 Terra 时，记录受影响的复验项及原因，继续可独立执行的 ADB 对照。
- **全量页面对照。** 全量页面继续用 ADB 自动化。逐条按项目路由清单导航，在固定设备与构建、相同视口及相同账号或夹具状态下，回读实际路由，等待与用例对应的内容状态后再采集页面。同一台模拟器被两类操作使用时顺序执行，避免互相改变页面状态。
- **逐项修复和闭环。** 发现差异时先在原入口和相同状态复现。涉及数据时同时核对实际请求、响应和夹具命中。逐项修复后，在实际加载修复产物的模拟器上重复原操作，将前后证据与结论更新到原逐页记录。ADB 到页和截图覆盖可证明采集范围，交互通过须有实际操作与结果回读。

## Evidence volume and retention

Resolve the runner's versioned receipt before accepting a result. The caller
and runner agree on a handoff or structured command result that declares the
result location and evidence basis. Do not infer the report filename or output
layout. Before changing a producer, trace the normal aggregation entrypoint
and validate its readback with the new receipt. An invalid rerun leaves the
previous valid case and its screenshot intact. Clear unreferenced failed-write
assets and recover interrupted writer state. Use owned, expiring scratch for
recording and diagnostics; keep the files required to revalidate a current
receipt readable for as long as that receipt references them. Before a
verification or build allocates process output, set an enforced byte, entry
and runtime budget. Stop an over-budget producer and reclaim its owned
temporary output. Verify the current result before cleaning the previous one.
When host supervision is available, use it for interrupted runs and verify
that a subsequent run recovers an abandoned registered directory without
touching a live writer or unregistered files.

The project test runner owns the current result and its screenshot files.
Browser operators return observations to the runner. Store screenshot references
and hashes in current results, and keep raw binary data and full diagnostics out
of durable JSON. Use host-managed scratch for archive extraction and isolated
artifact inspection. Repeated builds and verification use the [existing build
project](#reuse-one-build-project), the project's current result path and the
host's existing rotation mechanism. The producer MUST direct reproducible
intermediates there or to a bounded native output with an identified cleanup owner.
Do not archive or copy a complete compile tree, dependency cache, test database
workspace or checkout as proof of a successful run; retain the minimum artifact
and evidence justified by the consumer.

For a replaceable delivery, keep one current verified artifact per project,
component or delivery unit, target environment, platform and purpose. For a visual
assertion, match the case, page, viewport, theme, role and interaction state as
applicable before replacing its screenshot. Distinct acceptance states, original
failure evidence, supported rollback and required reference artifacts have their own
purpose. Verify the new output, update active references, then retire only its
superseded local counterpart under applicable authorization. Preserve the last
valid output when the replacement fails verification.

**可视化验收报告。** 页面巡检和视觉回归默认用 HTML 作为主要阅读入口，从当前验收记录生成，可复用 [HTML 样板](../templates/verification-report.html)及其[填写说明](../templates/README.md#html-verification-report)。按模块、页面、文案搜索，按问题状态筛选。对同一页面、同一状态并排展示适用端（如 Android、iOS、Harmony），修复项对照修复前后，截图可放大查看原图。注明环境、数据来源和差异，缺图或不可比时明确标注，不用其他端或历史截图补作当前结果。用文字和颜色共同标识问题，异常用红色，通过用绿色，待验证用黄色，区分受阻、未运行和明确排除。按端列出计划数、已执行数、通过数和剩余问题，标明覆盖率和通过率的分母，分母为零时显示不适用。截图采集成功不能计作功能通过。

汇总以冻结的验收范围为准，搜索或筛选不改变总数、分母和原判定。本轮实跑与沿用结果分别计数；沿用项保留原基线、时间和本轮适用理由。部分执行与完整执行、明确排除与未运行分别标明。报告展示既有判定及其来源，不能从截图数、绿色项或筛选结果推导 gate 通过。

**文档和数据去重。** 产品说明、规范、功能变更记录、验证记录等同一用途、同一范围的交付物只保留最新有效的一份，沿用稳定路径，原位更新。只维护一份权威内容，按需生成阅读视图或机器可读数据，其他入口引用它，不强制生成多种格式。禁止按日期、轮次或版本另存重复快照，也不在同一文件内逐轮追加旧结论、整表或历史正文。替换前核验新结果和引用，失败时保留上次有效版本并标清本次状态。必要的前后对照、原始失败证据和强制留存记录按下述规则分别保留，以引用复用，不复制整套历史报告。

文件去重不合并验收身份：相同字节可复用路径与 SHA-256，各端、环境、状态和证据轴仍保留自己的断言及绑定；不同 required gate 的 Evidence ID 继续遵守 [Verdict](#verdict) 约束。更新当前阅读视图不改写不可变 Evidence、Attempt 或 Receipt。样板中的合成数据必须显著标明，不能作为真实通过或历史失败证据。

Keep one canonical case inventory. Reuse stable case IDs across reruns and update
one current verification record per case, target/environment and evidence layer.
Record the tested source/build basis, outcome, time, and the matching screenshot
where visual proof applies. Updating a run MUST preserve results for cases that
were not re-executed and keep distinct targets and evidence layers separate.
A 500-case rerun of the same scope updates up to 500 records. It MUST NOT write
another complete case inventory, a duplicate full result JSON, or bulk DOM,
network, or screenshot dumps into durable evidence.

Use the project's existing record format and location. If it already partitions
results by day or branch, keep one current result set per selected partition,
update its records in place, and reference the common inventory by identity.
Do not create a per-run partition. Retain the screenshot supporting each verified
visual assertion and reuse identical images by reference. A temporary diagnostic
needed for an unresolved failure must have an owner and expiry; keep it in
managed scratch and retain only the minimum proof required to resolve the failure.
At close, reclaim expired scratch and superseded results/screenshots after
checking replacement evidence, references and active use under the host's
retention policy.

Before a large capture matrix, the coordinator SHOULD sample a representative case,
measure its evidence bytes and project total growth from the required cases, states
and retries. Set a task-appropriate capture budget and check growth between batches.
An exceeded budget MUST stop optional bulk capture, not silently reduce required
coverage or turn missing evidence into a pass. Continue bounded checks independently;
report any required capture that cannot be obtained within the available resources.

Capture MUST be scoped to the assertions: relevant elements, state, geometry and
style properties rather than every computed property on every node at every scroll
position. Full snapshots remain appropriate when the investigation requires them.
Unchanged content SHOULD be referenced once by identity; lossless compression is
appropriate only when the evidence consumer can still read and verify it. A summary
MUST NOT replace raw observations needed to reproduce a failure or substantiate a claim.

Route reproducible logs, duplicate captures and recording intermediates to the
host's run-local scratch before execution. On close, acknowledge the result in
the existing receipt and verify that any referenced, required evidence remains
readable independently of scratch. The host MAY expire explicitly owned terminal
scratch runs under its retention policy. Age alone cannot classify existing
project material as scratch.

At close or an authorized cleanup, distinguish current referenced evidence, original
failures and their repair results, superseded diagnostics, reproducible intermediates
and ownership-unknown material. Latest time or runner exit alone MUST NOT establish
valid replacement evidence. Bind a replacement to its case, assertion, basis and
actual verdict; inspect current references and active use before removing an older
owned diagnostic. Keep a concise removal/replacement record and qualify historical
links whose raw payload was removed. Unknown ownership or active use preserves it.
Moving a worktree into an archive MUST NOT itself authorize indefinite copies or
deletion. Cleanup authority remains scoped; immutable Result Packages, accepted
Evidence and their manifests MUST NOT be rewritten or pruned under this rule.

## External typed-artifact input port

Forgeway MAY consume an externally owned validated typed artifact through the
language-neutral typed-artifact input port. The external producer remains the
sole owner of its schema and project semantics; Forgeway MUST NOT copy, parse or
otherwise promote that schema into a Forgeway product, domain, interface or UI
contract.

The consuming `artifact-validation` Observation MUST carry exactly one claim ref
and bind it to exactly one external contract ID/version, producer capability ID/version,
package-relative artifact path and artifact SHA-256. The referenced bytes MUST
be present in that Observation's exact Result Package and MUST hash and byte-count
match its PackageManifest entry. The host MUST provide an explicit external
contract validator/adapter. It MUST attest eligibility and return a receipt bound
to the same contract ID/version, producer capability, claim ref, artifact hash
and Result Package ID. The typed-artifact port authorizer MUST be configured with
an explicit, non-empty set of unique Gate claim refs it owns; missing or empty
ownership configuration MUST fail during authorizer initialization. An Observation containing an owned ref MUST be
evaluated by this port even if its validator ID is malformed, and MUST NOT fall
through to a generic authorizer.

An Observation, producer capability, claim ref, validation receipt, artifact
hash and Result Package that do not agree MUST be ineligible. Missing adapter,
unsupported contract/version, invalid or ineligible external result, stale
Result Package, or package/hash/receipt mismatch MUST fail closed and MUST NOT
satisfy a Gate.

`report.md`、`replay.md` 或 capability snapshot 可以解释一次 handoff，但不能替代 Evidence record，也不能提升 evidence status。真实 capability identity、provider/model/session/transport 和 transcript 仅在验证所需时进入忽略的 run-local evidence，不得成为 portable routing authority。

## Browser Mock evidence

For authorized real-page verification with synthetic data, the verifier MUST fix the
project, environment, tab, origin/path scope, interface/consumer basis and applicable
built-in module inventory before opening the test window. Target projects own their
business meanings; their external test workspace owns the fixtures consumed by Forgeway's browser Mock runtime.

The verifier SHOULD reuse a known working real read when appropriate, with an
explicit pass rule. Unknown protected requests MUST NOT fall through to the network.
HTTP method alone MUST NOT grant read authority. Mock writes and real writes retain
separate semantics; viewing CLI sessions reject write+pass. Iframes are excluded from
this capability's module/data denominator.

The verifier MUST distinguish configuration validation, response transport, visible
page consumption and real-service integration. A non-empty JSON envelope or matched
rule does not prove visible records. Lists, details, selectors, libraries and media
MUST be checked at their actual UI surfaces when applicable; structural leaf lists,
permission flags and intentional empty/error pages retain their native semantics.
The final report MUST reconcile every included module to real or mocked data and
state unresolved modules explicitly. Unused exported endpoints do not create UI
modules, and their transport tests do not establish UI coverage.

When the user requests an inspectable local browser, the verifier MUST retain the
owned browser after startup, verify its active binding and displayed content, and
provide its reopen/resume and stop path. Other browser state, login sessions, target
services and network configuration MUST remain outside this operation's changes.

## Project Mock selection and reuse

On a Mock request, the coordinator MUST first resolve the current project's accepted
Mock approach from applicable project guidance, confirmed user decisions and the
actual configuration/adapter call chain. It MUST automatically match synthetic data
to the target page's interface contract, consumed fields, identifiers, relationships,
query filters and intended interaction. Inspect existing assets before introducing
another transport, fixture store or state adapter. An installed interceptor alone
does not establish the project's accepted choice.

When no accepted transport resolves the choice, use the host-selected browser surface
and its authorized temporary CDP interception for a bounded flow when supported;
an isolated compatible Chromium extension session remains available for inspectable
scenarios. A local HTTP proxy
is applicable only through a project-adopted external test runtime with no source,
development-config, system-proxy or daily-browser mutation. The host's effective
global browser/Mock guidance chooses among compatible routes. Unknown permission,
restoration or isolation is a stop for that route, not a reason to inject a project
hook or silently switch to a less isolated channel.

When the evidence determines the approach, proceed within the authorized scope
without asking the user to select it again. Ask only when a material choice remains
unresolved or accepted sources conflict, offering the relevant viable approaches
and a recommendation. Reuse a confirmed choice as the default for subsequent
authorized Mock work in that project while its target and assumptions remain valid.
Preserve the durable decision in the external test workspace documentation or
configuration, including its scope, persistence and read/write boundary; do not
create another preference registry. Recheck only an actual scope or authority change.

Presentation-only samples MAY be static. Create, edit, delete, toggle and other
saved interactions MUST use shared state for the supported mutations and dependent
reads, or explicitly report the unsupported boundary. Preserve existing Mock edits
and fixtures when extending coverage; a repeated Mock request does not authorize
resetting state, migrating unrelated modules, changing permissions, installing a
browser extension or writing to real services. A default choice supplies method,
not additional authorization.

## Stateful Mock interaction evidence

Distinguish UI simulation from native behavior. For native audio record the
installed host, page, fixture and observed player times across play, pause,
resume and natural end. Report physical output separately if measured.

For an authorized interactive Mock journey, the verifier MUST distinguish static
presentation from stateful behavior. A write success toast or HTTP success alone
MUST NOT count as a completed mutation: re-query the affected list, detail and search
views, then check reload behavior for the declared persistence scope. Failure,
validation rejection, cancellation and timeout require separate state readback;
unknown commit outcomes must be reconciled by reading state, not blindly repeated.

Projects own business reducers, fields, validation, permissions and relationships.
Use the [project state adapter](../tooling/browser/mock/STATEFUL.md) for shared
transaction and persistence handling; do not patch generated interceptor internals.
Select supported rules and mutation scope explicitly. Static samples are appropriate
for read-only presentation, but unsupported mutations remain unverified or return an
explicit failure. Mock completion never proves backend persistence, notifications,
real-account permissions or deployment. Preserve background execution and target
viewport requirements, and record activation separately from generated files.

## Codex PostToolUse observation boundary

The bounded `tooling/delivery/codex-post-tool-use.mjs` consumer MAY observe an
already authorized delivery operation through Codex's native `PostToolUse` input.
The reviewed wire authorities are upstream Codex 0.163.0 commit
`83086188ae0614bd882818ff1aa23f3194962012` and 0.165.0 commit
`360319d8dee62d87e2d59fc0c21805d79519cfed`; their
`codex-rs/hooks/schema/generated/post-tool-use.command.input.schema.json` bytes
are identical, not a Forgeway-owned replacement event schema. These fixed-source
reviews do not prove native registration, loaded identity or other versions.
Its response is arbitrary JSON and it has no event timestamp. A tool/hook/turn completion MUST NOT imply delivery
success. Permission fields in event JSON MUST NOT authorize an operation.

A trusted existing CODE owner MUST bind native session/turn/tool IDs to the exact
Task, Run, current successful Attempt, repository, input/result package hashes,
scope, producer, previously authorized target/ref/commit and authorization
reference. It MUST supply independent read-only target readback and current
cancellation/failure/authorization checks. The adapter MUST NOT execute or retry
business actions, load event-selected modules, run maintenance, create another
Task/Run truth, or register hooks. Missing bindings MUST fail closed.

The adapter's first-seen native key, envelope hash and immutable binding hash
MUST persist once as an ineligible existing `runtime-observation`, with no gate or
stage-exit claims. Duplicate delivery MUST reuse that first ingestion time.
Confirmed evidence MUST use `createDeliveryReceipt`, which owns the atomic
Receipt/event/Observation write. Expected target ref and commit equality are
mandatory. Completed duplicates MUST verify the persisted pair without another
readback or evidence rewrite. Changed content, stale work, cancellation, failure
and unknown or negative prior results MUST NOT be promoted to success.
The readback timestamp MUST be a real calendar instant in canonical UTC ISO
milliseconds (`YYYY-MM-DDTHH:mm:ss.sssZ`); merely parseable or automatically
normalized date strings MUST be rejected before any Receipt write.

Adapter-owned intake metadata and `readback.details` use consumer version
`1.0.0`, producer/collector `forgeway.codex.post-tool-use`; the non-LLM consumer
and validator are that module plus the existing DeliveryStore validators. No new
persistent schema, table, queue or deduplication store is introduced. Upstream
wire or binding-contract drift requires explicit review and a versioned consumer
change, never silent reinterpretation. Retirement disables the adapter in its
existing owner and retains historical immutable Delivery records; it creates no
migration or replacement ledger.

The caller MUST reopen the same store and verify exact Receipt/Observation,
derived gates and workflow closure against actual owner state before claiming
acceptance. The adapter's return is not stage completion or execution authority.
Deterministic synthetic port tests MUST be labeled separately from live native
registration, emitted-event, loaded-handler identity and target readback evidence.
Configuration hashes MUST NOT substitute for the external handler's loaded byte
hash. This feature does not authorize host configuration changes or model calls.
