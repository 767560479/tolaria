# 字数统计并入底部状态栏验收

日期：2026-12-04（Asia/Shanghai）。分支：`alpha`。起始提交：`beee2cd8`。

## 实现

- 取消正文下方单独占据高度的统计行，在已有全局状态栏右侧显示简短字数。
- 简短字数为汉字数与其他词数之和。选中内容时，原位显示“选中 / 全文”；详细字符数、汉字数、词数保留在点击展开的弹层中，不修改既有笔记元数据的计数口径。
- 双栏仅挂载当前操作栏的统计控件。复用现有焦点归属和显式编辑栏引用，源码选区只读取当前 CodeMirror 实例。
- 使用 renderer 范围的 Portal 目标连接编辑栏与底栏，统计更新保持在编辑器局部，不把逐次输入状态提升到 App。
- 弹层显式处理应用统一拦截后的 Escape；Enter 打开、Escape 关闭并回到触发按钮。按钮提供当前统计的可访问描述，弹层有本地化可访问名称。

## 已通过验证

- 新集成测试先在原实现上观察到两项失败：底栏没有统计入口、切换笔记后底栏没有相应计数。实现后通过。
- 最终组件回归：4 个文件、74 项测试通过，覆盖统计、状态栏和分栏。保留原有 React `act` 警告，不称为零警告。
- Playwright 真实 Edge 渲染器回归通过：鼠标展开详情、中文与英文混合统计、鼠标选择、双栏焦点切换、源码全选、单一入口、Enter/Escape、无障碍名称与描述、800 像素窗口和截图。1280 像素窗口底栏没有增加高度。测试已放入 `tests/integration/`，既有 integration 配置实际收集到 1 项；未加入核心 smoke 标签。
- 已查看正常窗口详情和窄窗口截图。浏览器使用临时笔记夹具、真实编辑器和模拟 Tauri 桥；这不等于原生安装包验收。
- 最终 `pnpm build`、`pnpm lint`、`pnpm l10n:validate` 通过；另运行过 `pnpm exec tsc --noEmit`。构建保留既有大于 500 kB 的 chunk 提示。
- `git status --short -- demo-vault demo-vault-v2` 为空；临时夹具由测试清理，未使用用户笔记库。

## 安全与质量

- CodeScene：依根目录 `AGENTS.md` 的全项目豁免，基线、文件评审、提交 safeguard、最终 change-set 和项目分数均记为豁免，不记为通过。未修改阈值、Git 配置或 hooks。
- Codacy 配置的 Opengrep、Trivy 对所有涉及的既有生产代码修改前后均为 0 发现；新增生产代码也为 0。显式文件扫描未发现任何严重级别的新问题。Opengrep 按仓库规则跳过 `tests/integration/`，不把这部分记为已扫描；Trivy 另逐文件检查。Trivy 使用本机缓存的漏洞库。
- 额外使用仓库指定的 ESLint 8 安全规则检查五个生产代码文件，均为 0 错误、0 警告。ESLint 9 与旧 XSS 插件不兼容的尝试不记为通过。
- `pnpm codacy:gate` 最终通过，相对本次起始提交没有未审查的新发现。初次门禁指出测试中的两处非空断言，改成显式空值检查后，浏览器回归再次通过，重新执行完整门禁通过。Windows 仅使用审计目录中的临时适配，将 shell 启动器转交给要求的同版本 Codacy CLI，并规范化 Biome JSON 中的 Windows 路径；保留原始报告，不过滤发现，不修改仓库扫描规则或钩子。
- 独立审查指出的无障碍名称、测试收集问题均已修复并复核，未发现新的阻塞问题。
- Localization：`en.json` 及其余 20 份目录均补齐三个文案键，21 份目录相对 1103 个英文键校验通过。已运行 `pnpm l10n:translate`，但本机缺少 Lara 密钥而失败，随后手工补齐翻译；不称自动翻译成功。`{count}` 占位符保留。
- PostHog：不增加事件。本次是既有统计的布局整理与详情展示，专门事件会增加噪声；未增加笔记内容、路径或选区遥测。
- 更新了 `docs/ARCHITECTURE.md`、`docs/ABSTRACTIONS.md`。无新增依赖、存储策略或核心抽象，无新增 ADR，无额外重构。

## 未满足的发布门禁

- `pnpm test:coverage` 已运行，在报告 3 个失败文件、20 项失败后停止，未取得前端 70% 覆盖率认证。
- 使用临时 Vite 配置加载起始提交中的所有被修改既有组件，复核两个代表失败，均在修改前代码上失败：`useTabManagement` 的“replaces the current note when selecting a different one”和 App 的“loads and displays vault entries in sidebar”。这只证明这两项属于已有基线问题，不代表全部失败都已归因。
- `cargo test --manifest-path src-tauri/Cargo.toml` 因缺少 Windows MSVC `link.exe` 失败；未检测到 Visual Studio C++ Build Tools 安装定位器。没有运行原生应用验收。
- `cargo llvm-cov --manifest-path src-tauri/Cargo.toml --no-clean --fail-under-lines 85` 因未安装 `llvm-cov` 失败，未取得 Rust 85% 覆盖率认证。本次没有 Rust 改动；测试生成的 Cargo.lock 变化已清除。
- 不把 CodeScene 豁免扩大为测试、覆盖率或原生 QA 豁免。在取得本次明确例外授权前，不推送 `origin/alpha` 或触发发布。

完整命令输出、SARIF、修改前对照配置和截图位于 `C:\Users\tzf\AppData\Local\TolariaDev\audit-writing-status-2026-12-04`。

本地实现提交 `d163c450` 和测试修正提交均通过正常 pre-commit 钩子。发布门禁限制仍然存在，未推送远端。

## 本次合并与打包授权

2026-12-04，用户在收到上述全量测试、覆盖率与本机原生构建限制后，明确要求“合并到main 让它触发打包”。据此，本次获准在保留已披露限制的情况下，将 `alpha` 合并并推送到 `main`，再按现有发布规则推送 `stable-v2026.12.4` 标签，启动 Windows 正式版安装包构建。普通 `main` 推送不触发此仓库的发布工作流。

执行前已刷新远端：`origin/alpha` 为 `6d52c094`，其中包含本次字数统计改动，且已有对应 Alpha 构建正在运行；`origin/main` 为 `81c29297`。本次合并保留 `main` 的合并历史；正常执行 Git 钩子，不使用 `--no-verify`，不修改 Git 配置、钩子或 CodeScene 阈值。上述未通过的门禁仍不记为通过；本次授权不扩大为以后任务的豁免。

此节记录操作前的授权和计划；远端合并结果、正式版标签和构建进度以实际 Git 与 GitHub Actions 结果为准。
