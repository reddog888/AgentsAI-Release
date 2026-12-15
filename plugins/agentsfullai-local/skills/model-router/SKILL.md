---
name: model-router
description: Use when the user explicitly requests model-router routing through the pinned Web Local account (via Orchestrator (Router) [Mod] in Select Model, @model-router, /model-router, or attaching model-router.md). Reads AgentsFullAI/.ai/model-router.md in AgentsFullAI or ~/.gemini/config/.ai/model-router.md in all other projects.
---

# Model Router entry point

When explicitly requested (via `Orchestrator (Router) [Mod]` in Select Model, `@model-router`, `/model-router`, or when `model-router.md` is attached to the conversation):
- If the current workspace is `AgentsFullAI`, read `.ai/model-router.md` in the current workspace.
- For all other workspaces/projects, read the single authoritative core document `~/.gemini/config/.ai/model-router.md`.
Follow the selected document completely before using `agents-ai-local` MCP.
If the core document does not exist, stop and report the missing document; do not guess a replacement.
Never substitute the AgentsFullAI repository for the caller's current workspace.
Do not activate delegation merely because this skill is installed.
