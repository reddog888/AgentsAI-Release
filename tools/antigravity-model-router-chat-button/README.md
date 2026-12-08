# AI instruction picker — Antigravity IDE only

Version 0.3.1 provides a text-only document picker inside the native composer beside
the model controls. It replaces the old Model Router Shortcut extension/status
bar button and has no dependency on it. The obsolete Sidebar tool source has
been removed; the old extension is not installed in the IDE.

Choosing an item asks the Google chat's `antigravity.addContext` command to add
that file to the draft. It never submits a prompt or changes model/effort. The
extension reports success only after observing a new mention with the requested
file URI in the same chat frame. An unconfirmed result is not retried; inspect the
draft before choosing again. This receipt check depends on the installed chat's
Lexical mention structure and stops safely if that structure changes. The label
displays clean text (`model-router`, `AGENTS.md`) without artificial spaces,
rendered with Flat Minimalist CSS and native Antigravity theme tokens (`--secondary`, `--card`, `--border`).
The package icon is only extension metadata, not a chat UI asset.

The last successfully attached document is shown in the picker. It is a document
choice, not an automatic routing mode or proof that every new chat includes the
file. Choose the same item again to attach it again. Cancellation/error keeps the
previous label and never inserts a placeholder. No text command is inserted.

## File resolution

The selected workspace is always the task project. Multi-root workspaces ask
which root to use; no latest project/session is inferred. Files are checked in
the project first; only FileNotFound permits checking the shared core. Empty,
unreadable, non-file or oversized project documents stop instead of falling back.

| Item | Project-relative file | Core-relative file |
| --- | --- | --- |
| model-router | .ai/model-router.md | .ai/model-router.md |
| AGENTS.md | AGENTS.md | rules/AGENTS.md |
| SKILL.md | .ai/SKILL.md | .ai/SKILL.md |
| coding.md | .ai/rules/coding.md | .ai/rules/coding.md |
| design.md | .ai/rules/design.md | .ai/rules/design.md |
| general.md | .ai/rules/general.md | .ai/rules/general.md |
| experience.md | .ai/rules/experience.md | .ai/rules/experience.md |
| peak-verification.md | .ai/rules/peak-verification.md | .ai/rules/peak-verification.md |
| ai-standards.md | .ai/rules/ai-standards.md | .ai/rules/ai-standards.md |
| docker.md | .ai/rules/docker.md | .ai/rules/docker.md |
| seo.md | .ai/rules/seo.md | .ai/rules/seo.md |
| ui-generator.md | .ai/rules/ui-generator.md | .ai/rules/ui-generator.md |
| recover-chat-history.md | .ai/skills/recover-chat-history.md | .ai/skills/recover-chat-history.md |

The experience.md row has a right-chevron submenu for coding.md, design.md and
general.md. Those three rules appear only in the submenu, with no submenu heading.
Hover or ArrowRight opens it without attaching anything; clicking
the parent attaches only experience.md, while a child attaches only that rule.
Each uses the same project-first/core resolution and padded draft insertion.
The submenu opens right or flips left at the viewport edge. ArrowLeft/Escape
returns to the parent; clicks outside close both menus.

The last root row, **Khác**, is a non-selectable group containing ai-standards.md,
docker.md, seo.md, ui-generator.md and recover-chat-history.md. Hover/ArrowRight
opens its submenu. Clicking/Enter on the group attaches nothing and does not
change the active document. Its children use the same project-first/core lookup;
recover-chat-history.md is under `.ai/skills/`, not `.ai/rules/`.

Core defaults to `~/.gemini/config`, configurable with
`agentsfullai.chatButton.coreRoot`. An optional absolute `routerCorePath` overrides
only model-router's core location; an existing legacy `agentsfullai.modelRouter.corePath`
value is also honored. Missing both project and core produces a warning naming
the document and both checked paths. No documents are generated or copied from
another project automatically.

## Start

To enable the button for every ordinary IDE launch, the native runtime setting
is `"remote-debugging-port": "9337"` (a string) in
`~/.antigravity-ide/argv.json`, preserving its existing properties. This option
is explicitly supported by the installed IDE bootstrap. Enabling it requires
the user's agreement to keep a local renderer-debugging endpoint available on
every IDE start; other software able to reach that port can control the IDE.
It applies to ordinary shortcuts, project opens and subsequent IDE windows,
without configuring the standalone Antigravity app. Fully exit and reopen Anti
IDE after changing it; a window reload cannot change process startup switches.
To undo, remove only this property and restart the IDE.
The port is owned by the IDE's main process; the extension is only a CDP client.
There is no detached server or scheduled service keeping the port open. On
Windows, closing all IDE windows normally exits the app; its listening socket
closes with that process. Minimizing or leaving another IDE window open does
not exit the application.

The optional `Launch-Antigravity-IDE.cmd` enables CDP for a launch without changing
the runtime configuration. Its only added launch arguments are
`--remote-debugging-address=127.0.0.1 --remote-debugging-port=9337`.
Run the launcher by double-clicking it in Windows Explorer. Clicking a source
file link in a coding app can open the script in an editor instead of running it.
The optional local `Antigravity IDE - Model Router` Desktop shortcut opens the
GUI executable directly with the same flags, without opening a terminal.

The extension connects only to the configured loopback port, filters targets
by the installed IDE's exact workbench file path, and matches the renderer's
`vscodeWindowId` to the extension's `windowN` log directory. It does not select
the latest chat or infer another workspace. No matching window means no button.
The standalone Antigravity desktop app is excluded.
Both local `file://` and native `vscode-file://vscode-app/` workbench URLs are
accepted; other protocols/authorities and other installation paths are excluded.

## UI and lifecycle

The picker mounts only when the known composer and its footer controls exist.
If an IDE update changes those elements, the button stays absent rather than
moving or replacing native controls. It filters DOM mutations and batches relevant
composer changes into one animation frame; streamed output and its own menu DOM
do not trigger full composer scans. Each composer gets at most one button;
only trusted user clicks invoke the command, and pending clicks are ignored.
The picker supports keyboard navigation, Escape and outside-click dismissal.
The renderer button expires if its extension host stops renewing the connection.

The main menu and one submenu are created lazily and reused while their trigger
survives. Closed menus are detached from the document; caches are released on
composer replacement, runtime refresh or disposal. Selection uses aria-checked,
and unchanged labels/attributes are not rewritten. Popup scroll/outside-click
listeners exist only while a menu is open.

Healthy CDP sockets renew directly every four seconds without repeating HTTP
target discovery. Discovery resumes after socket loss or a port change.
Disabling the picker stops its background timer completely; enabling it again
restarts through the configuration event. No extra worker or dependency is added.

Read **Output → Model Router Chat Button** for connection/mount diagnostics.
`Model Router: Reconnect Experimental Chat Button` retries connection discovery;
it does not send or retry an AI request.

Disable `agentsfullai.chatButton.enabled` or disable/uninstall this experimental
extension to remove the picker.
Application bundles, product checksums, account credentials, quotas, model
selection, drafts and conversation storage are not modified by installation.

## Packaging

Package `extension/`, `extension.vsixmanifest`, and `[Content_Types].xml` into a
VSIX and use Antigravity IDE's supported extension installer. This requires an
extension host with Node.js 22+ for the built-in WebSocket client. No npm package
or third-party UI framework is needed.

## Sửa mã nhanh và cấu trúc

Sửa và lưu file, nhấn Ctrl+Shift+P, chạy **Model Router: Apply Workspace Changes & Refresh**.
Lệnh đọc runtime-files.json, kiểm tra cú pháp toàn bộ CJS/JSON trước khi ghi,
đồng bộ cả CSS/module mới rồi nạp lại riêng menu/kết nối; không cần tăng version
hoặc Reload Window. Chat và cửa sổ giữ nguyên. Mục tài liệu đã chọn được giữ lại.
Hủy chọn nguồn trong multi-root không áp dụng thay đổi. Ghi file lỗi sẽ cố khôi phục các
file đã ghi và báo rõ kết quả.

| Muốn sửa | File trong extension/ |
| --- | --- |
| Màu, nền, viền hover, kích thước (Flat Minimalist) | ui/composer.css |
| DOM, label, class native, vị trí menu | ui/composer-view.cjs |
| Click, bàn phím, pending, selection, cleanup | composer-button.cjs |
| Chuẩn hóa khoảng trắng mention Lexical | draft-spacing.cjs |
| Danh sách tài liệu, tìm project/lõi | instruction-controller.cjs |
| Đăng ký lệnh và activation | extension.cjs |
| Cửa sổ đích, iframe chat, ancestry, vòng đời kết nối | host/ide-session.cjs, host/ide-target.cjs |
| Ghép renderer và nạp CSS | host/renderer-payload.cjs |
| Xóa cache module riêng, nạp runtime mới | host/runtime-loader.cjs |
| Đồng bộ mã, khôi phục khi ghi lỗi | host/workspace-reload.cjs |
| HTTP/WebSocket CDP | cdp-client.cjs |
| Chuyển đổi, khôi phục tự động Change Account xuyên bản cập nhật IDE | host/agy-change-account-patcher.cjs |
| Danh sách file đồng bộ | runtime-files.json |

DOM được tạo bằng createElement và gắn vào composer native; không cần trang HTML
hoặc iframe riêng. Host ghép hai factory renderer rõ ràng vào payload vì renderer
không có require của extension. CSS đọc một lần khi host khởi động, không đọc
theo mỗi click/poll. JSDoc mô tả các dữ liệu và ranh giới tại từng module.

Thêm module: khai báo trong runtime-files.json rồi require từ module tương ứng.
Cơ chế làm mới hỗ trợ thư mục con, CJS, CSS, HTML và JSON; file khai báo phải tồn tại.
Lệnh kiểm tra cú pháp CJS/JSON, không kiểm tra ngữ nghĩa CSS hoặc logic.
Đổi command/config trong package.json vẫn cần cài VSIX lại để IDE nhận metadata.
Các cửa sổ IDE khác đang mở vẫn chạy runtime riêng; cần làm mới ở từng cửa sổ.

Hàm renderer phải tự chứa hoặc được ghép trong host/renderer-payload.cjs;
không tham chiếu biến host qua closure rồi toString() vì biến không tồn tại ở renderer.

Chỉ sửa entrypoint extension.cjs, runtime-loader.cjs hoặc metadata thì cần
Developer: Restart Extension Host để thay chính bộ điều khiển làm mới đang chạy.
Các chỉnh sửa CSS, DOM, instruction-controller, CDP và ide-session áp dụng ngay
bằng lệnh Refresh. Nếu đang gắn tài liệu, chờ hoàn tất rồi làm mới.

## Kiểm tra hiệu năng cục bộ

Chạy từ repository root:

    node tools/antigravity-model-router-chat-button/checks/session-lifecycle.cjs
    node tools/antigravity-model-router-chat-button/checks/renderer-performance.cjs
    node tools/antigravity-model-router-chat-button/checks/instruction-catalog.cjs
    node tools/antigravity-model-router-chat-button/checks/attachment-confirm.cjs
    node tools/antigravity-model-router-chat-button/checks/context-slider.cjs
    node tools/antigravity-model-router-chat-button/checks/change-account-autoheal.cjs

Kiểm tra DOM mô phỏng: tái sử dụng menu, bỏ qua streaming text, trạng thái active,
chọn đúng một tài liệu, submenu, thay composer và cleanup. Không kết nối IDE/CDP
hoặc gọi AI. Số node/quét kiểm chứng lượng công việc đã giảm; không phải số đo
độ trễ giao diện thực trên máy. Thư mục checks/ không được đóng gói vào VSIX.
