# Native Messaging

Forgeway 的本机 host 与扩展使用 Chrome Native Messaging。项目接口清单、业务判空字段、样例及记录数仍由目标项目配置拥有。本机 host 不执行浏览器脚本或读取浏览器认证资料。

## 命令

先通过 `forgeway browser mock extension --config <file> --project <id> --environment <id> --scenario <id> --url <url> --directory <new-artifact>` 生成调用者自己的扩展目录。以下命令准备独立通道和该产物的 Native Messaging 能力：

```sh
forgeway browser mock native-init --directory <new-channel> --extension-directory <unpacked-artifact> --extension-id <chrome-extension-id>
```

命令为该调用者产物增加 `nativeMessaging`、`alarms` 权限，生成私有通道、可执行 stdio launcher 和 `NativeMessagingHosts/com.forgeway.mock.json`。输出 `registered:false`、`browser_changed:false`；它不向日常浏览器注册，也不升级已加载代码。每个安装实例使用独立产物、通道及注册。当前 launcher 支持 macOS/Linux；Windows 会明确拒绝，需实现可执行 launcher 后另行验收。

本机 host 注册清单由获准安装流程使用 `forgeway browser mock native-register --directory <channel> --registration-directory <authorized-NativeMessagingHosts-directory>` 写入显式指定的官方目录；拒绝覆盖已有注册，不推断日常浏览器默认目录。清单的 allowed_origins 只包含指定扩展 ID，不使用通配符。Chrome 启动 host；扩展主动连接并校验通道身份。本机启动器固定 Node 可执行文件和安装模块路径，Node 或 Forgeway 安装位置改变后需重新准备通道。

已获准加载这版扩展后，AI 可通过 CLI 完成同步，无需管理页导入：

```sh
forgeway browser mock native-sync --directory <channel> --config <project-config> --project <id> --environment <id> --scenario <id> --url <scope-url>
forgeway browser mock native-status --directory <channel>
```

同步只采用所选项目的一个环境和一个场景，保留扩展内其他项目。扩展检查配置、摘要、页面来源权限及自动启用范围后保存并启用。已有页面的桥接器收到新场景；桥未加载的页面报告 `requiresRefresh:true`。流程不打开管理页、不导航页面、不聚焦窗口、不修改 Cookie 或登录资料。

配置更新直接替换自动快照和绑定版本，不经过关闭再启用的中间状态。各页面消息并发处理并在2秒内结束等待；未响应或仍持有旧版本的页面返回 `applied:false`、`requiresRefresh:true`，不拖住在线状态查询。

状态查询必须经在线 host 和扩展响应。结果包含扩展 ID、版本、各项目实际保存摘要、自动启用及作用域内页面的 applied 状态。旧回执不能证明在线。命令超时返回非零，提示结果未验证；不自动重发变更，用新的状态查询核对。host 断开后扩展通过 Chrome alarm 重连；浏览器重启后重新建立连接，保留配置。

## 协议和范围

- `forgeway-mock-native/1`：仅 HELLO/READY/POLL/COMMAND/RESULT；业务命令仅 SYNC、STATUS。帧采用 Chrome 指定的本机字节序32位长度与 UTF-8 JSON。
- host→扩展配置按192 KiB分片，单帧小于1 MiB，完整命令不设固定总字节数或分片数量上限，容量取决于浏览器与系统资源。顺序、数量、大小、请求ID、截止时间及配置摘要必须一致，完整接收后才应用。
- `forgeway-mock-native-channel/1`：native-init 产生 settings，CLI和host消费并校验。私有目录0700、设置及队列文件0600；回执按请求ID原子写入。host 使用单进程占用锁，连接PID仅用于诊断，不作为在线状态证据。
- 未知版本、来源、消息、未授予页面权限、非法配置拒绝。只读验证场景不能放行真实业务写请求。
- producer、consumer、validator 和版本随源码及测试同步，不能静默迁移。首次获得新权限、升级既有插件及当前浏览器的宿主授权是独立安装边界。

## 真实运行验证

在 macOS 或 Linux 上准备维护项目支持范围内最新兼容的稳定 Node.js、可读取锁文件的配套 npm 和兼容的 Chrome for Testing。记录实际运行版本。以下命令均从仓库根目录执行。安装命令按锁文件安装 Forgeway 的运行时依赖，包括 `playwright-core`。

```sh
(cd skills/forgeway && npm ci --omit=dev --ignore-scripts)
npm run test:browser:native -- --chrome '/path/to/chrome-for-testing' --output '/tmp/forgeway-native-evidence'
npm run test:browser:native -- --quick --chrome '/path/to/chrome-for-testing' --output '/tmp/forgeway-native-quick-evidence'
```

- `--chrome` 指向 Chrome for Testing 的可执行文件。macOS 上传入 `.app` 内 `Contents/MacOS/Google Chrome for Testing` 的路径。
- `--output` 指定尚不存在的结果目录。父目录需已存在，每次复跑使用新目录。
- `--quick` 仅检查 MV3 扩展加载、Native Messaging 小配置同步和当前页面读回。省略时运行完整验收。
- `--natural-reconnect` 运行完整验收并等待 Chrome 按原定时间触发重连。默认完整模式会先核对扩展安排了约 30 秒后触发的一次性闹钟，再将独立测试 Profile 中的同一个闹钟提前，仍由 Chrome 触发扩展的重连处理。两种完整运行都核对断连时请求超时、新 host 连接及配置读回。
- `npm run test:browser:native -- --help` 查看参数。

验收记录写入 `--output` 指定目录下的 `result.json`，包含模式（`quick` 或 `full`）、浏览器版本、视口、逐项结果、分步毫秒数和总状态。分步时间按相邻检查完成的间隔记录，共用回读的检查可能在同一毫秒完成。完整验收还记录重连计时方式。运行失败时命令返回非零退出码。输出目录初始化后，运行错误也会写入结果文件。

运行器创建独立的 1920×1080 无界面 Profile，在 Chrome 首次启动前完成该 Profile 的 host 注册，启动后核对 Chrome 实际加载的扩展 ID 和页面初始响应。完整验收覆盖在线状态、分片同步、页面刷新和新标签页、来源权限拒绝、host 崩溃恢复、浏览器重启及管理页保存冲突。结束时关闭测试浏览器并清理临时 Profile。验收范围为该独立 Chrome 实例和合成页面。

### 默认完整验收耗时基线

2026 年 12 月 8 日，使用 Google Chrome for Testing 156.0.8078.4 和 Node.js `24.22.3`，从仓库根目录顺序执行 5 次 `npm run test:browser:native` 默认完整模式。每次使用新的隔离 Profile 和结果目录。计时从 npm 命令启动到退出，包含浏览器启动、验收与清理，依赖安装另计。

五次耗时依次为 9.191、9.075、9.363、9.039、8.924 秒，平均 **9.118 秒**，最慢 **9.363 秒**。每次 9 项全部通过，均在 10 秒以内。后续按同一 Chrome 版本、运行模式和计时口径复测，对比平均值和最慢值。

此处仅记录对比基线，不触发自动复跑，也不额外生成结果文件或其他资产；需要对比时再手动运行验收。

## 官方 DevTools MCP 最小接入

[devtools-mcp.example.json](devtools-mcp.example.json) 使用官方包、`--autoConnect` 与 `--categoryExtensions`。前者要求 Chrome 144+、目标浏览器已通过官方入口启用远程调试；连接授权提示由宿主/用户处理。扩展工具提供 install_extension、list_extensions、reload_extension 等能力。产物目录不在 MCP workspace roots 时，额外指定 `--filesystemRoot=<exact-extension-artifact-directory>`。

该示例仅供宿主配置；不会被 Forgeway 自动安装或启动。当前工具对某个浏览器的访问拒绝仍然有效，示例不授予当前会话连接权限。面向独立无界面验收时可使用官方 `--headless --isolated --categoryExtensions` 启动专用实例。

官方依据：[Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging)、[扩展工具](https://developer.chrome.com/docs/devtools/agents/extensions)、[MCP配置参数](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/configuration.md)。
