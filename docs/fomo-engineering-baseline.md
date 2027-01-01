# FOMO 工程基线与补齐登记（2026-12-31）

基线源码：d8d5b86，package 1.0.83，Windows Electron 项目。依据 [统一产品与工程总纲](fomo-engineering-standard.md)、[FOMO UI/UX v1.1](fomo-ui-standard.md) 和实际代码/官方参考。以下是源码、配置与已有测试证据，不等同于正式安装环境、真实数据、全面安全审计。状态：已有＝源码/配置有直接证据；部分＝有基础但还缺统一/测试；缺口＝实际缺失或不一致；未核验＝不可宣称。缺口会进入持续任务的固定阶段。

## 当前实施快照（18:52，原始基线见下表）
- **ENG01/04/10：** 现栈、唯一设计规范、生成文件边界、协作规则、共享窗口/安全/诊断/恢复/几何模块已经落地；保留巨型业务壳分领域逐步重构，不做无收益重写。
- **ENG02/09：** 独立 AI 双轮实际视觉交互 409/409 帧稳定，整体 UI 首批壳实际 44 状态，菜单和主题本机首反馈约15/20ms、热 P95 15.9/22.8ms；仍须逐路径核查更多边缘状态、大库、低配和硬件实际指标。
- **ENG03：** 全局快捷键冲突真实提示、原生窗口跟随当前工作区，100%双屏、强制2x及200%逻辑缩放六窗口通过；真实混合DPI、物理屏幕断开、原生读屏未核验。
- **ENG05/06/07：** 旧配置事务迁移/并发保护、真实备份恢复、正式单实例限制、IPC来源分层和已授权资料边界落地；旧正式安装覆盖升级、真实外部服务/Plus、全渗透审计未执行。
- **ENG08：** 脱敏本机诊断、日志轮转、主窗/独立窗实际 renderer 崩溃恢复/致命退出验收完整；正式长期使用、硬件与突发断电需继续验证。
- **ENG11/12：** 安全依赖定向修复、当前审核0关联、CI最小权限和不可变 action、隔离NSIS/ZIP校验已落实。旧 HEAD 全门槛69/71，修正两份旧断言且相关验证10/10；5e0ec85 基线全量71/71、实际迁移与UX合约10/10通过（19:04，首次时序故障隔离重试通过）；UI/UX 后续改动使用定向实际验收。真实远程CI、正式签名、SmartScreen及普通权限真实升级不宣称通过；不自动发布。

## 初始基线（历史记录，不代表截至当前尚未修复）

| 工程域 | 当前直接证据 | 状态 / 需补齐 |
|---|---|---|
| ENG01 产品与技术基线 | package.json、.nvmrc：Electron 45.5.0、Node24.22.3、ProseMirror、esbuild、electron-builder，单仓库；Electron 45 为当前支持线中的现代版本 | 已有；固定技术栈与产品目标，不换框架；实际支持系统/架构及封装生命周期逐项验收 |
| ENG02 UI/UX 与设计系统 | docs/fomo-ui-standard.md、tonal-surfaces.css、ux-contracts.cjs、tests/ui-standard.test.cjs；首批聊天共享令牌、UX03实测 | 部分：其他页面/组件尚未按新标准迁移，不能称全部统一。继续共享组件族验收 |
| ENG03 Windows 桌面/窗口/DPI | main/compose/note/agent-window、float-tray：主窗400×600、新建420×420、笔记360×420、Agent360×480；托盘/关闭设置/开机启动、全局快捷键、位置处理 | 部分：原有真实缩放测试100/125/150%，200%与真实多屏 DPI/Snap/屏幕拔除未核验；globalShortcut.register 的 false/异常被静默忽略（main.cjs），冲突反馈缺口 |
| ENG04 架构与生成源 | desktop/业务模块、src/、dist/、build-editor、check-generated。dist/app.js 约388KB、classic.js约247KB、cards.css约349KB，desktop/main.cjs约72KB，已有清晰模块但全局壳和IPC/样式仍集中 | 部分：保留现有栈，先固定职责/生成源映射，后随组件族及业务拆分；禁止大重写和直接修改生成物 |
| ENG05 数据与隔离 | main.cjs userData 正式 AppData/Fomo、development-profile 拒绝真库重叠、storage-location 独立目录迁移复制校验；FileStore state.json/串行队列/atomicWrite、backups 默认60分钟30份及恢复预览；AI档案独立存储 | 部分：目录权威及迁移已有；可再生缓存、诊断与 Chromium sessionData 尚未独立明确，现有 localStorage 依赖必须先评估，绝不盲移。正式库加密未实现/未核验，不作保证 |
| ENG06 运行时安全 | main/compose/note/agent/float 窗口均 contextIsolation、sandbox、nodeIntegration false、webSecurity；主/笔记/Agent 检查主帧和来源，CSP/权限默认拒绝、safeStorage凭据、隔离测试 guard | 缺口：float-tray authorize 只验证 sender，不验证主帧/URL；部分窗口外链处理不统一。main.cjs 的 MEMOFLOW_ALLOW_MULTI_INSTANCE 绕过当前未限定开发版，正式单实例风险。全 IPC/文件路径/异常输入覆盖须分批复核 |
| ENG07 AI/MCP 与网络安全 | ai-settings/chatgpt-auth safeStorage、provider/endpoint scope、来源校验、授权、停止、外链解析、clipboard-image 公网地址/字节/超时边界；MCP stdio、显式范围及待收录 | 部分：保留真实范围和现有保护；跨边界负向用例、真实服务及本机向量认证未全验；不盲关 Electron Node fuse 导致 MCP 失效 |
| ENG08 可靠性与诊断 | 现有备份、恢复、关闭前草稿、错误 toast、updater.fail，Agent renderer-process-gone 处理。主启动失败显示错误 | 缺口：没有统一结构化 INFO/WARN/ERROR 本机日志/轮转/脱敏及全局 renderer/main/child异常诊断；未有明确本机崩溃恢复流程。不得直接开启远端 crash uploads |
| ENG09 性能 | UX03 可信指针首批菜单与主题热P95约15/21ms（36条，事件→渲染状态）、现有大库 worker 与5000条基准、来源检索局部优化 | 部分：统一启动、搜索、保存、窗口、关闭资源预算/同机矩阵待补，真实大库/低配/高DPI未核验 |
| ENG10 协作、依赖与风格 | .gitattributes LF、.gitignore 密钥/日志/数据/产物、package-lock 精确依赖、.nvmrc、Dependabot 周期检查、贡献/安全说明 | 部分：之前无 .editorconfig 与总纲；统一基本命名/边界规则而非格式化大仓库；依赖安全与许可复核、CI action 不可变 SHA 待做；不增加无收益复杂工具 |
| ENG11 测试、资料与发布门槛 | scripts/test-release.cjs 现有完整 Windows 回归、UX 合约报告、生成物比对、check-package、SHA256SUMS/BUILD-IDENTITY、GitHub draft recovery | 已有基础、部分：自动测试非实机完整验收，真机200%/真实AI/普通用户安装/完整更新验证未全做；加强工程不变量自动门槛，记录首次失败与重试根因 |
| ENG12 安装、签名、权限供应链 | Electron Builder ASAR NSIS perMachine:false / deleteAppDataOnUninstall:false、ZIP、稳定 AppId/GUID；updates 禁downgrade/quit自动安装、签名策略/校验程序和显式 unsigned 例外 | 部分：本机 signing:status 明确 none，实际正式签名未启用；普通权限安装及 UAC 验证未核实。desktop.yml job 对一般 PR/main 也配置 contents:write，checkout/setup/upload 引用版本 tag，需最小权限分离与固定 SHA。签名服务选择/购买、发布均需独立授权 |

## 补齐顺序（不把建规范当做已完成实现）

| 项目 | 优先 | 完成判定 |
|---|---|---|
| E01 正式版单实例与 IPC 来源边界 | P0 | 正式构建不能以测试变量跳过单实例；所有窗口 mainFrame/可信 URL 校验通过正常和非法来源测试；不破坏独立笔记、多草稿或 MCP |
| E02 文件/数据目录分类与迁移保障 | P0/P1 | 固化真库不可触碰、权威/衍生/配置/凭据分类；所有新增写入只进允许路径，验证并发/断电/备份/恢复；旧 SessionData 如需移动先独立演练并留可逆方案 |
| E03 全局错误、恢复与脱敏本机日志 | P1 | 级别/事件/轮转/关闭清理；模拟主窗/独立窗 renderer 失败及写入失败，原文件完好、有友好恢复入口；日志泄露检查通过，无远程 crash 上传 |
| E04 Windows DPI/键鼠/窗口行为 | P1 | 100/125/150/200%、实际多屏/Snap/移除屏幕、最小窗、焦点、中文IME、快捷键冲突、关闭到托盘和明确退出；真实 OS DPI 与模拟缩放分开记录 |
| E05 发布、依赖与供应链 | P1 | PR/main 无发布写权限，与发布tag权限隔离；可信 action 固定或等价锁、支持依赖审查、现有签名策略及原构建恢复验证；签名未授权标缺口，不购买 |
| E06 分层与组件抽取 | P1/P2 | 按领域逐步提取大型壳逻辑、共享窗口规则/IPC适配、AI与数据服务接口；迁移生成源边界/重复 CSS 时功能原样、无破坏，不做形式主义重构 |
| E07 体验统一与性能 | P1/P2 | 在 ENG01–12 基础和 UI/UX v1.1 约束下，组件族全使用处、所有正常/加载/失败/取消/返回、真实截图/点击与指标；P0/P1没有遗漏才标该阶段通过 |

每轮先核对当前实现及相关测试，再做最小可逆修复并记录提交、已验证/未验；连续工作不中断，但不并发修改正在回归的代码。用户不需逐页提醒。最终完整工程规范的建立与缺口实施是不同阶段；未验证条件要诚实保留。


## 17:21 建立规范后第一批落实与真实证据
- 新总纲、基线登记、仓库 AGENTS.md、贡献说明、PR 模板、开发流程、.editorconfig 与工程测试已建立；不更换技术栈、不重新组织历史仓库、不触碰正式数据。源目录、生成物、Windows最小窗口、数据权威位置、生命周期、依赖、签名发布等决策均据现实现明确。
- **E01 部分补齐：** 将测试多实例开关限制为源码版，正式版始终经过 Electron 单实例锁；共享 ipc-boundary.cjs 实现窗口/主帧/精确可信 URL 校验，迁移浮窗与新建窗口，查询只允许原页面草稿参数，不接受外部路径、子帧和碎片链接；浮窗禁止 webview。实际原页面浮窗入口与另外调用遗留原生浮窗接口/清空撤销原笔记字节不变（work/ipc-window-boundary-Um1aVr），新建与文稿恢复/并发隔离（work/compose-windows-7QZY6H）及独立Agent（work/agent-window-3GwqMN）通过；旧 mock 更新至真实主帧URL，增加伪造子帧拒绝。全部基础370/370。其余 IPC 端点和真实安装版启动行为仍需审查，尤其 legacy profile 迁移先于单实例锁且复制非事务化，存在部分目标残留风险，进入 E02 的故障与并发迁移专项。不能称 E01/E02 整体完成。
- **E05 依赖现状（2026-12-31）**：npm audit --package-lock-only --ignore-scripts（无安装/升级）返回30项关联发现，9 high、11 moderate、10 low、0 critical；不是30个独立可利用漏洞，需按打包运行时与构建时影响分析。报告 work/engineering-baseline-20261231/npm-audit.json。THIRD-PARTY-NOTICES 与构建证据确认 electron-updater bundle 包含 js-yaml 4.3.2，受到 [GHSA-2xrw-5p2q-h55j](https://github.com/advisories/GHSA-2xrw-5p2q-h55j) 的资源消耗风险范围；官方 npm registry 已确认4.3.3存在、electron-updater最新仍6.8.11且其依赖允许^4.1.0。优先独立评估更新器这条传递依赖的最小修补、重建 bundle 与版本/摘要/签名验证，之后处理构建期 tar/semver 等；不得盲目 npm audit fix 或一键升级。实际运行路径可触达性及补丁后的审计另验。签名状态检查为 none，不买证书，不发布、不建议用户关闭防护。
- 工程不变量测试验证本地窗口安全标志、授权新边界、版本/lock、NSIS用户安装、ASAR范围、atomicWrite、升级策略与规范映射；测试入口 npm run test:engineering-standard。不是全面安全认证；标准已建立但补齐任务仍继续。下一轮先完成 E01剩余及E02 迁移抢占/部分复制保护的实际负向用例，并分段解决运行时依赖风险 E05，再进行日志诊断 E03、快捷键/DPI E04。继续按相关UX合约验证，不中断用户数据。

## 17:37 工程回归与更新器修复
- 37d4a90 完成两轮独立 Electron AI 回归，各 46/46；基础 370/370；匹配 409 帧，408 帧相似、1 帧为 AI 梳理弹窗进场过渡尚未结束的截屏。实际复核并改用稳定截屏工具，验证对话框可见、透明度接近 1，独立发现流程通过（work/discovery-ai-kXsvLH）。未把截图相似度等同于设计或功能验收。
- **E05 运行时更新器子项：** 精确 override electron-updater/js-yaml 4.3.3（不影响根 5.5.0 或其他依赖），lock 仅替换该包版本、地址、完整性；由独立 npm ci --ignore-scripts 环境重构 bundle 与第三方声明，SHA256 二次构建一致。构建入口检测实际安装版本不符先失败，防止共享旧 node_modules 回退漏洞；独立依赖目录下一轮需切换到当前工作树专用，不能更新其他工作树共享依赖。锁定后的审计不再报告 updater 的该依赖节点；构建期仍有 3 个 js-yaml 旧版本节点和其他关联，继续分别处理。更新单测 6/6；真实模拟更新（下载校验、草稿写入故障阻止安装、重试、重启恢复独立草稿与引用数据）通过 work/update-smoke-IfiU62。不涉及实际发布、真实用户数据或系统权限改变。
- 下一步：E02 旧 profile 迁移事务及故障恢复，E03 脱敏诊断，E04 快捷键和真实 Windows DPI；E05 其他构建期风险单独验证。

## 17:41 旧 profile 安全迁移第一批
- E02 迁移不再向目标配置目录逐项写入。将允许迁移的文件复制至同级独立暂存目录，以逐文件 SHA-256 与原始目录检查验证，刷新复制文件，全部成功才同卷原子改名发布；源资料不写入、不删除。已有资料库或自定义路径配置优先，已有非空不完整目标必须显式恢复、保留两边；访问拒绝不会被误判成空库。
- 两个进程竞争发布只接受完成的目标；复制失败、突然退出与重试使用合成夹具验证。失败的正式启动停止且明确告知保留原目录，不再在另一个可写旧 profile 启动以免分叉。旧 Chromium 加密配置新迁移随完整快照保留，历史凭据修复移动至单实例锁之后、备份校验、临时文件刷新后原子替换。
- 13 项迁移测试、379 项基础测试；实际开发版额外通过浮窗 IPC read/clear/undo 与更新重启保留数据（work/ipc-window-boundary-O18hUM、work/update-smoke-xJ37* 以实际日志 xJJEpK 为准）。真实旧版本进程同时修改源、操作系统突然掉电和正式安装版迁移尚未验证；中断遗留暂存目录不会误作正式库，也不自动删除历史恢复副本。需下一阶段使用专门隔离的正式安装迁移验收，不触碰用户真实资料。

## 17:58 E03 本地诊断第一批（记录、隐私、导出）
- 83a7975 两轮实际 AI 回归 46/46 ×2，379 基础通过。409 对匹配帧中 405 相似；两张是实际页面相同但遮罩色差（空态与发现）；日回顾和未授权任务两张为截屏取到旧绘制状态，复查 DOM 后统一稳定截屏（work/discovery-check-vlpDHh/dark-review.png、work/agent-tasks-TDgTvv/task-unconfigured.png），实际画面已检查。不能仅凭截图相似度判定产品验收。
- **E03 第一批：** 明确 INFO/WARN/ERROR 类型、固定事件名、窗口角色、进程类型、有限错误码与数值、版本/时间；禁止传入原始错误、堆栈、笔记、路径、URL、凭据等。正式 Windows 本地诊断路径 `%LOCALAPPDATA%\Fomo\diagnostics`，开发/测试在各自隔离 profile；轮转最多 3×5MiB，14 日（下一次记录时清理）及异步重新脱敏导出。真实单实例后记录，启动时尊重已关闭状态；设置通用新增隐私与诊断两行，开关即时持久化，导出采用独占新文件，不覆盖既有内容。日志不可写不影响用户数据和操作。未开启原生 crash dump 或上传，无远程遥测。以 [Electron crash reporting](https://www.electronjs.org/docs/latest/tutorial/crash-reporting)、[Electron app events](https://www.electronjs.org/docs/latest/api/app)、[Node 24 process monitor](https://nodejs.org/download/docs/latest-v24.x/api/process.html) 和 [Windows LocalAppData](https://learn.microsoft.com/en-us/windows/win32/shell/csidl) 为依据。
- 6 项诊断单测（含真实 Node 子进程 fatal rejection，不吞错误），385 基础；隔离 Electron 强制终止独立 Agent 的 renderer 实测记录正确、子窗关闭、主窗可操作、笔记字节一致；禁用、持久化、下次启动不记录、真实写入失败类别及导出旧文件保护通过（work/diagnostics-smoke-sMKPpD、work/diagnostics-smoke-JaOZCh）。真实设置页截图已查看；发现/AI任务/全设置/更新器实机回归通过，详见 work/discovery-check-vlpDHh、work/agent-tasks-TDgTvv、work/settings-audit-EWH3Cx、work/update-smoke-Da649W。测试已加入发布检查；仍待主窗/文稿/笔记渲染崩溃后用户可恢复、致命错误显式退出以及实际安装版路径核验。
- **工程依赖隔离：** 当前工作树的 node_modules 已从共享 junction 切为私有物理目录（独立锁定依赖＋相同 Electron 45.5.0 运行时）；原 motion-system 仍为 4.3.2，没有被修改，保留工作区下回退 junction。当前实际使用 4.3.3，完整 build-editor 重建第三方公告、生成物与更新器 SHA256 1E108E6FA7941454421747D6F9CCEE5AED0ACC9E0CD3EF6B52569DC5E970CC1A 一致，无其他生成物差异。

## 18:11 E03 宕机恢复第二批（主动恢复与致命退出）
- 9c86e0b 双轮 AI 实机回归 46/46×2，385 基础通过；409 组匹配帧中 407 相似。空随机漫步两个画面仅遮罩色差；任务失败页另一轮抓到初始旧画面，使用共享稳定截图工具与明确可见状态重新实机验证（work/task-failure-frames-3e85KM/failure-open.png 已实际查看）。
- Main renderer 异常：废弃上一代的关闭/更新确认，清除仍未批准的安装准备和待处理的 Agent 编辑响应。原生提示用户重载或稍后；拒绝后托盘可重开，二次崩溃不循环，等数据写入安全后加载同一可信入口。更新批准及关闭等待增加代际校验，不允许旧异步回执触发安装/退出。已批准的正常退出不触发恢复，不强退独立编辑窗口，不假称未落盘输入已恢复。笔记、新建/文稿、Agent、浮窗子窗口只关闭失效的自身，明确轻提示及正常恢复入口，不删除草稿。主进程不可恢复异常/未处理拒绝记录有限类别，原生提示并非零退出，不继续写入或直接重启；启动失败也明确停止。
- 7 状态机单测；392 基础。实际 Electron 关闭等待时主渲染进程被终止，选择暂缓/再打开，恢复草稿；模拟更新准备时真实 renderer 消失，未安装、恢复；独立笔记和新建文稿 renderer 真实终止，原稿逐字节保留，重新打开/独立会话恢复且其他窗口不关闭（work/renderer-recovery-smoke-C7pPqU）。真实 Electron 主进程 uncaught 和 unhandled rejection 均非零退出，有脱敏事件，合成原库与草稿仍在（work/renderer-recovery-smoke-fAKbtc、work/renderer-recovery-smoke-pvAn2Y）。正常退出/拒绝保存/损坏草稿/托盘退出、更新、独立 Agent、笔记恢复、并行文稿、诊断及任务失败页全部目标回归通过（work/lifecycle-irYU16、work/compose-windows-2ta54J、work/diagnostics-smoke-jljgnR）；测试列入发布检查。真实物理机器断电与正式版故障不直接模拟，未发布。

## 18:15 E04 快捷键真实注册状态第一批
- 现有五个后台快捷键键位保留；根据 [Electron globalShortcut](https://www.electronjs.org/docs/latest/api/global-shortcut) 的真实 register boolean/isRegistered 校验，失败与异常分别记录，不虚构占用者。设置快捷键分后台/应用内，未注册明确文字与中性键位颜色、汇总、托盘替代入口及用户主动重试，仅尝试未注册项；托盘提示反映捕获快捷键真实状态。后台快捷键异步操作失败被捕获、脱敏日志和轻提示，不因未处理拒绝导致进程退出。正式版发现冲突只给轻提示，无强制弹窗；现有键位未替换。
- 3 单测、395 基础测试，真实 Electron UI 使用隔离模拟系统登记结果（false、异常、成功与重试），不抢用户真实快捷键，实际设置正常/窄窗/200%浏览器逻辑缩放重新检测可滚动到并操作，截图已查看（work/shortcut-status-c1nxLh、work/shortcut-status-7zHCWj）。实际设置回归、长文快捷键与 IME 防误保存、文稿保存恢复均通过（work/settings-audit-7r5sKf、work/writing-shortcuts-5MrY7J、work/writing-lifecycle-o5Hyx1）。测试加入发布门槛。
- 真实 Windows 无界面独立探针确认两块 2560×1440 显示器、均当前 100% OS 缩放，左屏负坐标、任务栏工作区正确（work/windows-display-probe-20261231/actual-displays.json）。200%逻辑缩放不能冒充真实 OS 200% 或混合 DPI；不改变用户显示设置。下一步保存窗口跨屏、移除屏幕/小工作区回收，其他界面 200%逻辑/强制设备因子边界。

## 18:29 E04 Windows 窗口几何与 DPI 第二批
- 2c7415c 双轮完整 AI 实机 46/46×2，395 基础，409 组匹配帧全部达到相似阈值；无额外需复核帧，不代表全产品设计永久无问题。继续按标准实施实际缺口。
- 主窗原先启动恢复只保留右侧200/底部100像素可能大幅屏外，还先受主屏尺寸限制；新增统一窗口几何适配，按目标显示器工作区恢复完整尺寸与矩形，兼容负坐标、移除屏幕、较小逻辑工作区、无效配置，主窗与笔记/文稿/独立Agent均使用动态工作区最小尺寸；普通拖动与贴靠不强制移位，显示拓扑/工作区变化才回收正常窗，最小化/最大化/全屏保持系统状态，恢复时才应用待处理边界。旧浮窗按主屏工作区自适应并在显示变化后重新定位。保留现有窗口关闭行为与历史草稿。
- 6 几何单测、401 基础测试；真实双 2560×1440 屏100%缩放的隐藏窗口跨屏、负坐标、模拟屏移除通过；Electron 强制 device-scale-factor=2 单独模拟（两屏逻辑1280×696、实际 native 矩形完整在内），不改变 Windows 用户显示设置（work/window-geometry-5ou67M）。实际合成主窗历史越界位置恢复及200%浏览器逻辑缩放六个真实界面：笔记主界面、AI设置、Agent、独立笔记、长文、独立新建文稿均无水平溢出，截图实查（work/high-dpi-1xc420、work/high-dpi-r2HBra）。真实 OS 200%及混合 DPI 当前不可验证；模拟物理屏移除不等同实际断开。
- 实际桌面启动、跨会话数据、协议链接、多窗口、窗口原生最小/最大/全屏与快捷键、Agent停靠/125%/150%交互、IPC边界、关闭重启及四种真实隔离渲染故障和主进程致命异常回归全部通过（work/smoke-6SVf9h、work/compose-windows-UnYh5k、work/window-controls-r81hrA、work/lifecycle-Nb7MjG、work/renderer-recovery-smoke-qAuYJB），无真实资料操作。新增几何及高缩放门槛，下一阶段 E05 精准依赖、签名/CI 权限；未发布。

## 18:31 E05 发布流水线最小权限与不可变依赖
- 根据 [GitHub Actions secure use](https://docs.github.com/en/actions/reference/security/secure-use) 与 [workflow artifact sharing](https://docs.github.com/en/actions/tutorials/store-and-share-data)，普通 PR/main/标签构建的 Windows job 仅 contents:read + actions:read，签名配置仍只在真实标签构建取用；只有受标签 push、首次 run attempt、构建成功约束的独立 publish job 获 contents:write。下载同次运行的保留构建，先分别验证 tag、commit、四项 SHA256，再调用现有安全 draft 发布脚本，绝不在 publish 重新编译。重试规则、30日恢复构建、手动恢复入口保持。checkout 不再把 token 保存在 git 配置。由四个官方 actions 仓库实际 git ls-remote v7 验证的完整 SHA pin，恢复流程同样固定 checkout/setup-node 并使用 .nvmrc；不变更用户仓库设置或发起远程工作流。
- 17 项发布安全模拟/策略测试通过，包括正确值、错误 tag/commit/hash、缺失资源、既有发布不可变以及构建权限边界。真实 GitHub Actions 执行和正式签名未授权，尚未验证；工作流只在本地提交。

## 18:36 E05 精确定向依赖与正式格式本地包验证
- 依据 npm 官方 registry 与 [GHSA-2xrw-5p2q-h55j](https://github.com/advisories/GHSA-2xrw-5p2q-h55j)、[GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6)、[GHSA-q6pp-gp3x-fc7h](https://github.com/advisories/GHSA-q6pp-gp3x-fc7h)、[GHSA-qxp6-2fh7-hvwj](https://github.com/advisories/GHSA-qxp6-2fh7-hvwj)、[GHSA-p9q2-3w37-w9wr](https://github.com/advisories/GHSA-p9q2-3w37-w9wr)、[GHSA-69rp-mmxg-f33g](https://github.com/advisories/GHSA-69rp-mmxg-f33g) 和依赖树，小范围锁定 js-yaml 4.3.3（根5.5.0不改）、tar8.2.3、minimatch11.0.31、glob-match1.1.14、semver7.8.6（仅7.x，5/6不改）。未 blind audit fix、未全局大升级；更新时间快照 npm audit --package-lock-only --ignore-scripts 为 0 关联（work/engineering-baseline-20261231/npm-audit-after-patch.json），不代表无任何可能漏洞。Updater YAML/semver 实际安装版本构建前必须匹配，不能误打旧版本；新 updater bundle SHA256 FD40858F8A68E50202569ED42016F2EB8698D37A440C9C4EB65A62EFA4C3EF55，第三方声明同步，其他生成物一致。根独立依赖目录安全同卷切换，保留当前工作树旧依赖回退，不修改其他工作树。
- 实际隔离 Windows 本地构建（非发布）：初次用户临时沙箱无法执行 makensis，改在项目独立工作目录使用现有合法执行能力、专属 builder cache，不修改系统ACL。完整 NSIS EXE + ZIP + blockmap + latest.yml 成功；115 个打包源码逐文件校验，未含用户数据/测试、feed 无凭据、安装程序 SHA512 与更新元数据一致；包证据 work/supply-chain-pack-stage-20261231/work/verified-release-1.0.83.json（cecdc23 + dirty 候选、release=false，未签名、未安装、未发布）。独立候选404基础、真实更新器实机回归通过，采用后根405基础及真实下载/校验、草稿保护、重启资料恢复通过（work/update-smoke-jJTWQK）。原备份和正式用户数据未改。正式签名需要用户提供合法证书/授权，当前明确未签名；不得假称 SmartScreen 信任。

## 18:49 E01/E06 剩余窗口信任边界与全量验收修正
- cb2e6fb 的完整发布验收在 18:47 自然结束：71 项中 69 首轮/隔离重试通过，metadata、实际 memo ID 迁移及 UX 合约覆盖 10/10 通过。失败两项为历史测试的断言未随已批准实现更新：安全导入文案现明确「仅合并笔记，不导入快照中的草稿、AI 对话、记忆或定时任务」，笔记菜单新增「AI 洞察」。未弱化原行为验证；按实际完整语义及菜单顺序更新，隔离回归均通过。首次 desktop Electron 注入错误，隔离重试通过，原始错误未有确定根因，不视为已消除。完整原始证据 work/release-gate-full-20261231 与 work/release-checks-cb2e6fb-20261231 保留，不篡改旧失败。
- 主窗/Agent/独立笔记/写作与本地文件统一复用 trustedWindowFrame；新增 trustedWritingHost 以主进程窗口登记区分 compose（仅可信路径可带 query）和 note（无 query/hash），验证实际 webContents 当前 URL、同一主帧、正确角色。非主窗剪贴板图片请求也经同一授权；写作 AI 所属 renderer 退出取消请求，独立 Agent 打开设置遇主窗崩溃时不向失效主窗发送 IPC。共享模块取代重复判断，不进行形式主义重写。
- 新授权单测覆盖 URL 不符、错误角色、子帧与 fragment；全部基础406/406，实际隔离修正后的 refinement/list-menu/IPC/独立笔记、多新建窗口/本地文稿/写作AI/Agent/renderer恢复均通过（work/ipc-final-check-20261231，10/10）。这不是在最新 HEAD 上重新完整跑71项；原完整基线与针对改动的回归分开记录。真实用户数据、账号及正式应用未改。

## 18:52 E07 实拍发现的浮窗主题割裂
- 真实全量 tonal 检查的 38 张存档截图、44 状态逐组浏览（work/tonal-audit-3ERjRJ），主界、菜单、标签、设置、分享、写作、短窗、Agent 等基本层次方向一致；发现深色内嵌浮窗硬编码白卡及浅色标签、窗口独立原生浮窗未使用已返回的主题。共享 tonal/accent 变量改为跟随主题，主界浮窗头部使用可读固定主题表面；原生浮窗同步跟随主题和系统模式、移除/悬停/焦点语义统一。不变更笔记内容、入口、关闭逻辑和写作正文。
- 实际原生浮窗 light→dark→light 切换、清空撤销、原笔记内容不变，实拍复查 work/ipc-window-boundary-4sEXUd。内嵌浮窗及 44 状态（work/tonal-audit-0Dwgfn）对比原基线主体布局几何不变；浮窗控件背景、卡片、文字、标签追加断言；卡片107项通过（work/card-layout-nESMhX）。旧测试曾明确要求暗色使用白卡，故以当前暗色笔记标签和共享卡片背景作为新验收，原旧失败日志保留。主题九套/重启保持、菜单回归已通过；独立真实复验3/3。标题底部空状态预留修正后纳入下一轮完整验收。
- 完整发布回归保留独立尝试的退出码、耗时、信号及 spawn 错误类别，并分段写原日志。孤立重试通过不等于首次失败根因已消除。下一次全量必须基于干净新提交，保留原证据目录。

## 19:05 工程首轮验收完成，优先回到 UI/UX
- 5e0ec85 干净提交的完整发布门槛在 19:04:40 正常结束，71/71、note metadata（7条）、隔离真实 memo ID 迁移、UX契约映射10/10全部通过。首次 test:visual-system 未完成 compose writing mode（等待编辑器创建后即点击，草稿恢复尚在读入，按钮不可用），第二次通过；新 attempts 字段保留两次耗时、退出码及原日志。原始结果 work/release-gate-final-20261231 和 work/release-checks；前一轮 cb2e6fb 的失败证据已归档 work/release-checks-cb2e6fb-20261231。不得把隔离重试说成首次就通过或最新候选已发布。
- 用户18:57指定下一步优先全局UI/UX。按固定组件族实机审查、真实可见问题定向改进与回归；不继续非必要底层重构。仍需真实OS混DPI、安装升级/签名/真实Plus及API验证，明确保留。交互AI请求所属窗口在renderer退出与取消的范围检查纳入后续实际UX待办，不盲动现有请求路由。
