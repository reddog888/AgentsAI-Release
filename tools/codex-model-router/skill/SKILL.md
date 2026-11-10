---
name: model-router
description: Use AgentsFullAI Model Router with the account, model and execution mode pinned in Web Local, only when the user explicitly requests model-router or selects this skill.
---

# Model Router for Codex

Use the registered agents-ai-local MCP tools. If they are unavailable, report that MCP must be loaded; do not substitute a temporary client or a direct provider call.

If the current workspace is AgentsFullAI, read `.ai/model-router.md`; for all other workspaces, read `~/.gemini/config/.ai/model-router.md`. Follow the current project's instructions for code and tests. Do not load AgentsFullAI project rules into another workspace. Reading Router documentation to edit/review it does not authorize an external call.

## Codex caller binding

- Use the actual target workspace's absolute root for workspace_id and workspace_root. The MCP process cwd only locates the server and is never the task workspace default.
- Pass this Codex chat's real thread ID as ide_conversation_id. Read CODEX_THREAD_ID from the current Codex shell/context, never the MCP process environment or a recent chat lookup. If no authoritative ID is available, stop and request the missing scope.
- Keep the existing MCP schema and gemini_executor lifecycle role. This legacy role represents the local executor; do not rename it or manufacture a fencing token.
- Preflight with provider auto, preserve the entire model_config object, then delegate exactly once per logical request. Do not override the pin, model, effort or transport.
- Preserve user_request_original verbatim. Put necessary preceding discussion/evidence in native_summary or supported context fields; ensure referenced conclusions are actually included. Pass selected rule IDs through selected_documents.
- Context discovery level belongs to the workspace settings; reasoning effort belongs to the pinned model. Do not change either implicitly.
- Read-only work completes with is_read_only true. Authorized code changes require claim_edit, project checks, and completion with the returned task/workspace/fencing token. Follow the shared Router contract for errors, late results and supported transports.
- Always report the outcome: returned answer, or code/message/Job ID and known worker state. A failed external reasoning call does not authorize a replacement judgment or a resend. Preserve the job reference for a later status lookup.

Use connection_probe true only for the explicitly requested Claude API connection test, with prompt exactly 1 + 1 = ?. A successful probe is not a code review.
