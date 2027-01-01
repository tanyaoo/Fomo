# FOMO 统一产品与工程规范 v1.0（总纲）

2026-12-31 建立。适用于当前 FOMO 的 Windows 桌面应用、所有窗口、AI、数据、构建发布、后续维护及贡献者。它既是开发决策依据，也是验收门槛，而不是事后修改建议。UI/UX 的详细规则以 [FOMO UI/UX 统一规范 v1.1](fomo-ui-standard.md) 为本总纲的专项唯一规范；[工程基线与补齐登记](fomo-engineering-baseline.md) 记录当前实际状态、缺口与验收证据，不另设规则。

## 1. 产品与技术决策

- FOMO 是本地优先的个人记录及 Markdown 写作工具。记录低摩擦、连接真实记录、辅助思考、沉淀新认知；不以功能堆叠或模仿其他产品为目标。用户数据与创作控制权第一，体验其次，开发速度在两者之后。
- 保留当前 Electron 45 系列、Node 24、JavaScript/CommonJS + 浏览器 JS/CSS、ProseMirror、esbuild、文件数据库及 electron-builder/NSIS + ZIP。现有实现不是零起点；不为统一规范换 WinUI/WPF/Tauri、不重写为 MVVM、不改数据库或仓库结构。安全支持版本、升级必要性及实际影响独立评估。Windows x64 为当前发布目标；其他架构/系统未验不声称支持。
- 一个公开源码与发布仓库（tanyaoo/Fomo）；`main` 为通过验收的稳定主线，任务短分支、小提交，保持可回退。无需 Git Flow 多级永久分支、额外服务或新依赖才能实现的事情，优先现有系统。

## 2. 现代 UI/UX 与 Windows 桌面规范

- 使用专项 UI/UX 规范的同一语义令牌、UX01–UX10 行为合约。2026 前沿方向：内容主导、克制层级、渐进披露、上下文原生 AI、用户掌控、连续作业。参照当前 Windows Fluent 原生交互；仅在适合 Windows 桌面外壳、浮层时考虑材质，避免全屏毛玻璃或套模板。
- 以设备独立像素/DIP 为布局基准，优先 SVG 和统一字体，响应容器实际宽高，不根据显示器物理像素硬编码。**基线最小窗口**：主窗400×600、快速新建420×420、独立笔记360×420、独立 Agent 360×480（DIP，原有值）；窗口扩大不得无故挤压或覆盖工作区。极端逻辑宽度按 UI/UX 专项专注布局规则可逆适配。
- 每个窗口检查 100%、125%、150%、200% 缩放，常见工作区、最小窗、超长文本、混合 DPI 多屏移动、Snap 与屏幕移除后的位置恢复。浏览器 zoom 测试与真实 OS DPI 测试分别记录。适用系统对比度、键盘、辅助技术、中文 IME、字体缺失/回退、用户强调色须验证。
- 窗口行为继承现实现：正常安装版**单实例**，同实例可以打开明确用途的多个笔记/文稿窗口；快速新建默认复用当前记录入口，除明确新建独立草稿，不一次点击生成多个窗口。主窗 × 默认退出，用户设置关闭到托盘时才隐藏；托盘“退出”显式退出，先处理所有未保存窗口。开机启动仅用户显式设置；尺寸位置尽可能记忆并限制在可用工作区；快捷键冲突必须提示实际注册失败，不假装可用。
- 快捷键/焦点沿用用户已采用的行为：Ctrl+S、Ctrl+Z/Y、Esc 最内层返回/取消，Tab/Shift+Tab、Ctrl+Shift+N/O、Ctrl+,、Ctrl+Q、Ctrl+Alt+N 等以实际键位和入口为据；全局与窗口内快捷键区分，中文输入法候选确认不得误提交。最小权限、非必要不打断。
- 反馈分级：普通变化就地状态；可逆操作轻提示+撤销；可恢复错误就地说明+重试；未保存或不可逆操作确认；严重启动/安全失败明确原因并告知恢复路径。状态从开始到结束闭环，不用 toast 冒充保存成功。

## 3. 架构与代码边界

| 层/目录 | 职责和约束 |
|---|---|
| `desktop/main.cjs` 与窗口模块 | Electron 生命周期、窗口、托盘、系统能力、IPC 注册与授权。负责协调，不堆叠业务算法；跨窗口统一安全策略。 |
| `desktop/file-store.cjs`、`storage-location`、`backups`、`writing-files` 等 | 权威持久化、串行写入、版本校验、恢复与文件授权；所有写入集中于受控服务。 |
| `desktop/ai-*`、`writing-ai`、`chatgpt-auth`、`mcp-*` | AI 服务适配、请求/上下文验证、取消、会话、记忆、任务和明确授权的本机连接；不得在渲染器泄露凭据。 |
| `dist/core.js` 与纯逻辑模块 | 可重复执行、尽量无 DOM/系统副作用的领域规则；参数结构校验可单测。 |
| `src/` 编辑器、工作区及共享逻辑 | 可维护源文件。由 `scripts/build-editor.cjs` 生成 dist/editor.js、interactions.js、note.js、desktop/writing-markdown.cjs 和 updater-runtime.cjs；禁止手改这些生成物。 |
| `dist/` 手写壳与样式 | 其余手写页面、classic/app、主题、UI；共享组件/语义令牌优先，渐进提取域模块。编辑器的源文件与生成物须一致。 |
| `scripts/`、`tests/`、`docs/` | 构建、独立测试、审核证据；不得进入生产包或访问正式笔记。 |

新增域能力：定义输入/输出/数据变化/错误/取消与权限 → 纯业务服务和边界验证 → 最小 IPC/适配器 → 共享 UI/状态 → 单元及实际入口测试。禁止 renderer 直接访问磁盘、Shell、系统凭据；不得绕过主进程服务“临时读写”。不强推 TypeScript 迁移；新接口用明确 schema/JSDoc、校验和测试。大型遗留模块在对应任务中逐域抽取、一次只迁移一类职责，保持历史行为并删除已证实冗余覆盖，不做全库格式化。

## 4. 数据目录、隐私、完整性与生命周期

- 安装目录/ASAR 只读；正式版沿用 `%APPDATA%\Fomo` 及历史 WriteBoom/Memo Flow 迁移保护；默认权威笔记库 `userData/data/state.json`，用户可配置独立绝对目录。保留路径兼容，不在用户正常使用时擅自搬移库。存储迁移先校验源与独立空目标、复制并校验、验证草稿/状态、最后原子提交配置；失败不丢原件。
- 配置、权威用户内容、草稿、附件、记忆/会话/任务、凭据、可再生索引、缓存和诊断必须分类；凭据不进笔记 JSON、普通日志、导出包或源码。新可再生缓存/日志目标 `%LOCALAPPDATA%\Fomo` 下独立子目录，测试使用隔离根目录；旧 Chromium SessionData 不随意迁移，先考虑已有 localStorage/登录/历史依赖。正式笔记含个人内容，除非专门实现并验收，不宣称全库加密。
- 权威写入唯一服务串行化、校验 schema、同目录临时文件+sync+原子替换；Windows 临时锁有界重试，不删除旧目标，不覆盖并发改变。保存只有持久化成功后确认；多窗口编辑以版本/哈希防止覆盖，取消/失败/关闭保留可恢复草稿。导入/备份/迁移结构有版本、失败隔离；不隐式发送或覆盖用户内容。
- 迁移/恢复/批量风险操作前保护快照、校验并显示影响；备份含真实范围、可选择恢复；自动任务恢复后不得静默重新开通。保留现有备份策略（默认60分钟、30份；用户设置优先），不可把备份存在当恢复成功，须做隔离恢复演练。
- 正式、开发、CI、打包测试使用不同资料目录，开发/测试不得打开、写入真库或默认复用用户凭据。脱敏合成数据才可进入日志、截图与 Git。

## 5. 权限、安全、网络与 AI 信任边界

- 普通用户权限运行、按用户安装；不要求 UAC 或关闭 SmartScreen 才能完成常用操作。授权按最小必要范围；正式版不接受测试环境变量放宽单实例、权限、校验或真实库防护。
- 所有 BrowserWindow：contextIsolation=true、sandbox=true、nodeIntegration=false、webSecurity=true；固定可信本地应用 URL，禁止任意导航、新窗和 WebView。外部链接需经过同一安全 URL 解析/协议白名单后由系统打开。CSP、权限默认拒绝，按窗口/能力明示白名单。
- 预加载只暴露固定命名、参数经校验的接口，不暴露任意 ipcRenderer、eval、文件路径或通用命令；主进程每个 privileged handler 验证**窗口、mainFrame、可信 URL、动作、参数、数据范围**，子帧/其他窗口/外部来源拒绝，业务服务再校验类型、长度、权限与版本。新增通道同时测试正常和非法来源。
- 本地文件及拖入、图片、外部链接、Markdown/HTML 视为不可信；路径 realpath/范围/大小、MIME、解析与防跳转、SSRF/开放端口边界，禁止远程运行代码。AI 服务允许的本机模型/用户自定义端点须与公开资源抓取分离。网络超时、取消、限制重试；禁止记录请求中的私密内容。
- AI Key/登录令牌用系统安全存储（Electron safeStorage）；加密不可用不保存秘钥；按账号和端点隔离，无默认向外发笔记。UI 显示实际供给方/模型/思考档位/范围/原文/请求次数，授权、取消、引用、失败恢复遵守 UX09。MCP 仅用户选择启用及授权范围；本机 stdio、不隐式监听网络，不直接覆盖笔记；待接收草稿需用户确认。MCP 现有封装机制可能依赖 Electron Node 运行模式，安全 fuses 要逐项验证并保留所需能力，不能盲目关掉导致破坏。
- 依赖用官方支持版本、lockfile、npm ci、第三方许可；安全告警包括被打包的 devDependency 及生成 bundle，不仅 npm 生产依赖。升级必要性基于安全/稳定性，经实际回归再变更。未经用户授权不购买服务、不连未授权账户、不发布数据。

## 6. 稳定性、诊断、异常兜底

- 状态机与故障边界：每项异步操作有 idle/pending/success/error/cancelled；阻止重复执行、旧响应覆盖、静默丢失 draft。使用有界队列、超时、AbortSignal 与 worker，主线程不执行未经测量的大型同步 I/O/AI 计算。
- 日志统一事件名、阶段、时间、版本、窗口角色、严重级别（INFO/WARN/ERROR）、安全错误代码、耗时、匿名操作 ID；禁止写笔记原文、完整用户路径、IP/邮箱、请求体、Key/Token 或未消毒堆栈。目标本机轮转 5MiB×3、最长14天（测试日志除外），有禁用与脱敏导出入口。日志不可写时不影响记笔记。
- 主进程未捕获异常、unhandledRejection 和 renderer/child-process-gone 记录最少必要信息，表达真实失败，致命异常不假装继续健康运行；先保护已落盘数据，用户可恢复重启，非致命窗口失败不拖垮全局。不上传崩溃报告；原生 dump 可能含私人内容，仅经用户明确启用的本机诊断和脱敏检查后才能分享。日志与 crash 系统尚缺时按基线登记，不声称已完善。
- 开发/CI 故障需有复现路径与固定数据；错误先定根因再改动，禁止反复重跑掩盖同一失败。网络/环境暂不可用标未验证，不降低断言。

## 7. 性能与资源预算

- 基于 UX03 工程目标：本机操作热反馈 P95≤100ms，首次可见壳/加载回应≤300ms；长任务后台执行、可取消时提供停止。实际 Electron 事件到渲染就绪、冷/热路径、相同机器和数据分别记录，不宣传全机型延迟承诺。
- 日常夹具至少36条、中型600条、大库5000条及图片/长文；记录启动至可用、搜索/筛选/日期切换/打开窗口、保存、UI 阻塞与内存变化。实际长库、硬件、DPI、本机模型或远端服务另测。不在每轮新功能全量扫库，缓存需准确失效、worker 返回需校验来源版本。
- 新依赖/模型/窗口有成本说明，减少重复解析、同步文件扫描和长期监听；窗口关闭/任务取消释放 worker、订阅、定时器、临时文件。出现资源泄漏或相对基线实质退化，先定位，再批准是否有必要成本。

## 8. 开发协作与可维护性

- Node 精确开发基线取 `.nvmrc`（当前24.22.3）；`npm ci` 保证锁定。项目 JS 以 CJS/现有 browser JS 为主，2空格缩进为新文件默认、UTF-8/LF、项目 `.editorconfig` 与 `.gitattributes` 一致。不要为了风格全仓库重排。
- 领域动词函数 camelCase，类 PascalCase，常量 UPPER_CASE，模块/目录 kebab-case；既有 DOM id 保持兼容、新增清晰语义，CSS 使用共享令牌、类名按组件；IPC `domain:verb`；文件/数据格式版本明确。公共契约变动一并更新文档、测试、消费者。
- 一个问题一个可回滚提交，描述意图与结果，推荐 `fix:` / `feat:` / `refactor:` / `docs:` / `test:`，既有历史不改写。分支命名可沿现有项目；不要未经授权切主线、删除分支、推送/合并/发布。保持用户未提交的修改。测试数据、日志、草稿、附件、密钥、签名文件、构建产物排除 Git；敏感文件安全处理。
- 先检查已有组件/契约和最新检查点，不每轮重扫全项目。代码评审关注行为/权限/数据兼容/并发，而非无效格式改动。小批次实机、记录证据、非相关修改禁止混入。新增静态检查适合当前 JavaScript 仓库（语法、命名/边界、生成物、契约）；ESLint/TypeScript 若引入须先在独立范围验证收益，不为仪式增加重构量。

## 9. 验收矩阵、证据与发布门槛

每批修改前确定受影响工程域（ENG01–ENG12，见基线）和 UX01–UX10 合约；写明目标、风险、入口、数据副作用、适用状态、成功条件。先运行当前基线；修复后进行相关单元、IPC正负边界、实际 Electron 工作流、键鼠/主题/DPI/失败场景。用户不用反复找问题。**没有证据的状态一律未验证**，不把截图数量视为体验完成或安全测试数量视为安全认证。

- 单元：`npm test`（含 UI/UX 与工程不变量）；`npm run test:engineering-standard` 可快速检查非回归工程契约；适用时 `npm run test:ux-contract -- --group UXxx`、相关功能测试、`test:desktop`、实际窗口/文件/数据恢复。
- 构建：`npm run build`、`check:generated`；生成源映射、许可、锁文件、构建标识。正式发布必须完整 `test:release`，实际安装、升级、失败恢复、普通用户、签名和真实 DPI 的验证结果均存证；未满足 P0/P1 阻塞，不靠重试或降级规则通过。
- 工程基线 GAP 不能用“规范已写”变为已实现。P0＝数据/权限/发布安全及严重功能阻断，P1＝稳定性/关键体验/维护风险，P2＝非阻塞优化。修复 P0优先、P1逐批验收、P2记录不打断主目标；未验证硬件及真实服务只能明示。

## 10. Windows 安装、升级、签名与供应链

- 保留 electron-builder NSIS（按用户、非 per-machine、可选择安装路径）+ x64 ZIP、ASAR；卸载默认不删除个人数据。安装/升级/恢复沿现有 AppId、GUID、版本与 GitHub 发布源，不能随意更名或改路径/格式；需要 MSIX/其他安装器时独立论证和升级迁移验收。
- 发布前 package.json/package-lock 同版本；版本标签与构建提交唯一对应；构建一次、资产散列、更新元数据与发布者一致，原发布不得覆盖。失败保留同一构建产物恢复；需要重建则用新版本。自动更新检查/下载与安装分开，下载校验；安装仅在用户允许、所有编辑/草稿保护成功后进行，不强制重启，不默认降级。
- Windows 代码签名接入已有 none/certificate/azure 三种模式。正式版本优先受信任 Authenticode、SHA-256、可信时间戳和发布者验证；无签名只能在用户明确接受现有风险的情况下显式例外，不伪称可信、不要求关闭 SmartScreen、不擅自购买签名证书。签名不能保证没有 SmartScreen 提示。
- CI 普通 PR/主线只读检查和构建，发布 tag/恢复才取得必要写权限和签名凭据；使用受信任 Actions、尽量固定不可变 SHA，最小权限、隔离私密构建变量，不将凭据/用户数据写入包。实际签名/权限和发布流程以 Windows/仓库验证为准。

## 11. 维护机制

- 总纲 + 专项唯一规范 + 工程基线证据账本 + 现有流程检查点构成完整执行系统。新规范含违反规则示例和可执行验收；每轮复核实际行为、更新基线状态、提出下一组件/工程域，不擅自重置用户已有决策。只有新的官方规范、实际产品需求或测量证据才能触发规则版本升级。
- 技术债按工程缺口先消除高风险再统一体验与代码结构，不为合规而大规模重写。当前优先做基线和工程 P0/P1，保持已有 UI/UX 持续改善按固定规则推进。达到验收门槛前不得把整个应用称为成熟/完整/高 DPI 全适配/已签名/已审计安全。
- 资料依据（2026-12-31 核实）：[Electron security](https://www.electronjs.org/docs/latest/tutorial/security/)、[Electron IPC](https://www.electronjs.org/docs/latest/tutorial/ipc)、[Electron app paths](https://www.electronjs.org/docs/latest/api/app/)、[Electron release schedule](https://releases.electronjs.org/schedule)、[Electron 45](https://www.electronjs.org/blog/electron-45-0)、[Microsoft Windows High DPI](https://learn.microsoft.com/en-us/windows/win32/hidpi/high-dpi-desktop-application-development-on-windows)、[Windows Fluent](https://learn.microsoft.com/en-us/windows/apps/design/guidelines-overview)、[Electron crash reporting](https://www.electronjs.org/docs/latest/tutorial/crash-reporting)、[Windows SmartScreen reputation](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation)、[GitHub Actions secure use](https://docs.github.com/en/actions/reference/security/secure-use)。UI/UX 设计参考的最新产品与落地决策见专项规范。

