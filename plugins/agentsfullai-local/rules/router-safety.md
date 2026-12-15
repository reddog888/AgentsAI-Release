# Shared Model Router safety

Use the current workspace's AGENTS.md/GEMINI.md and project-specific documents;
never import another project's rules implicitly.
Model Router delegation is opt-in: activate when the user selects Orchestrator (Router) [Mod] in Select Model (`[CHẾ ĐỘ ORCHESTRATOR MOD]`), calls @model-router, or attaches model-router.md to request delegation for the current task.
Web Local's manually pinned account, model and execution mode are authoritative.
Never rotate accounts or silently change provider/model/mode. Preserve caller
workspace and conversation scope. Stop on a failed delegation; do not resend the
prompt or silently fall back. The current caller (Codex or Antigravity) remains the local executor; its own token consumption remains normal.
Do not expose credentials in prompts, logs or workspace documents.
For an explicitly delegated task, dispatch through MCP. Native may summarize the Router reply and suggest next steps outside its quote. On failure or timeout, report the evidence and available options. Taking over that task requires an explicit user request. While a job is pending, Native can handle separate requests in this same chat.
