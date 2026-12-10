# 开发流程速查

这份文档回答三个问题：开工前做什么、改完怎么交、发布前检查什么。第一次做开发时看一眼就够。

## 当前项目状态（2026-12-10）

### 已完成与发布依据

- Fomo **v1.0.71 已正式发布**，不是草稿或预发布：[下载与更新说明](https://github.com/tanyaoo/Fomo/releases/tag/v1.0.71)。安装包、ZIP、blockmap 和 `latest.yml` 已上传；公开更新元数据版本为 1.0.71。
- [PR #32](https://github.com/tanyaoo/Fomo/pull/32) 已 squash 合并；正式主分支与版本标签指向 `09e25ee6fae826413893abc9ac659cfc7df5601c`。开发分支原提交 `0d2cf18` 与该提交代码树一致，提交号不同来自 squash，不能据此判断漏推送。
- PR 检查 [48489759228](https://github.com/tanyaoo/Fomo/actions/runs/48489759228)、主分支检查 [48491353679](https://github.com/tanyaoo/Fomo/actions/runs/48491353679)、正式发布检查 [48500494745](https://github.com/tanyaoo/Fomo/actions/runs/48500494745) 均为成功。
- 正式流水线通过发布测试、生成物一致性、Obsidian 包检查、Windows 打包及产物身份与 SHA-256 校验。本次收尾只修改文档，复核这些已完成结果，不重复运行产品测试，也不声称新增实机验收。
- 本阶段成果包括独立窗口短笔记/长文模式、居中编辑区、共享正文设置、字号快捷键与保持、格式菜单及正文原位图片；主笔记区继续使用独立缩略图样式。另含此前设置分类、侧栏布局和主题切换等界面调整。

### 工作区与保存位置

- 后续开发工作目录：`D:\AI\Codex\Fomo\work\motion-system`。本次状态文档保存在 `codex/release-1.0.71-status` 分支，起点为上述正式发布提交；查看最新文档提交请用 `git log -1`，不要把它误当成新产品版本。
- 根工作区 `D:\AI\Codex\Fomo` 仍在 `codex/release-1.0.66`，存在 9 个未跟踪文件，均未处理；不要在根工作区继续最新版本开发或覆盖这些文件。
- 另有 `work/electron-editor-updates`（`80a25fc`）及 `work/security-dependencies`（`383b042`），检查时均干净，未删除。
- 已执行 `git worktree prune`，仅清除目录不存在的 `D:\AI\Codex\fomo-engineering-p0\Fomo` 登记；剩余 4 个有效 worktree，未删除实际工作目录或分支。

### 已知边界与待办

- Windows 代码签名尚未配置；v1.0.71 是未签名版本，不应宣称签名问题已解决。
- 长文能力已部分落地，但不代表完整复刻 Typora；长文需求文档中的未验收功能仍是候选项。短笔记/长文分类菜单只讨论过，未作为本次交付实现。
- `docs/motion-audit.md` 中尚未覆盖的连续交互、长内容和性能场景保留原有边界；用户已要求本阶段停止扩大审查，不继续自动实测或修改。
- GitHub 依赖或安全告警不属于本次发布收尾验收，不能用 Windows CI 成功替代安全告警清零。

### 后续修改：独立笔记窗口（2026-12-10，未发布）

- 分支 `codex/note-window-layout`：独立笔记窗口改为带左右和底部留白的卡片，阅读及编辑正文继承主程序设置；工具栏统一共享图标和矩形发送按钮，取消灰色分隔线，置顶使用共享图标。
- 快速记录在笔记窗口右侧打开独立新建窗口，空间不足时限制在屏幕可用区域；复用已有草稿窗口，不覆盖其内容。
- 独立笔记窗口新增长文编辑入口，居中展开并编辑原笔记；返回短模式恢复先前尺寸（受屏幕边界限制）。新建窗口与笔记窗口的模式切换均为展开/收拢图标，无可见模式文字，保留悬停及无障碍提示。
- 已验证：420 个单元测试、`npm run build`、`test:desktop`、`test:compose-editor`、新增 `test:note-window`（360/700px、深浅色、长文切换、右侧新建、笔记保持）通过，并查看隔离 Electron 截图。
- 未通过项：`test:detail-relations` 在进入独立窗口场景前的复制步骤超时（`testCopyText/testCopyHTML`），单独重跑仍失败；不声称该完整回归通过，也未将其作为本次布局修改的已证实回归原因。新建编辑器初次并行运行有剪贴板超时，单独重跑通过；桌面剪贴板测试应顺序执行。
- 本次不改版本号、不替换 v1.0.71 安装包；后续从本分支继续验收上述窗口，合并前保留完整详情回归未通过这一限制。

### 下一次开发起点

1. 进入上述 `motion-system` 工作区，运行 `git status`、`git worktree list`，获取远端最新 `main`，核对当前状态记录是否仍适用；保留现有改动。
2. 先明确下一项用户需求及验收标准，再从最新远端 `main` 创建 `codex/` 开头的独立开发分支；不要继续在旧版本根工作区或复用版本标签开发。
3. 使用 Node 24；现有开发预览入口为 `scripts/start-dev-preview.ps1`，或在正确 Node 环境下运行 `npm run dev`，界面文件变更支持自动刷新。主进程/IPC 变更需要退出托盘进程后重启。本次未重新启动预览或验证快捷方式。
4. 仅运行改动相关检查；按原流程提交、推送、PR、等待检查后 squash 合并。后续正式发布需另有用户授权；不移动或重建 `v1.0.71` 标签及已发布资产。

## 一、开工前

拿到一个新改动，先确认三件事，别急着写代码。

1. 开一个分支，名字说明这次要干什么：`git switch -c fix/settings-tab-switch`。所有改动都留在这个分支上。
2. 确认它在做什么：一句话写下“改之前是什么现象，改完之后应该是什么样”。这句话后面要填进 Pull Request。
3. 跑一遍现有检查，确认起点是干净的：`npm test`。如果这一步就红了，先修好再动手。

主分支 `main` 上不要直接改东西。改坏了想回退时，会分不清哪些是这次的、哪些是原来的。

## 二、改的过程中

一次只做一件事。想把两件事一起改，就开两个分支。这样出问题时能单独撤回，评审时也容易看懂。

改完就验证，别攒到最后：

```powershell
npm test                  # 单测，最快，每次改完都跑
npm run check:generated   # 如果改了 dist/ 或 src/，跑这个确认生成物一致
npm run test:desktop      # 如果改了桌面窗口、菜单、托盘，跑这个
```

改了 `dist/` 里的文件，要先 `npm run build` 再跑 `check:generated`。只改测试或脚本则不用。

## 三、交出去

1. 先看这次到底改了什么：`git status` 和 `git diff --stat`。确认没有夹带私人笔记、附件、密钥或 `release/` 里的安装包。
2. 提交：`git commit -m "修复设置页切换标签不刷新"`。信息写“做了什么、解决什么问题”，不要写“更新一下”“改改”。
3. 推送并开 Pull Request：`git push -u origin fix/settings-tab-switch`，然后在 GitHub 上按模板填。
4. 等 CI 变绿再合并。CI 跑的就是上面那几条命令，本地通过通常就意味着远端通过。

合并方式默认用 squash：一个分支压成一个提交进 `main`，历史干净。代价是分支上的提交 SHA 会变，所以判断“某个分支是否已合并”要看文件内容，不能只比提交号。

## 四、发布前

发布只做一次，做完不要重来。顺序是：

1. 同步改 `package.json` 和 `package-lock.json` 的版本号。
2. 在 `CHANGELOG.md` 顶部加一条，写清楚改了什么。
3. 本地跑 `npm test` 和 `npm run test:release`。
4. 提交版本号改动，合并到 `main`。
5. 打标签并推送：`git tag v1.0.63` 然后 `git push origin v1.0.63`。
6. GitHub Actions 会自动构建、校验、发布到 Releases。

同一版本号不能重复发。构建中途失败时，用 Actions 里的 “Recover existing draft release” 输入原始运行编号恢复，不要重新打标签。

## 五、收尾

分支合并后删掉它，本地和远端都删：`git push origin --delete fix/settings-tab-switch`。多余的分支攒多了，下一步该做什么会看不清。

Dependabot 的升级分支属于正常待办，合并或关掉时说明理由即可，不要随手批量删除。

## 六、环境

本项目要求 Node 24，版本写在 `.nvmrc`。如果本机默认不是 24，在当前终端执行以下命令切换，然后再跑测试：

```powershell
. D:\AI\Codex\Fomo\work\use-node24.ps1
```

按 `work/setup-profile.ps1` 的一次性设置装好自动切换后，进入仓库目录就会自动用 Node 24，这一步可以省略。
