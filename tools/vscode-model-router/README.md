# Google Antigravity in VS Code

The dropdown mounts beside the model selector in Google Antigravity's composer.
It reuses the Anti IDE menu behavior, submenus, keyboard navigation,
bottom-first placement and draft-only attachment behavior. Command Palette commands
remain as a fallback; no Sidebar title buttons are added. Anti IDE is unchanged.

The official AgentsFullAI logo is packaged as the extension-list/details icon.
The composer remains text-only: no image request on each menu open or attachment.
See [MAINTENANCE.md](MAINTENANCE.md) for the Vietnamese implementation handoff.

The package includes the existing `instruction-controller.cjs` from
`../antigravity-model-router-chat-button/extension/`, not a second resolver implementation.
Project files win; core is consulted only when a project file is absent.
Unreadable, empty and oversized files fail closed. A composer click must match its
frame's project to exactly one current workspace folder. Command Palette supports
explicit multi-root selection. No send, account switch or Google bundle patch.

## Independent layouts and draft spacing

- Anti IDE: `../antigravity-model-router-chat-button/extension/ui/composer.css`, unchanged.
- Google Antigravity/VS Code: `layouts/vscode.css`, packaged only into this extension.

VS Code uses Google's `--card`, `--secondary`, `--foreground`, border/theme tokens,
10px menu corners, 6px item corners and native highlighted-row backgrounds. It does
not inherit Anti IDE's blue hover border or workbench menu background. No animation.

Google 1.9.x adds a trailing space in BOTH its host command and Lexical mention
insertion. We supply only a leading separator. `draft-spacing.cjs` then merges the
boundary to exactly one space using Lexical's update API, only when one new mention
and a collapsed insertion caret inside that whitespace boundary match
the pre-attachment snapshot. It counts contiguous text nodes, not just one node:
two nodes containing one space each still serialize to two spaces. It never trims
a whole draft or rewrites existing mentions, and preserves non-space suffix text.
Google may leave focus on its menu/model button: that is not a delivery failure.
When the editor is not focused, `skip-dom-selection` prevents a formatting update
from moving DOM focus. Unsupported editor versions skip
normalization rather than edit an uncertain target. This small adapter uses private
editor discovery with capability guards and needs verification after Google updates.

Formatting is owned once by `extension.cjs` for both the dropdown and Command
Palette. A skipped/false result is final, not a retry signal. There is no 1.5-second
polling loop: an already-correct, blurred, selected or user-edited draft incurs no
Lexical update. Snapshots are bound to the owning session/project/chat route. If
the editor is not ready after delivery, keep Google's spaces rather than edit later
or steal focus. Formatting failure never changes successful attachment to failure.

## Local debugging and lifecycle

User-approved VS Code `~/.vscode/argv.json` enables port 9338. Verify it is bound to
127.0.0.1; it belongs to VS Code and closes when all VS Code processes exit. Anti IDE's
9337 is separate. Local software can access the debug endpoint while VS Code runs.
The pre-change argv backup is `~/.vscode/argv.agentsfullai-before-composer.json`.
Remove the added debug arguments and restart VS Code to disable the endpoint.

Injection requires an exact installed workbench path, matching VS Code window ID,
verified frame ancestry and Google extension-view URL. Unknown/ambiguous frames fail
closed. Only the owning host can acknowledge requests. Trusted UI events, request
deduplication, a busy guard and matching receipts prevent accidental double delivery.
Renderer DOM is reconciled by filtered MutationObserver, not polling. The host sends
one small renewal every four seconds; discovery backs off to 30 seconds on failures.
Disconnects expire the menu's 16-second ownership lease. Deactivation removes owned
DOM/listeners/styles and closes sockets. Reconnect uses the Command Palette command.

Google's runtime command `antigravity.addContext` was inspected in version 1.9.0;
it is capability-checked on every attachment because it is not a stable public API.
Its internal context-delivery retries are Google's behavior, not AI prompt retries.

MCP and the model-router skill use the existing shared `~/.gemini/config` setup.
Attaching a document does not prove a paid delegation has run. Router requirements
for real workspace/conversation scope still apply; never invent a conversation ID.

## Apply source changes without Reload Window

Run **AgentsFullAI: Cập nhật Extension — không reload cửa sổ** in the Command Palette.
Save edits first. Source is read from `agentsfullai.vscode.sourceRoot`; if unset,
the command finds this repository in open roots or asks for `tools/vscode-model-router`
once and remembers it. No source watcher, background update or version bump is needed.

`bootstrap.cjs` keeps the update command alive while reloading the runtime. Files
listed in `runtime-files.json` are syntax/path/identity-checked before sync; imports
are checked before stopping the old runtime. Commands, CDP sockets and owned UI are
disposed before activation of the new runtime. Failed sync/load rolls back files
and module cache. Busy attachments block updating. Chats/drafts/Login/MCP are not
restarted, and Anti IDE files are only read as shared source dependencies.

One initial Reload Window is needed after installing this feature's new command.
Changes to stable `bootstrap.cjs`, package command/settings declarations, dependencies
or extension metadata still need VSIX installation and a VS Code reload; this is a
JS/CSS runtime refresh, not a replacement for VS Code's extension installer.
