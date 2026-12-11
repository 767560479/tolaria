# Tolaria 上游修复移植计划

**目标：**落实 2026-12-11 评估报告的 12 组修复和性能改进，保留本分支定制功能；不混入可选新功能。

**基线：**`alpha` / `683196fb7`；上游 `63250a5c1`。用户已明确同意按评估建议执行。

**结构：**沿用现有 React/BlockNote/Tauri 边界；仅适配修复算法。双栏、保存队列、恢复记录、PicGo、Codex 网关及主题保留。

## 约束与验证

- Windows / PowerShell 7，原有 alpha 工作流，正常 hooks，不改 Git 配置或门禁。
- CodeScene waived。先保存全部候选文件 Codacy 基线，完成后比较完整文件，不仅新增行。
- 每组先写/移植行为测试，观察失败，再修改实现并跑相关测试；不以补丁试套代表验证通过。
- 无 UI 新文案则不翻译；新标签必须沿用 locales。无新用户动作，不新增噪声埋点。
- 安装包交由 GitHub Actions；本地执行类型、定向测试和相关静态检查。

## Task 1：安全交互、路径与中文类型

- [x] `ConfirmDeleteDialog.tsx` / `.test.tsx`：取消按钮按 Enter 调用取消；Tab 可达。先改旧错误断言并验证失败，再适配上游 `3d60c56f5`。
- [x] `note-list/useMultiSelectKeyboard.ts`、调用方和相关测试：Ctrl/Cmd+A 只对聚焦列表生效；表格/白板拥有自己的编辑快捷键。测试焦点、事件消费和原有列表批量操作。
- [x] `useGitFileWorkflows.ts` / `notePathIdentity.ts`：使用既有路径规范化查找历史笔记。用 Windows 混合斜杠和删除文件测试驱动。
- [x] `commands/typeCommands.ts` / 相关测试：非拉丁字母结尾不应用英语复数。验证中文、混合文和英语不规则复数。

## Task 2：编辑器与列表性能

- [x] `codeBlockLineNumbers.ts` / `.test.ts`：移植 `acb822fab` 最终算法，测试普通段落输入保留 marker DOM、代码块自身编辑和多步事务。
- [x] `mathInputExtension.ts` / 新回归测试：使用光标绝对位置反算公式范围，验证前置公式原子节点。
- [x] `note-list/NoteListViews.tsx` / 行为测试：以 entry.path 作为 Virtuoso key，重排保留行身份；评估有界恢复是否必要。
- [x] `editorFastMarkdownBlocks.ts` / `.test.ts`：按片段解析普通文本，保留转义、样式、链接、durable token。先加入大段文本与边界行为测试。
- [x] `BreadcrumbBar.tsx` / 测试：用尺寸和自身 DOM 变化触发测量，避免每次 React render 重建监听；测试标题、按钮、宽度变化和无关 rerender。

## Task 3：图片、大笔记和表格边界

- [x] `useImageDrop.ts`、`useSaveNote.ts`、IPC 头工具、Rust vault/file_cmds/lib.rs：图片和大笔记使用 raw bytes，路径/文件名以 UTF-8 base64 小头传递。保留小笔记 JSON 和 PicGo 路由。
- [x] 测试覆盖 Unicode 路径、图片内容、大笔记阈值、失败传播、错误请求和 vault 边界；更新 fixture desktop bridge。
- [x] 在现有创建编辑器和序列化边界安装表格跨度防护。测试负数、小数、过大跨度和普通有效表格；使用上游最终共享限制规则。
- [x] 更新架构文档，并为新增字节传输约定写 ADR；不更改现有 ADR。

## Task 4：Markdown 原文保真

- [x] 适配 `457d198d4`、`dc58e116d`、`fd8255e22` 和末尾换行修复，加入 source state、text diff、source patch 边界。
- [x] 将源状态绑定每个编辑器实例和实际 source，不改共享保存队列的 revision 身份；同步 rich/raw 打开与编辑链路。
- [x] 先验证未编辑往返不重写原文，以及局部修改、CRLF、围栏、行内代码和文件末尾 `---`；再验证双栏、保存失败/重试、切换笔记和恢复。

## Task 5：整体验证与交付

- [x] 独立审查各组 diff；修复新增发现，运行相关保存、恢复、双栏和输入法测试。
- [x] 应用/Node 类型检查、ESLint、locales、Rust 定向检查、Codacy before/after 和 diff-check。
- [x] 浏览器验证鼠标主要路径、焦点、布局和长文；demo fixture 清理。
- [x] 记录验证证据与未通过边界，正常 commit/push alpha；核查远端测试与安装包状态，记录本次未创建 Actions 运行。

## 执行记录

- 已核实工作区干净并切换至 alpha；沿用现有可用 checkout。
- Codacy 初始基线已保存；Opengrep 58 个触碰代码文件为零项，测试目录另行补扫；Trivy 当日数据库完整扫描为零项。
- 独立审查发现并修复长段落分隔符重复扫描、fixture BOM 丢失和共享引用链接源映射损坏。
- 规范 Markdown 的保存直接返回序列化结果，6000 行专用 <5ms 检查通过；表格边界采用明确类型和公共方法。
- 应用/Node 类型、ESLint、21 语言目录校验和定向回归通过；Playwright 5 条流程通过。
- Rust 本机因基线 lockfile 和缺少 llvm-cov 未完成执行；新增测试已加入 Windows runner。CodeScene waived。
- 已推送四组代码提交至 `alpha`，最终代码为 `0af6ae58d`；原文保真最终重跑 58 项通过，专用性能检查通过。全量运行的 34 个非新增失败已在原始基线逐项复现，另 9 个重叠旧源映射失败已修复。全量覆盖率保持未通过，不声称发布完成。
