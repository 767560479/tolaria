# 上游修复移植记录（2026-12-11）

基线为本分支 `683196fb7`，参考上游 `refactoringhq/tolaria@63250a5c1`。两仓无共同祖先，按调用链移植修复；未合并上游整树或引入可选新功能。

## 修复范围

| 范围 | 本分支结果 |
| --- | --- |
| 删除确认 | 取消按钮可通过 Tab 聚焦，Enter 调用取消，保留确认按钮原快捷路径 |
| 列表与全局快捷键 | 列表全选要求列表焦点；表格、白板的编辑动作不触发列表批量操作 |
| Windows 历史文件 | 复用公共路径拼接与身份比较，兼容混合斜杠 |
| 中文类型名称 | 非拉丁字母结尾不套用英语复数变形 |
| 代码行号 | 普通段落事务只映射 decoration；代码块变化才重算，保留 marker DOM |
| 行内公式 | 按绝对光标位置反算输入范围，避免前置原子节点导致替换偏移 |
| 虚拟笔记列表 | 以笔记路径作为稳定 key，重排保留行组件身份 |
| 长段落解析 | 连续普通文字按片段处理；缓存分隔符查找，避免大量邮箱或不闭合链接导致平方级扫描 |
| 面包屑测量 | 按尺寸、标题和动作 DOM 变化触发，避免无关 render 重建监听与重复测量 |
| 图片和大笔记传输 | 本地图片和超过 256 Ki UTF-16 码元的笔记使用 raw bytes；小笔记及 PicGo 沿用原路由 |
| 表格跨度 | 粘贴和序列化边界校验跨度，拒绝无效或过大的行列扩张 |
| Markdown 原文 | 每个编辑器按路径与正文缓存源映射，局部编辑保留原有换行、实体、列表和代码表示 |

原文保真额外覆盖双栏、切换笔记、元数据变化、保存失败重试、撤销、共享引用定义、引用图片与格式化链接标签。被修改的引用链接局部转为行内链接，其余引用与定义保留。原文已等于序列化结果且没有源差异时直接保存，避免对规范文本重复 diff。

新增字节命令继续通过原有 vault 边界和图片 asset scope。协议约定见 [ADR 0187](adr/0187-desktop-content-byte-transport.md)。未增加依赖、用户文案或新用户动作；Localization: no UI copy changes。PostHog: no event needed because these fixes change existing behavior and transport only。

## 验证

- 各组行为测试先确认失败再修复，证据保存在本机 `TolariaDev/audit-upstream-2026-12-11`。
- 实际 BlockNote、ProseMirror、CodeMirror、Virtuoso 的定向测试覆盖保存、恢复、双栏和焦点边界。
- Playwright 通过富文本/源码编辑后磁盘原文比对、鼠标打开删除菜单后键盘取消，以及既有侧边栏、独立窗口和写作统计三条流程。这是浏览器 desktop fixture 验证。
- 应用与 Node TypeScript、完整 ESLint、21 个语言目录校验及 `git diff --check` 已运行；最终结论随交付更新。
- CodeScene: waived。Codacy 配置的 Opengrep 与 Trivy 对触碰文件执行完整扫描；测试桥另行补扫以覆盖仓库 ignore 规则。
- 工作流原有三个 PowerShell/Bash 误解析诊断保持不变，新增 Rust 测试步骤无新增扫描诊断。

## 验证边界

- 本机 `cargo test --locked` 在执行测试前因原有 lockfile 需要更新而退出；未修改 Cargo.lock。本机未安装 `cargo-llvm-cov`，不能报告 Rust 覆盖率。
- Rustfmt 对既有未格式化代码有差异；本次未顺带格式化不相关代码。
- Rust 新增 decoder、路径边界和图片二进制测试已加入 Windows 发布 runner，结果以对应 Actions 结论为准。
- 未在本机打安装包，也未把浏览器 mock 结果等同于原生安装验收。
- 全量前端覆盖率运行结果及远端安装包状态会在最终交付中记录。
