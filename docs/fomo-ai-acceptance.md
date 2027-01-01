# FOMO AI 全局 UI/UX：逐页逐帧验收账本

当前起始基线：86f8450，2027-01-01 01:50 用户扩展为全部 AI 相关页面和每一个实际交互入口。覆盖主界、独立 Agent、长文/笔记 AI、设置、搜索/发现、洞察/视角、任务、认知地图、随机漫步、相关笔记、每日回顾、外部连接，以及交互后呈现、返回和全局显隐；不再限制于对话与设置。以当前已有真实功能为基准，不为视觉盲目改算法和授权边界。以 [唯一 UI/UX 规范](fomo-ui-standard.md) 第 8 节八条原则及 UX01–UX10 为准，不另创风格。当前状态：**未通过整体验收**。用户无需逐项反馈。完整覆盖为 A01–A34；每个入口与操作前/后、hover/focus、点击、加载、成功、失败/停止、弹窗子页、返回和主题/缩放均需截图或可核对录帧，列出适用状态与不适用原因。

## 如何通过

1. 每个任务实际打开用户可见入口，用鼠标与键盘完成，覆盖正常、空、加载、失败/取消、恢复、长内容、下级入口及重复操作；不以隐藏 DOM 的程序调用伪装用户操作。实测正常浅/深、125/150% DPI、窄窗与 200% 极端；检查真实宽度、滚动、焦点、完整可读与视觉层级。记录截图、请求/存储结果、操作步数及判断依据。
2. **视觉否决**：任何重要信息截断、重叠、控件溢出、失去滚动可达、无意义重复项、同类视觉/语义明显割裂、非设计令牌值、普通内容大块强调色、错误焦点或不足对比，均为不通过。真实可选的模型名称、等级完整显示；图标来源真实，注意力始终留给内容。正常文字及辅助信息对背景≥4.5:1，焦点/非文字状态≥3:1。常用按钮≥28 CSS px，极窄记录例外≥24；表单≥32，主要可点列表≥36。视觉人工逐帧判断，不只判断几何。
3. **交互否决**：常用动作比最短路径多无意义步骤；重复输入/配置、点击无反馈、意外退出、误发送、无法撤销、草稿丢失、暗自替换模型或外发资料、伪造来源、成功状态与请求/写盘不符，均不通过。危险动作需显式确认；普通操作不弹模态。测量本地首反馈 P95≤100ms、可用面板 P95≤300ms（冷热分别至少5次）；超时可恢复，远程模型耗时与本机界面分开。
4. **证据门槛**：每项最低有真实截图路径、任务经过/结果、对应回归及明确观察；新修复后用当前版本复验相关入口，不能把旧版本证据冒充当前验收。PASS 行统一证据格式：版本：提交哈希；截图：work/实际目录/实际文件.png（可列多张）；交互：实际步骤与结果；回归：命令与结果；视觉结论：观察与明确判定。使用 node scripts/check-ai-acceptance.cjs 验证验收账本和截图文件存在，脚本不能替代人工视觉判断。标记“PASS”前必须满足该项实际条件；缺证据列 PENDING，经复现明确失败列 FAIL。“真实服务未授权验证”单列，不得用模拟结果替代；不使用用户真实额度。对话设置当前完整流程两轮独立复审均无重要新问题、P0/P1/P2未解决项为0才可宣布开发版体验合格。正式发布另需用户授权和发布回归。
5. 不按平均分掩盖问题，一个否决项即不合格。P0 数据/外发/稳定性，P1 核心路径不可用/误操作，P2 可见一致性/效率/交互质量；P3 可选审美探索不扩张范围。每项未通过必须写明确原因、下一动作、修复回归；只向用户反馈实质阶段性结果。

## 完整任务流清单

状态：PENDING 尚未完成符合本门槛的完整复审；FAIL 已定位不合格；PASS 全部条件及证据满足（不能仅代表自动测试通过）。以下旧截图/回归只是基线资料，不直接算本轮 PASS。

| ID | 任务及明确验收点 | 状态 | 基线/问题与后续证据 |
|---|---|---|---|
| A01 | 主/长文/独立聊天打开、收起、再次展开：一点击聚焦、合理留白、不覆盖正文、恢复原位置；空态按实际资料，不出现无意义信息 | PENDING | 当前 27c6b7b 双轮聊天32/32人审；全局最终双轮验收待完成。前证据：最新 1ef7106 聊天视觉专项已通过相关实机路径，当前完整视觉与跨模块双复审待完成。前证据：最新 5691c04 相关专项已通过，双轮完整视觉复验待完成。前版证据：版本：903b3f0；截图：work/ai-docked-panels-L2sF1V/main-desktop-preserved-dock.png、work/ai-docked-panels-L2sF1V/writing-wide.png、work/ai-providers-JuNDNL/chat-archive-failed-dark-narrow.png；交互：三个宿主打开、收起、恢复；400px实际窗口注入旧尺寸后编辑器138px、工作区160px、无覆盖，稳定后编辑器200px；回归：test-ai-docked-panels、test-agent-window、test-ai-providers（正反序55/55、417基础）；视觉结论：正常停靠保留正文，快速缩窄时不挤压至不可用。 |
| A02 | 会话顶部：新建、历史、重命名/分支（实际支持）、删除、More、独立窗、返回；无重复导航，删除确认且不影响原文 | PENDING | 当前 caeb35c 真实长文历史点击36px，专项通过；27c6b7b 双轮聊天32/32；全局最终双轮验收待完成。前证据：最新 1ef7106 聊天视觉专项已通过相关实机路径，当前完整视觉与跨模块双复审待完成。前证据：版本：903b3f0；截图：work/agent-chat-uHW65T/history-list-1440.png、work/agent-chat-uHW65T/history-actions-400.png、work/ai-drafts-kuiNRH/history-dark-narrow.png、work/agent-archive-read-EytXQP/read-recovered-dark.png；交互：新会话、历史搜索、重命名/分支/删除、独立返回、草稿恢复、读取失败原地重试并恢复原会话；回归：test-agent-chat、test-ai-chat-drafts、test-agent-window（同版正反序55/55、417基础）；视觉结论：菜单单层，窄窗历史及危险操作区分。 |
| A03 | 模型/服务/等级：真实原始 ID、完整官方显示名、真实 logo、仅支持等级、默认值可理解、全目录滚动、无多余搜索与匹配统计；切换不改全局默认，授权确认不重复 | PENDING | 当前 27c6b7b 双轮模型选择/官方模拟目录及档案复审；全局最终双轮验收待完成。前证据：最新 1ef7106 聊天视觉专项已通过相关实机路径，当前完整视觉与跨模块双复审待完成。前证据：版本：903b3f0；截图：work/model-picker-5AdgKT/main-narrow.png、work/model-picker-5AdgKT/writing-200.png、work/chatgpt-auth-2rwELP/04-official-current-picker.png；交互：模拟官方目录和真实标识、模型及支持等级选择、滚动末项、不改全局默认；回归：test-model-picker、test-chatgpt-auth、test-ai-providers（同版正反序55/55、417基础）；视觉结论：真实logo/官方名称等级、窄窗文本完整，无搜索和数量冗余。 |
| A04 | 输入与附件：Enter/Shift+Enter/IME、可选 Ctrl+Enter、粘贴/拖放图、预览/移除、发送中停止；不显示没用的按钮；错误保留未发输入 | PENDING | 当前 27c6b7b 双轮聊天32/32、实际附件；全局最终双轮验收待完成。前证据：最新 1ef7106 聊天视觉专项已通过相关实机路径，当前完整视觉与跨模块双复审待完成。前证据：版本：903b3f0；截图：work/agent-vision-Km8gCO/compose-image.png、work/ai-docked-panels-L2sF1V/writing-real-attachments.png、work/ai-docked-panels-L2sF1V/writing-stream-stopped.png；交互：输入快捷键、图片粘贴拖放/移除、停止与未发草稿恢复；实际合成附件；回归：test-ai-vision、test-ai-docked-panels、test-chat-general、test-ai-chat-drafts（同版正反序55/55、417基础）；视觉结论：输入区简洁，仅生成时出现停止；附件按需展示。 |
| A05 | @ 笔记、技能、权限、历史与更多：菜单可见、清晰、鼠标键盘、动态 resize 不消失，ESC 仅关闭一层，实际来源数量正确 | PENDING | 当前 caeb35c 历史行及27c6b7b 双轮工具弹窗；全局最终双轮验收待完成。前证据：最新 1ef7106 聊天视觉专项已通过相关实机路径，当前完整视觉与跨模块双复审待完成。前证据：版本：903b3f0；截图：work/agent-interaction-frames-Eg191w/zoom-200-400-scope-before.png、work/agent-interaction-frames-Eg191w/welcome-last-light-400-1.5.png、work/chat-rich-markdown-UqlpzT/skill-catalog-race-after.png；交互：真实CDP鼠标命中与滚轮末项、Escape两层恢复；技能目录刷新后保持手动选择；回归：test-agent-interaction-frames、test-writing-chat-sources、test-chat-rich-markdown（同版正反序55/55、417基础）；视觉结论：菜单可达，资料范围清楚，候选内容实际出现。 |
| A06 | 真实上下文：范围、当前选区/文稿、旧快照、笔记增删、历史与关于我；空文稿不显 0 字、不重复入口，实际请求与展示一致、原文不偷发 | PENDING | 当前 27c6b7b 双轮真实引用与上下文；全局最终双轮验收待完成。前证据：最新 1ef7106 聊天视觉专项已通过相关实机路径，当前完整视觉与跨模块双复审待完成。前证据：最新 5691c04 相关专项已通过，双轮完整视觉复验待完成。前版证据：版本：903b3f0；截图：work/writing-chat-sources-hTpehY/context-expanded.png、work/writing-chat-sources-hTpehY/main-context-narrow.png、work/agent-history-evidence-STLL0h/history-evidence-narrow-dark.png；交互：选中素材、历史默认排除、显式旧快照 opt-in、真实请求计数和原文匹配；回归：test-writing-chat-sources、test-agent-history-evidence、test-agent-search-handoff（同版正反序55/55、417基础）；视觉结论：资料层级清楚，无未授权原文发送；真实深色正文对比11.06:1。 |
| A07 | 回复交付：普通 Markdown、长代码/表格、链接、引用展开/回原文、复制、长消息与窄屏；正文清晰可读，来源真实，允许回到写作 | PENDING | 当前 27c6b7b 双轮回复及成果交付；全局最终双轮验收待完成。前证据：最新 1ef7106 聊天视觉专项已通过相关实机路径，当前完整视觉与跨模块双复审待完成。前证据：版本：903b3f0；截图：work/ai-reading-ux-v7yGJB/dark-compact.png、work/chat-rich-markdown-UqlpzT/writing-table-440-2.png、work/agent-chat-uHW65T/agent-source-inspector.png；交互：实际 rich Markdown/代码复制、表格本地横滚、链接、引用与返回；回归：test-ai-reading-ux、test-chat-rich-markdown、test-writing-chat-sources（同版正反序55/55、417基础）；视觉结论：内容区不横向溢出，代码/表格独立滚动，来源可核对。 |
| A08 | 正常/流式等待/停止/失败/重试：有反馈、不中断工作、不假成功、不重复外发，滚动随用户意图、部分内容可恢复 | PENDING | 当前 27c6b7b 双轮流式/失败/恢复；全局最终双轮验收待完成。前证据：最新 1ef7106 聊天视觉专项已通过相关实机路径，当前完整视觉与跨模块双复审待完成。前证据：版本：903b3f0；截图：work/agent-chat-uHW65T/agent-failed.png、work/agent-chat-uHW65T/agent-wait-first-token.png、work/ai-docked-panels-L2sF1V/writing-stream-stopped.png、work/agent-archive-read-EytXQP/read-failed-dark.png；交互：模拟真实流式等待/停止/错误/重试协议，保留部分内容与草稿，核对未重复请求与归档读写失败的安全恢复；回归：test-agent-chat、test-agent-stream-integrity、test-ai-docked-panels、test-chat-general（同版正反序55/55、417基础）；视觉结论：状态反馈及时、局部呈现，失败未冒充完整答案。 |
| A09 | 结果应用与保存：候选预览、差异、复制、显式写入、撤销、只读权限，原文/草稿/附件安全；会话重启恢复 | PENDING | 当前 27c6b7b 双轮候选、来源与只读；全局最终双轮验收待完成。前证据：最新 1ef7106 聊天视觉专项已通过相关实机路径，当前完整视觉与跨模块双复审待完成。前证据：版本：903b3f0；截图：work/chat-rich-markdown-UqlpzT/skill-catalog-race-after.png、work/ai-docked-panels-L2sF1V/writing-result-edit.png、work/detached-edit-DhXYay/main-edit.png；交互：候选预览、差异、只读与显式应用，手动修订两种异步时序不调用模型，不改原文；回归：test-chat-rich-markdown、test-writing-ai、test-agent-detached-edit、test-ai-artifact（同版正反序55/55、417基础）；视觉结论：候选实图可见，写入动作清楚，未应用状态明确，无重复标签。 |
| A10 | 设置服务商：未配置→账号/API/本机→模型→测试→保存/切换→返回；官方标识、名称与思考强度一致；所有模型可达；测试和配置就绪区分 | PENDING | 当前 27c6b7b 双轮服务商与连接；全局最终双轮验收待完成。前证据：最新 5691c04 相关专项已通过，双轮完整视觉复验待完成。前版证据：版本：903b3f0；截图：work/ai-providers-JuNDNL/00-provider-catalog.png、work/ai-providers-JuNDNL/00-model-catalog-last.png、work/chat-settings-final-zoom-prqOhX/Settings-440-2.png；交互：配置服务、模型目录205条末项、切换、模拟成功/失败连接，原始ID正确；回归：test-ai-providers、test-ai-settings-frames、test-chat-settings-zoom（同版正反序55/55、417基础）；视觉结论：200% 默认服务名称122 CSS px约一行，层级与标识清楚。 |
| A11 | 账号授权/管理：官方入口、返回、取消、已授权/未授权、账号切换、注销、重试；不中断其他服务、不虚报套餐或实际用量 | PASS | 版本：903b3f0；截图：work/chatgpt-auth-2rwELP/01-unconnected.png、work/chatgpt-auth-2rwELP/02-connected.png、work/chatgpt-auth-2rwELP/03-narrow.png；交互：隔离模拟账号授权、取消、切换及管理，禁止虚报实际额度；真实Plus未调用；回归：test-chatgpt-auth、test-ai-settings-draft-guards（同版正反序55/55、417基础）；视觉结论：连接前后明确，不把模拟授权当作真实账户验证。 |
| A12 | 通用：发送方式、字号、自动滚动、权限与自定义指令；即时预览、保存/取消可控、跨宿主一致 | PASS | 版本：903b3f0；截图：work/chat-general-0T65mP/general-settings.png、work/chat-settings-final-zoom-prqOhX/General-440-2.png、work/chat-general-0T65mP/writing-follow-off.png；交互：发送方式、字号、自动滚动、权限、自定义指令，跨宿主验证；回归：test-chat-general、test-chat-settings-zoom、test-settings-autosave（同版正反序55/55、417基础）；视觉结论：极窄说明独立行116/124px，完整标签可读。 |
| A13 | 档案：列表、添加、编辑、复制、删除、真实连接/模型/努力/权限、快捷应用；不重复配置、状态真实、错误/退出保草稿 | PENDING | 当前 27c6b7b 双轮档案实际加载与失败；全局最终双轮验收待完成。前证据：最新 5691c04 相关专项已通过，双轮完整视觉复验待完成。前版证据：版本：903b3f0；截图：work/chat-profiles-OHdpqC/profile-editor.png、work/chat-profiles-OHdpqC/profile-model-loading.png、work/chat-profiles-OHdpqC/profile-model-failure-dark-narrow.png、work/chat-profiles-OOWsK9/profile-model-failure.png、work/chat-profiles-OHdpqC/writing-profile-readonly.png；交互：新增、编辑、复制、模型、等级、权限与草稿保护；获取失败紧邻按钮、恢复重试、取消旧请求与新档案隔离；回归：test-chat-profiles、test-ai-providers、test-ai-settings-draft-guards（正反序55/55、417基础）；视觉结论：失败不藏于底部，深浅窄宽清晰，真实权限一致。 |
| A14 | 技能设置：浏览、搜索、查真实指令、自定义、复制/编辑/删除，和聊天技能入口对应、权限无回退 | PENDING | 当前 27c6b7b 双轮技能设置；全局最终双轮验收待完成。前证据：最新 5691c04 相关专项已通过，双轮完整视觉复验待完成。前版证据：版本：903b3f0；截图：work/ai-settings-frames-wsRo3C/minimum-dark-skill-editor.png、work/chat-settings-final-zoom-prqOhX/skill-save-440-2.png、work/agent-flomo-bVWxgZ/member-skills-narrow.png；交互：技能浏览、指令展开/搜索、创建编辑复制删除、取消焦点返回；回归：test-ai-settings-frames、test-ai-settings-draft-guards、test-ai-flomo-flow、test-chat-rich-markdown（同版正反序55/55、417基础）；视觉结论：单一编辑表单，窄宽可达，技能真实可选。 |
| A15 | 记忆、关于我与连接设置：按需显示、真实范围和权限、搜索/展开/返回、MCP 配置复制与收件箱；只在授权后操作，不自动外发 | PASS | 版本：903b3f0；截图：work/ai-settings-frames-wsRo3C/light-memory-empty-no-actions.png、work/ai-settings-frames-wsRo3C/minimum-dark-about-editor.png、work/mcp-capture-uqRzYm/mcp-config.png；交互：记忆范围、关于我、配置复制、外部收件箱实际本机授权和草稿操作；回归：test-ai-memory、test-ai-memory-profile、test-mcp-capture、test-ai-settings-frames（同版正反序55/55、417基础）；视觉结论：无记忆时隐藏无用动作，MCP实际配置可见且边界明确。 |
| A16 | 全局共用视觉：六个标签与子页、字体/颜色/间距/图标/悬停/禁用/焦点/动画一致，浅深、100/125/150/200% 视窗，按钮和末项可滚动到达 | PENDING | 当前 27c6b7b 双轮聊天及设置视觉；全局最终双轮验收待完成。前证据：最新 1ef7106 聊天视觉专项已通过相关实机路径，当前完整视觉与跨模块双复审待完成。前证据：最新 5691c04 相关专项已通过，双轮完整视觉复验待完成。前版证据：版本：903b3f0；截图：work/ai-global-zoom-qYmboQ/minimum-200-insight-catalog.png、work/chat-settings-final-zoom-prqOhX/Settings-440-2.png、work/agent-interaction-frames-Eg191w/contract-dark-400-zoom-1.5.png；交互：63状态在正常/窄窗100/125/150/200%实际缩放、对比/焦点/菜单与末项、交互后状态；回归：test-ai-global-zoom、test-ai-surface-matrix、test-chat-settings-zoom、test-agent-interaction-frames（同版正反序55/55、417基础）；视觉结论：共享组件和颜色间距统一，全部关键入口可达。 |
| A17 | 效率：打开对话、打开模型/@/技能、打开设置及切换页、输入反馈、重复开关的冷热 5 次 P95 与任务步骤 | FAIL | 版本：903b3f0。独立窗口 work/ai-entry-latency-detached-0raiP5/summary.json 冷333.3/热317.4ms，首反馈30.1/28.4ms；长文 work/ai-entry-latency-writing-hdzltb/summary.json 冷86.7/热48.4ms；成熟5000条 work/ai-entry-latency-detached-4uFE0S 冷331.3/热348.2ms。独立窗口未达到300ms标准。 |
| A18 | 跨窗口、错误、快速切换、并发、真实授权边界及发布前回归：两轮独立视觉+交互，基础/相关回归，重要问题清零并记录未测真实服务 | PENDING | 版本：903b3f0，正反序55/55、417基础，各719帧；正序554无明显差异、162局部、3完整变化；反序558/159/2；所有变化人工复核，档案、历史引用、日期与认知地图另查。此前两项修复已通过完整复验，未发现新的重要视觉问题；A17仍未达到性能标准，因此最终验收未关闭。 |
| A19 | AI 搜索、扩展与本地语义：关键词/标签/范围输入、轮次、匹配/无结果、扩展请求、向量可用与不可用、加载/失败/停止、原文查看、选材后跳转对话/洞察，真实结果不被视觉简化 | PENDING | 最新 1ef7106 聊天视觉专项已通过相关实机路径，当前完整视觉与跨模块双复审待完成。前证据：版本：903b3f0；截图：work/semantic-search-5g6aFR/search-empty.png、work/semantic-search-5g6aFR/search-dark-selected.png、work/semantic-search-5g6aFR/search-expansion-failure.png；交互：关键词/扩展/向量、无结果/失败/停止、选择保留、打开原文与交接；回归：test-ai-semantic-search、test-agent-search-handoff、test-ai-empty-states（同版正反序55/55、417基础）；视觉结论：搜索主操作清楚，失败局部解释，选材不丢失。 |
| A20 | 全局洞察入口及视角目录：七类/35内置视角、搜索/状态、每个卡片、打开详情、返回、默认/切换；逐个检查描述、图标、字号、层级和长字文本 | PASS | 版本：903b3f0；截图：work/ai-insight-frames-ulXtrX/light-catalog-featured.png、work/ai-insight-frames-ulXtrX/dark-view-act.png、work/ai-global-zoom-qYmboQ/minimum-200-insight-catalog.png；交互：实际35视角及分类浅深、逐项打开详情及返回，最近和我的空态；回归：test-ai-insight-frames、test-ai-insights、test-ai-global-zoom（同版正反序55/55、417基础）；视觉结论：同一视角视觉层级一致，无冗余快捷动作，对比符合验收。 |
| A21 | 视角详情/自定义：公开描述与分析指令区分、创建/编辑/保存/复制/删除、指令展开、范围权限、选择后生成入口；不改内置提示词算法，草稿保留 | PENDING | 当前 f4ff0c5 自定义字段与实际范围5.17:1、35视角专项；全局最终双轮验收待完成。前证据：版本：903b3f0；截图：work/insights-catalog-5vY4sx/custom-view-editor-narrow.png、work/insights-catalog-5vY4sx/custom-draft-protected.png、work/insights-catalog-5vY4sx/inner-view-contract.png；交互：创建/编辑/保存/删除自定义视角；分别查看描述、分析指令、范围，未保存保护；回归：test-ai-insights、test-ai-insight-coverage、test-ai-global-zoom（同版正反序55/55、417基础）；视觉结论：表单聚焦、描述不冒充私有提示词，返回有保护。 |
| A22 | 全局洞察真实范围：默认/时间预设、自定义日期起止/跨月/无效区间、标签多选/层级、抽样与全量实际数量、范围确认、取消/返回；消息与实际发包一致 | PASS | 版本：903b3f0；截图：work/insight-full-GQ97xU/insight-cancelled-scope-200.png、work/insight-coverage-61JOQm/coverage-report.png、work/insight-coverage-61JOQm/date-zoom200-400.png；交互：日期标签、抽样与完整范围、真实201条和75符合/60实际发包与原文一致，取消后原选择恢复；回归：test-ai-insight-coverage、test-ai-insight-full、test-ai-insights、test-ai-insight-frames；视觉结论：默认完整范围、内部请求数仅展开后可查，200%标签自然换行且按钮真实数量可见。 |
| A23 | 洞察执行：选视角→真实生成、等待/流式/失败/取消/重试、空资料/资料变更/过大范围；反馈清楚，原始内容与授权不变，无假进度、无重复请求 | PASS | 版本：903b3f0；截图：work/insight-full-GQ97xU/insight-failed-200.png、work/insight-full-0StIcj/insight-running-200.png、work/insight-full-0StIcj/insight-cancelled-scope-200.png；交互：真实合成201条覆盖、真实鼠标停止、失败返回及重试、晚到响应不入历史；真实浅深模式对比≥5.17/6.72，原笔记不改、未完成报告不保存；回归：test-ai-insight-full 双主题、test-ai-insight-coverage、test-ai-insights、test-ai-insight-frames、同版正反序55/55、417基础；视觉结论：仅显示真实范围和进度、技术前缀消除、主次动作明确、停止后内联反馈，200% 分析详情一行和201条按钮可见。 |
| A24 | 洞察结果阅读与交付：完整正文/Markdown、恰当标题和层级、引用定位/展开原笔记/返回、复制全结果/分享长图、保存文稿或笔记、继续对话、重新分析；不截断和虚构证据 | PENDING | 当前 f4ff0c5 单笔记报告平面阅读、实际完整交付；全局最终双轮验收待完成。前证据：最新 5691c04 相关专项已通过，双轮完整视觉复验待完成。前版证据：版本：903b3f0；截图：work/insights-catalog-5vY4sx/insight-share.png、work/ai-insight-frames-ulXtrX/insight-report-zoom-2-copy.png、work/insight-coverage-61JOQm/coverage-report.png；交互：复制完整结果/分享图、保存草稿、继续聊、源编号定位、视角重选；回归：test-ai-insights、test-ai-insight-frames、test-ai-insight-coverage、test-ai-web-reading（同版正反序55/55、417基础）；视觉结论：正文清晰、来源按需展开，200%可滚动至所有交付动作。 |
| A25 | 洞察历史：记录列表、搜索/选择/切换/删除或清空确认、旧结果与准确范围、上次视角/筛选返回、分享与继续聊；不把旧快照误作新资料 | PENDING | 当前 f4ff0c5 历史5.17/4.66:1及选中层次；全局最终双轮验收待完成。前证据：最新 5691c04 相关专项已通过，双轮完整视觉复验待完成。前版证据：版本：903b3f0；截图：work/insights-catalog-5vY4sx/member-history.png、work/insights-catalog-5vY4sx/member-history-narrow-actions.png、work/insights-catalog-5vY4sx/member-history-empty-search.png；交互：历史搜索/切换/确认删除、重载旧范围与报告、继续聊和分享；回归：test-ai-insights、test-ai-history-limit、test-ai-flomo-flow（同版正反序55/55、417基础）；视觉结论：宽双栏窄单栏，历史无结果明确，旧快照准确。 |
| A26 | 笔记卡片/详情单条洞察：悬停右上角、菜单/直接打开、锚定本笔记与弦外之音相关范围、仅此笔记、切换视角、报告引用/返回、历史与交付；不阻断笔记编辑 | PENDING | 当前 f4ff0c5 单笔记报告实机通过；全局最终双轮验收待完成。前证据：最新 5691c04 相关专项已通过，双轮完整视觉复验待完成。前版证据：版本：903b3f0；截图：work/insights-catalog-5vY4sx/single-cancel-preserved.png、work/insights-catalog-5vY4sx/single-failure-retry-preserved.png、work/insights-catalog-5vY4sx/quick-card-continuation-narrow-dark.png；交互：笔记卡片入口、单条与关联范围、单条取消及失败返回均保留仅此笔记，实际两次请求各1条且未保存失败报告；报告、切换视角和继续聊；回归：test-ai-insights、test-ai-insight-full、test-ai-insight-coverage、test-ai-insight-frames、同版正反序55/55及417基础；视觉结论：仅当前笔记真实标识，停止反馈内联、恢复范围清楚，报告动作可达。 |
| A27 | AI 任务及 Agent 管理：列表/空态、技能、任务创建/编辑、计划时间/范围/权限/启用、保存/取消、运行、暂停/删除/确认；不得自动调用未授权模型 | PENDING | 当前 最新星期视觉专项与真实调度通过；全局最终双轮验收待完成。前证据：版本：903b3f0；截图：work/agent-tasks-E7foYQ/task-unconfigured.png、work/agent-tasks-E7foYQ/dark-narrow-task-editor.png、work/agent-tasks-E7foYQ/task-rules.png；交互：模拟任务创建/编辑/范围/计划/授权、启停、保存取消/删除和历史入口；回归：test-ai-tasks、test-ai-task-failure-frames、test-ai-task-backup（同版正反序55/55、417基础）；视觉结论：未配服务权限与状态明确，窄窗表单和菜单可滚动。 |
| A28 | 任务运行后的结果及恢复：运行状态/失败/过期/取消/重试、历史筛选/选择、结果内容/真实来源/保存/引用/未读状态与返回，备份恢复默认停用 | PENDING | 当前 最新星期视觉活动影响专项回归通过；全局最终双轮验收待完成。前证据：版本：903b3f0；截图：work/task-failure-frames-w8eyTO/running.png、work/task-failure-frames-w8eyTO/dark-minimum-history.png、work/agent-tasks-E7foYQ/task-report-zoom-2-save.png；交互：真实隔离运行状态、停止/失败/历史、真实来源报告复制保存、备份恢复默认停用；回归：test-ai-tasks、test-ai-task-failure-frames、test-ai-task-backup（同版正反序55/55、417基础）；视觉结论：报告滚动与反馈层级一致，错误不会冒充成功。 |
| A29 | 认知地图：入口/空态、聚类与向量授权、时间轴/密集节点/缩放/拖曳、主题选择详情/原笔记、失败/取消恢复、深浅主题及低 DPI 可读性 | PASS | 版本：903b3f0；截图：work/topic-map-GNdebF/map-note.png、work/topic-map-GNdebF/map-dark-narrow.png、work/topic-map-dense-goreda/dense-vector-dark-200.png、work/topic-map-7Ec0GC/map-text.png；交互：第一可读帧不再透明，三次专项及两轮全量通过；时间轴/密集主题/本地向量、失败与取消、跳原笔记和返回；回归：test-topic-map、test-topic-map-dense、test-ai-empty-states、test-ai-global-zoom（同版正反序55/55、417基础）；视觉结论：地图聚焦数据, 原文真实主题可读，密集主题可达。 |
| A30 | 随机漫步：起点、关联/标签筛选、换一批/重复、中心与旁卡、缩放、历史路径、选择/原文/引用/洞察、停止/无结果/错误/返回；不打断原工作 | PASS | 版本：903b3f0；截图：work/walk-3nEROb/walk-first-step.png、work/walk-3nEROb/walk-dark-trail.png、work/walk-3nEROb/walk-dark-vector-failed.png；交互：换起点/踏步、关联筛选、回退、语义检索失败、原文及洞察交接；回归：test-random-walk、test-ai-local-related、test-ai-empty-states、test-ai-global-zoom（同版正反序55/55、417基础）；视觉结论：只有真实足迹后展示回退，关联及返回清楚。 |
| A31 | 相关笔记与发现：笔记详情相关列表、推荐原因/排序/筛选/负反馈撤销、原文查看、继续探索/扩展搜、相关资料整理、候选与保存；实际证据匹配 | PENDING | 最新 1ef7106 聊天视觉专项已通过相关实机路径，当前完整视觉与跨模块双复审待完成。前证据：版本：903b3f0；截图：work/discovery-ai-rG3esZ/03-narrow.png、work/discovery-ai-rG3esZ/discovery-failure.png、work/semantic-search-5g6aFR/related-menu-dark.png；交互：相关详情/筛选、选材/整理与停止失败、来源核对、转短/长草稿；回归：test-discovery-ai、test-ai-semantic-search、test-detail-relations、test-ai-local-related（同版正反序55/55、417基础）；视觉结论：明确来源及授权，失败信息简洁，草稿操作不改原笔记。 |
| A32 | 每日回顾与编辑器的 AI 快捷入口：回顾关联/洞察/继续聊/返回卡位，笔记和长文选区工具/右键/技能/上下文/候选修订/应用撤销；不可覆盖原文，交互后呈现完整 | PENDING | 最新 1ef7106 聊天视觉专项已通过相关实机路径，当前完整视觉与跨模块双复审待完成。前证据：版本：903b3f0；截图：work/ai-review-frames-d8S9gZ/review-ask-ai.png、work/ai-review-frames-d8S9gZ/review-dark-returned.png、work/writing-ai-4hdwZl/ai-comparison.png；交互：每日回顾入口/返回位置、原文与AI小菜单、选区/候选/应用撤销与真实来源；回归：test-ai-review-flow、test-writing-ai、test-writing-review-rail、test-writing-chat-sources（同版正反序55/55、417基础）；视觉结论：保留原工作路径，候选和正文区分，回顾进度不丢失。 |
| A33 | 记忆与外部连接的结果路径：生成范围与真实覆盖、碎片/对比/生成/失败或取消、编辑与启用/禁用、来源核对、MCP/收件箱接收/预览/入草稿/丢弃/失败；无数据和无授权不伪装可用 | PASS | 版本：903b3f0；截图：work/memory-full-dlOpFA/memory-running.png、work/memory-evidence-4Wh2Y3/memory-compare-zoom-2-answer-a.png、work/mcp-capture-uqRzYm/inbox-stale-checksum.png；交互：80/80实际合成记忆覆盖、比较、取消失败保留数据，外部草稿预览/校验/丢弃；回归：test-ai-memory-full、test-ai-memory、test-mcp-capture、test-ai-memory-profile（同版正反序55/55、417基础）；视觉结论：按需展开记录和结果，真实外部授权，校验失败不删除原件。 |
| A34 | 全局 AI 可见性/备份恢复/跨模块接续：每个真实入口显隐、复原状态、全局设置与主题/窗口/DPI联动、跨页引用、恢复、真实数据安全；逐页逐帧前后巡检及独立第二轮 | PENDING | 最新 1ef7106 聊天视觉专项已通过相关实机路径，当前完整视觉与跨模块双复审待完成。前证据：版本：903b3f0；截图：work/ai-visibility-nvhbDx/visibility-settings.png、work/task-backup-layout-6BKfK0/backup-narrow-dark.png、work/ai-surface-matrix-N4ndTH/minimum-dark-aiTabMemory.png；交互：全局显隐、跨窗接续、备份恢复隔离数据、主题尺寸联动及两轮复审；回归：test-ai-visibility、test-ai-task-backup、test-ai-surface-matrix、test-agent-window（同版正反序55/55、417基础）；视觉结论：可见性与恢复一致，浅深窄宽入口完整，未触碰真实资料。 |

## 复审核验门槛

- 第一次完整实机巡检：PENDING（逐项记录），第二次独立重走：PENDING。不得同一截屏重复作为第二轮证据。
- 真实账户/服务现场：未授权测试；只使用隔离库、合成笔记、模拟服务。最终如实披露。
- 只有 A01–A34 全 PASS、两次全覆盖复审 PASS、实际真实账户/服务边界披露完整、基础和涉及回归全过，才可宣称开发版体验合格。未经用户批准不得发布、推送合并、替换正式版。


---

## 历史功能验收记录（79d9e59，以当时版本为准，不代表当前体验门槛）

截至 2026-12-31 北京时间清晨，功能验收基线为本地开发分支 `feat/ai-connected-thinking` 的 `79d9e59`。本轮未合并、发布、替换正式安装版，也未使用真实账号额度。

## 已完成的核心能力

- **服务与设置**：独立服务配置与凭据保护；ChatGPT 登录及 OpenAI 兼容服务、本机 Ollama 连接流程；全局 AI 入口、记忆、技能与隐私、外部连接分离。
- **对话与引用**：原问题扩展检索、真实选材预览、来源范围与字符数核对。当前笔记引用保存实际发送文本及精确位置；历史问答继续使用，旧笔记原文默认不重发，可明确选择后附带。截断、断流和不存在的引用不会伪装成完整证据。
- **洞察与写作**：35 个可选洞察视角、真实筛选与采样范围、历史洞察、来源定位、复制、分享与笔记/文稿草稿；写作候选、手动修订、格式化插入与撤销。统一简单富文本的修订保留格式，混合格式和评论等结构继续保护。
- **发现与积累**：真实相关短笔记、随机漫步、认知地图，本机词项关联及显式启用的语义向量检索。大库推荐移至后台线程，原排名规则和来源不变。
- **记忆与定时任务**：库内独立持久化记忆与个人背景；逐批全量记忆选项、真实证据核对；主动授权的定时任务、真实选材范围、可编辑草稿与历史记录。定时任务只在应用运行时执行，错过超过 15 分钟不补发。
- **本机连接与恢复**：本机 stdio MCP 默认只读，可另行勾选仅提交待收录记录。备份 v5 包含独立 AI 定时档案；恢复时全部停用并重新授权，旧快照兼容，损坏原档保留；JSON 合并导入仅导入笔记，不隐式恢复 AI 档案。

## 验收结果

- 353/353 基础测试。
- 33/33 实际 Electron AI 工作流，包括独立 Agent、洞察、记忆、发现、写作、定时任务、检索、向量及外部连接。
- 10/10 独立交叉工作流：关闭、导入导出、写作生命周期、素材流程、关系、色彩、图标、视觉系统、Notion 风格编辑交互及侧边栏。
- 21 种浅深色实际页面状态（含原生 400×600 最小窗口），20 帧真实编辑交互，以及 420px 深色 Agent 键盘与发送可达性。
- 封装形态的 Windows 可执行程序与 ASAR 工作线程、MCP 标准输入输出和待收录队列通过实际检测。
- 合成 5000 条笔记本机检索热路径由约 100ms 降至约 9ms，排名、分数与依据对照一致。600 余条笔记的实际窗口首次探索面板约 23ms 出现，计算随后后台完成。数值为本机合成基准，不代表所有设备或真实模型速度。

验收命令：

```
npm test
npm run test:ai-regression
npm run test:ai-full
```

关键 AI 回归已加入发布前测试门槛。完整流程的可复查日志位于本机项目 `work/ai-regression-*`，本次功能验收结果为 `work/ai-regression-bjtiGx/results.json`。

## 验收边界

903b3f0 正序 work/ai-regression-ijVSB9、反序 work/ai-regression-4rTipn 各55/55，417基础通过。每轮719帧，正序554无明显差异、162局部、3完整变化；反序558/159/2，人工复核全部变化；档案加载/失败/只读、历史、日期、覆盖与认知地图另查。A01/A13通过全量复验，当前32/34，A17独立窗口333.3/317.4ms未达300ms，A18 PENDING，不宣称完成。验证使用独立合成笔记库、真实 Windows/Electron 窗口，以及模拟的服务响应、流式协议和授权流程。真实 ChatGPT Plus 账号模型效果、服务商实际额度、未安装的本机向量模型质量，未以模拟测试代替真实结果。未声称取得或复刻 flomo 私有算法、模型提示词或其会员模型效果；依据会员页面实际行为及公开资料构建 FOMO 自身机制。

正式发布与实际服务商连接后体验应作为单独验收事项。当前开发分支保留可接续，正式库和正在使用的安装版本未动。

903b3f0已通过双轮全面视觉与交互复验。当前产品5691c04新增跨窗口保存隐藏渲染、欢迎页快捷操作组、统一设置保存栏和洞察来源列表专项；相关实际专项和417基础通过，完整当前版本双轮复验开放。A17独立窗口性能仍FAIL，优先解决可见视觉问题，不重复几十毫秒试验；A18 PENDING。

### 上下文重构专项（2027-01-01）

当前产品 8e557c4：429/429 基础，33/33 正序与 33/33 反序聊天工作流（work/ai-regression-fWzEZu、work/ai-regression-hUUvzQ）。专用 test-agent-library-context 覆盖四宿主、真实本地统计/检索/续页、请求级外发校验、会话隔离、仅对话、选源/记忆/文稿、低匹配扩词与全量范围护栏。详见 fomo-ai-context-architecture.md §6。此为专项通过，A01–A34 当前全局最终验收仍开放，A17 不标通过；真实账号和模型质量未验。

### 工作区开放式问法反证修复（2027-01-01 15:19）
14:43 实机截图证明上一版固定意图判断不足。依据 fomo-workspace-agent-design.md 研究和实际实现 50617da、0ee33ac，原生工作区工具、兼容规划、全库主题与经同意的笔记文稿完整阅读、完整范围与来源预览区分均已接通。442基础通过、正反各33/33；证据 work/ai-regression-hxJmXN 和 work/ai-regression-qw03Qt。当前全局非聊天独立模块最终验收仍开放、A17保持FAIL；真实服务效果未测，未发布。
