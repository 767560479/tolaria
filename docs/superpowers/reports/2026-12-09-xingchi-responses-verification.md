# xingchi Responses 流式兼容修复验收

日期：2026-12-08 至 2026-12-09（Asia/Shanghai）。分支：`alpha`。起始提交：`e39346c9`。

## 根因与实现

- 使用本机 Tolaria 已保存的 xingchi 配置，发送不含笔记内容的 `Reply with exactly OK.` 探测；密钥只用于该提供商认证，不写入代码或报告。
- `/chat/completions` 返回 400，明确报告 `chat_completions_disabled`。既有代码已能回退到 `/responses`。
- 回退请求的 `stream: false` 稳定返回 400 `upstream_error`。同一模型、认证、消息和请求头，仅改 `stream: true` 即返回 200 SSE，包含 `response.completed` 和 `OK`。额外补 `instructions` 而保持非流式仍失败。
- 携带 Tolaria 实际 `create_note` 工具定义、`tool_choice: auto` 的流式探测也返回完整 `OK`，没有执行工具或修改用户笔记库。
- Responses 改发 `stream: true`，保留 `store: false`、Codex 身份请求头及现有消息和工具结构。缓冲 HTTP 响应后解析 SSE 的终态响应，兼容现有 JSON 响应。失败、不完整、中断、格式错误的响应不能执行部分工具调用。
- 新增协议回归覆盖聊天、连接探测及完成/失败/不完整/中断时的工具行为，以及 CRLF、注释、多行 data、中文、错误事件和损坏帧。全部通过本地 TCP HTTP 服务测试实际 Rust 请求与解析路径，纳入既有 Windows 发布前协议检查。

## 本机验证与限制

- `rustfmt --check --edition 2021 src-tauri/src/ai_model_responses.rs src-tauri/src/ai_models.rs src-tauri/tests/ai_model_protocol.rs` 通过。
- `git diff --check` 通过。`git status --short -- demo-vault demo-vault-v2` 为空。
- `cargo test --manifest-path src-tauri/Cargo.toml --test ai_model_protocol --no-default-features --offline` 因本机没有 MSVC `link.exe` 失败。后续带 `--locked` 的定向命令又被既有 Cargo.lock 与清单不一致阻止，未实际执行测试。未把这些尝试记为回归通过，也未获得可执行的 TDD Red/Green 结果。
- 本次仅修改 Rust 协议适配和回归测试，没有运行前端全量测试/覆盖率、Rust 全量覆盖率或本地安装包构建。尚未进行原生 Tolaria 安装包聊天验收；真实 HTTP 探测成功不等于新代码或原生 UI 已验收。
- Codacy：三个改动代码文件的 Opengrep 修改前/后均为 0 项。Trivy 漏洞库下载在五分钟后超时；即使 CLI 进程返回 0 或写出空 SARIF，也没有实际完成扫描，不记为通过。未声称 `pnpm codacy:gate` 或所有安全门禁通过。
- 用户在本聊天明确授权：“允许修复并推送，记录验证限制”，同意在 Trivy 和 MSVC 限制下推送 alpha，由 Windows Actions 执行协议回归。该授权仅适用于本次变更。
- CodeScene：依 AGENTS.md 的项目级豁免，基线、文件审查、safeguard、change-set 和分数均记为豁免，不记为通过；阈值、Git 配置和 hooks 未改动。
- 独立代码审查发现单换行结尾可能误判完整 SSE 帧，已改为按实际行解析，并补单 LF、单 CRLF 的截断回归；这类响应必须报告流中断。
- Localization：无 UI 文案变化。PostHog：修复已有请求兼容性，不新增用户操作，无需增加事件。没有新增依赖、ADR 或无关重构。文档更新为 `docs/ARCHITECTURE.md`。

本机扫描记录位于 `C:\Users\tzf\AppData\Local\TolariaDev\audit-xingchi-2026-12-08`。远端测试和安装包状态以本聊天最终核验结果为准。
