# 编辑器优化本地验收与发布状态

日期：2026-11-30（Asia/Shanghai）。工作分支：`alpha`。本地验收基线提交：`0b34df2f66cf1ca8c096855aaf88a15ba71e3306`。

本次九项编辑器优化已在本地实现。下表记录推送前的本地验收结果，后续提交、发布及修复事件见末尾补记。CodeScene 初始豁免仅限本地；用户随后明确将其扩大到本次 Alpha 提交与发布，未取得的检查结果仍不标为通过。

## 实现范围

1. 本地恢复历史：按所属 vault 和规范化笔记路径保存 IndexedDB 快照，限制每篇 30 个版本和总计 32 MiB，提供预览、显式恢复和丢弃。
2. 保存失败处理：保留待保存版本，显示持续错误状态，支持重试、复制最新内容和另存副本；按实际成功版本确认保存，隔离重命名前后的写入队列。
3. 富文本查找替换：保留富文本模式，支持正则、替换、选区范围、匹配高亮和撤销；源码模式继续使用 CodeMirror 查找。
4. 源码块编辑：Mermaid 和 HTML 使用预览与显式应用对话框；校验 Mermaid，保留 HTML sandbox 限制，应用前复核原始块身份和内容。
5. 粘贴调整：按真实粘贴事务确定替换范围，提供保留结构、纯文本和 Markdown 调整；保留图片本地化及失败重试边界。
6. 大纲整理：整节拖动、菜单移动、标题升降级、全部折叠与展开，保留正文结构和撤销行为。
7. 选中文字 AI 编辑：仅发送明确选中的文本，先审阅结果再替换或插入，支持取消，并阻止过期结果覆盖后续修改。
8. 双栏编辑：各栏拥有独立编辑器、模式、选择和滚动状态，共用按笔记隔离的保存队列；全局命令及辅助面板跟随焦点。
9. 专注与统计：临时隐藏周边界面并恢复原状态，显示正文及选中文字统计，区分汉字和其他语言词数。

浏览器验收另修复了实际 BlockNote mount 清理返回值兼容、跨栏 readiness 广播、兄弟 React key 冲突、临时视图卸载阻塞保存、查找框焦点被后台重试夺回及后台栏重复大纲等问题。真实 swap token 失效回归覆盖新 swap 与 unmount 后执行旧 RAF，确认不会确认旧路径或解除新保存抑制。

## 本轮已验证结果

| 检查 | 结果与边界 |
| --- | --- |
| 本次涉及的测试 | 36 个文件、350 项测试通过；日志保留 React `act` 警告，不将警告隐藏或描述为零警告。 |
| 浏览器组合验收 | 7 项通过：富文本正则查找替换、源码查找、双栏独立模式及分别写回文件、源码校验与 HTML sandbox、大纲鼠标拖动、写入失败后的 IndexedDB 草稿预览及重试、AI 选区请求与显式应用。 |
| 实剪贴板验收 | 另 1 项通过：鼠标选择纯文本粘贴调整，单次撤销恢复原始富文本结构，周边正文保持完整。 |
| 视觉检查 | 已查看 Mermaid 源码预览对话框及双栏专注模式截图；控件、预览、编辑区和统计栏可见，无此次布局引入的遮挡或裁切。 |
| 前端生产构建 | `pnpm build` 通过（`tsc -b` 和 Vite，Vite 构建 2 分 32 秒）；保留部分 chunk 大于 500 kB 的体积提示。 |
| Lint、本地化、差异检查 | `pnpm lint`、`pnpm l10n:validate`、`git diff --check` 均退出 0；21 个本地化目录与 1,100 个英文键校验通过。 |
| Codacy | 88 个 touched/new TS/TSX 文件已纳入最终哈希清单；所有文件匹配最近一次扫描哈希，已完成批次未发现新增问题。最新 8 文件 Opengrep 执行成功、零发现、零解析及执行通知；逐文件 Trivy 8/8 成功、零发现。 |

浏览器使用 Chromium、真实渲染器和临时笔记文件 API，Tauri 命令桥与 AI 输出由夹具提供。它验证的是浏览器交互及夹具文件写回，不等同于原生 Tauri、真实模型服务或 Windows 安装包验收。未据此宣称原生输入法或实际模型供应商验收通过。

Codacy 覆盖限制：浏览器测试命中仓库 `.semgrepignore` 的日志提示；既有 `useEditorTabSwap.test.ts` 的 String.raw/反斜杠路径解析限制仍在；初始全仓扫描也有部分规则超时及部分解析通知。因此零发现不等于所有文件所有规则均完整覆盖。`pnpm codacy:gate` 返回“no added lines to analyze”，原因是当前 HEAD 与远端基线间没有已提交变更，不能用它替代工作区扫描。

## 尚未满足的发布条件

- CodeScene：无可用 MCP、`cs` CLI 或项目 API 凭据。未获得起始与最终项目分数、逐文件改善分数、pre-commit safeguard 或 change-set gate 结论。阈值保持 Hotspot 10.0、Average 9.99，未降低。
- 全量前端门禁：早前全量运行在修改过程中得到 505/525 个文件通过、5,188 项测试通过、65 项失败及 1 个未处理错误，不是最终版本认证。独立导出的干净起始提交对其中 19 个失败文件重跑，仍有 15 个文件、40 项测试失败。本次 350 项回归通过不能证明整个既有测试基线已恢复。
- 覆盖率：尚未完成前端全量覆盖率及 70% 门禁认证。
- Rust 和原生验证：`cargo test --locked --manifest-path src-tauri/Cargo.toml` 因现有锁文件需要更新而失败，锁文件未改动；`cargo llvm-cov` 未安装，85% Rust 覆盖率及原生 Windows UI 验收尚未完成。本次没有生成安装包。
- 本地化工具链：`pnpm l10n:translate` 已尝试，但缺少 Lara 凭据；20 个非英文目录新增的 64 个键已手动翻译。最终校验结果见上表，不能将手动翻译描述为自动翻译命令成功。

## 文档、遥测与工作区

- 新增 ADR 0184、0185、0186，更新架构、抽象及富文本使用指南；未增加依赖。
- 安全遥测事件包括 `editor_recovery_restored`、`editor_recovery_copy_saved`、`editor_paste_adjusted`、`editor_outline_section_changed`、`editor_selection_ai`、`editor_split_opened`、`editor_split_closed`、`editor_writing_focus_toggled`。元数据使用操作类型、状态及数量，不携带正文、路径、选区文本、提示词或模型输出。
- 扫描器产生的 `.codacy/codacy.yaml` 换行副作用已恢复到 HEAD。`demo-vault`、`demo-vault-v2`、`.codescene-thresholds` 及 Cargo.lock 未因本次最终验收产生改动。
- 完整日志、SARIF、88 文件 SHA256 清单及截图位于 `C:\Users\tzf\AppData\Local\TolariaDev\audit-editor-2026-11-30`。关键日志为 `vitest-touched-final.log`、`playwright-editor-final.log`、`playwright-paste-final.log`、`task-9-last-delta.md`、`task-9-final-manifest.json`、`final-build-checks.json`。

## 实际发布触发规则

仓库 `.github/workflows/release.yml` 监听 `alpha` 分支推送和 `stable-v*` 标签。推送 `alpha` 会构建并发布 Windows Alpha 预发布包，不会自动把分支合并到 `main`。Stable 需要先完成 `alpha` 到 `main` 的合并，再推送 `stable-v…` 标签；普通 `main` 推送不会发布。

应先恢复并通过适用门禁，再执行提交与 `git push origin alpha`。当前不执行合并、标签或发布操作。

## 推送前准备补记

收到 Alpha 推送发布指令后，119 个本次相关文件已整理暂存，远端 `alpha` 仍为起始提交。暂存范围校验补发现 `SelectionAiController.tsx` 末尾多一个空行，已仅移除该空行；该文件 ESLint 和 Opengrep/Trivy 补扫均通过，最终 88 文件哈希清单已更新。没有重跑行为未变化的已完成测试阶段。

`git diff --cached --check` 通过。CodeScene MCP、CLI 及 Process/User/Machine 三层凭据均不可用，提交前 safeguard 和推送前 change-set gate 无法执行。现有豁免仅限本地；当前仍未提交、推送、合并或发布。

## 本次 CodeScene 发布豁免

2026-11-30，用户在明确说明仓库 CodeScene 前置要求及当前工具/凭据不可用后，选择“本次豁免 CodeScene”。豁免范围现已扩展到本次 Alpha 提交与发布，不再仅限本地实现。未获得的 CodeScene 分数、safeguard 或 change-set verdict 仍不得标为通过；不降低阈值，不修改 Git 配置或钩子，不跳过其他检查。上文 CodeScene 阻塞记录描述的是取得本次明确授权之前的状态。

## 首次发布失败与 Windows 协议测试修复

`9200a779` 已正常提交并推送到 `alpha`。现有 fork pre-push 钩子按其原有策略将重型检查交给 Actions，未修改或绕过钩子。Windows 发布作业 `46402659184` 在 AI 协议回归中得到 2 通过、2 失败，未进入安装包构建。

原始错误位于测试 HTTP 服务的 `read_line`：Windows 返回 `WouldBlock (10035)`，服务线程 panic 后再由测试 `join().unwrap()` 冒泡。监听器为避免等待连接挂死而使用非阻塞模式；接收到的连接需要显式恢复阻塞读取。修复仅在共享测试服务的 accept 后增加 `stream.set_nonblocking(false)`，保留现有 5 秒读取超时及全部四个协议回归，不改变应用模型请求逻辑或发布门禁。

修改前后 Opengrep、Trivy 均零发现，无解析执行通知；rustfmt 与暂存差异检查通过。本机没有 MSVC linker，不能伪称本地 Rust 回归通过；已失败的 Windows 原生作业提供 RED 证据，修复后的 GREEN 及安装包结果由下一次 Actions 验证。CodeScene 沿用用户对本次 Alpha 提交发布的明确豁免。

## 原生协议通过与发布标签来源修复

修复提交 `956c0bc0` 已推送，Windows 作业 `46415551626` 的 AI 协议目标通过，NSIS 构建及上传成功。最终核对发现 `alpha-v2026.11.30-alpha.0001` 标签实际指向 `main` 的 `b4c18539`，并非构建提交 `956c0bc0`。该标签元数据不作为本次最终交付认证。

发布步骤未提供 `target_commitish`，创建标签时采用了默认分支。现已显式绑定 `${{ github.sha }}`，新增两项 Node 回归（观察到 2 项 RED 后修复至 2 项 GREEN），并将回归守卫接入打包流水线。不会移动既有标签；后续使用新 Alpha 序号，发布后再比较远端标签 SHA 与流水线提交。

修改该工作流前的 Codacy 发现为两处第三方 Action 未固定版本。已将 Rust toolchain 与 Rust cache 固定到各自官方 ref 的完整提交 SHA，保留 stable 工具链与 v2 cache 行为。Opengrep 发现 2→0；新回归脚本零发现；两文件逐项 Trivy 均零发现。原有 3 条 PowerShell 片段被 Bash 规则部分解析的通知保持一致，未抑制规则或声称完整解析。ESLint、Node 回归及差异检查通过。本项无 UI 文案变化，无需本地化；PostHog 不增加事件，因为仅修复 CI 标签来源及回归守卫。
