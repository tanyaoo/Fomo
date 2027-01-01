# FOMO 仓库开发约定

- 全部任务先读 `docs/fomo-engineering-standard.md`（总纲）与 `docs/fomo-engineering-baseline.md`（实际缺口、优先级、验收登记）；依规范判断工程域和风险，不能另起平行规则。涉及UI/UX再读唯一专项规范。

- UI/UX 任务必须先读 `docs/fomo-ui-standard.md`。它是全局唯一执行规范；历史方案、页面检查点只提供证据。
- 先确定适用 UX 合约（任务/入口/状态/错误/返回/数据/响应指标），再识别共享组件及所有同类使用处，依据实机证据修改根组件/令牌；禁止凭页面感觉不断追加 CSS 特例。
- 使用 `docs/ux-audit-checklist.md` 和 `docs/fomo-ai-ui-audit.md` 按实际入口建立证据，遵循阶段门槛，包括受影响合约的 `npm run test:ux-contract -- --group UXxx` 及真实操作证据；不得把功能测试数量当审美验收，不让用户逐页质检。
- 新改的 UI 必须使用 `dist/tonal-surfaces.css` 的语义变量。现存遗留 CSS 分组件迁移，必要例外记录原因、范围、验证。
- 保留用户既有体验偏好、主题、数据、功能和安全边界；隔离 Electron 测试、合成数据、模拟 AI 服务。未经授权不发布、不替换或重启正式应用。
- 正在执行的独立回归结束后再修改源文件；本地小批次提交、记录截图及未通过/未验证项。

