# 编辑器分栏布局修复验收

日期：2026-12-01（Asia/Shanghai）。分支：`alpha`。起始提交：`09224368`。布局修复提交：`4851e2df`。

## 修复范围

- 上次引入分栏容器后，内部编辑器失去原有的撑满规则。1920 像素测试窗口中，可用宽度为 1670 像素，内部编辑器仅占 757 像素。
- 在内部编辑器根节点补充 `flex-1`、`min-w-0`，消除右侧非预期空白。
- 将该根节点声明为命名容器 `@container/editor`，让现有窄屏内边距规则按各栏宽度生效。1280 像素双栏中的短标题不再被挤成两行。
- 新增两种窗口宽度的布局回归，覆盖单栏、双栏、专注模式及恢复单栏。测试固定英文界面，并等待目标笔记标题实际显示后再继续，避免冷启动时首篇笔记尚未打开便被下一次打开操作取代。
- 用户明确授权本项目整体豁免 CodeScene，已记录于根目录 `AGENTS.md`。CodeScene 记为豁免，不记为通过；未修改阈值、Git 配置或钩子。

## 已完成验证

- 两项布局回归先在原代码观察到右侧留白失败，修复后通过。另为窄栏标题观察到约两倍行高的失败，补充命名容器后两项布局回归再次通过，并查看实际页面截图。
- 六项既有浏览器工作流通过：双栏独立模式及分别保存、源码对话框、目录拖动、粘贴调整与撤销、保存失败恢复及重试、AI 选区审阅。双栏流程的冷启动等待失败已通过测试等待条件修复并单独复测通过。
- `Editor.test.tsx` 55 项、`SplitEditor.test.tsx` 7 项通过。保留既有 React `act` 警告；全量覆盖率尝试中也再次通过了 55 项 Editor 测试。
- `pnpm build` 通过，包含 TypeScript 构建和 Vite 生产构建；保留大于 500 kB 的 chunk 体积提示。
- `pnpm lint`、正常提交钩子及 `git diff --check` 通过。
- `pnpm l10n:validate` 通过：21 个目录、1100 个英文键。没有 UI 文案变更，不需要翻译命令。
- `demo-vault` 和 `demo-vault-v2` 无改动。测试使用临时夹具，不接触用户笔记。

浏览器验证使用已安装的 Edge、真实渲染器及临时笔记文件 API，Tauri 桥和 AI 结果由夹具提供。它不是原生 Tauri 安装包验收；本轮未安装或启动新的原生版本。

## 安全检查

- 使用仓库配置的 Opengrep 和 Trivy，修改前后无新增发现；Editor 文件的 Opengrep 为 0→0，两份代码文件的 Trivy 均为 0→0。Trivy 使用 2026-11-30 已缓存的漏洞库，完整配置扫描成功。
- 安全 ESLint 的 Editor 文件为 0→0。测试文件被既有 ESLint 配置及 `.semgrepignore` 排除；该覆盖限制没有记为实际扫描通过。测试文件另有 Trivy 扫描。
- `pnpm codacy:gate` 通过。Windows 下使用审计目录中的临时适配，将 shell 启动器转交给同版本的 Windows Codacy CLI（`1.0.0-main.376.sha.799aab5`），并仅规范化 Biome JSON 中未正确转义的 Windows 路径。原始及规范化报告均保留；未删除发现、关闭规则或修改仓库扫描脚本。
- Biome 原有两项 `noConfusingVoidType` 提示不在新增行上，未作为本次新增问题处理。

## 尚未满足的发布门禁

`pnpm test:coverage --maxWorkers=2` 已启动。停止时已报告 9 个失败文件、31 项失败；发现门禁为红后停止后续全量运行，未取得前端覆盖率达到 70% 的认证。

使用独立 Vite 测试配置，对唯一生产代码改动提供起始提交的 Editor 源码，复核两项代表失败，两项均在改动前状态下失败：

- `App Cmd+1 hides sidebar and note list (editor-only mode)`。
- `useTabManagement (single-note model) handleSelectNote replaces the current note when selecting a different one`。

这证明已有基线失败，不能证明全部失败都属于既有问题，也不能替代完整覆盖率认证。CodeScene 豁免不扩大为测试或覆盖率豁免，因此尚未推送 `origin/alpha` 或触发新的安装包发布。

本次未改 Rust，未运行 Rust 覆盖率，不报告 85% 通过结论。没有新增组件、依赖、数据模型或架构决策；无需新增 ADR 或修改架构文档。PostHog 不增加事件，因为仅修复现有布局及稳定测试等待条件，没有新增用户操作。

完整日志、SARIF、基线对照结果、Windows 适配和截图位于 `C:\Users\tzf\AppData\Local\TolariaDev\audit-layout-2026-12-01`。

## 本次推送与合并授权

2026-12-01，用户在收到上述测试、覆盖率限制及发布确认后，明确指令“推送，并合并main”。据此，本次获准在已披露的检查限制下推送 `alpha`，并将其合并、推送到 `main`。上文“尚未推送”的记录描述取得本次授权之前的状态；未通过的检查仍不记为通过，也不将本次授权扩大为以后任务的测试或覆盖率豁免。

操作保留正常 Git 钩子，不使用 `--no-verify`，不降低阈值，不修改 Git 配置。此节记录操作前的授权；远端提交和安装包状态以实际执行结果为准。
