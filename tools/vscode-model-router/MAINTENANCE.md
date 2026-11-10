# Bàn giao — Google Antigravity trên VS Code

## Ranh giới bắt buộc

Hai extension có ID và gói cài riêng, được dùng song song:

| | Anti IDE cũ — giữ nguyên | Google Antigravity / VS Code |
| --- | --- | --- |
| ID | `agentsfullai-local.model-router-chat-button` | `agentsfullai-local.model-router-vscode` |
| Nguồn | `tools/antigravity-model-router-chat-button/` | `tools/vscode-model-router/` |
| CSS | `extension/ui/composer.css` | `layouts/vscode.css` |
| Debug local | 9337 | 9338 |
| Đính kèm | `antigravityExtensibility.sendToAgentPanel` | `antigravity.addContext` |

Chỉ bảo trì bản VS Code trong tác vụ này. Không xóa, nâng cấp, gộp ID, đổi CSS hay
thay cấu hình của Anti IDE cũ. Không chỉnh bundle Google, tài khoản ghim hoặc lịch sử.

## Những phần đã triển khai

- Dropdown nằm cạnh nút model trong composer, không đặt hai nút ở tiêu đề Sidebar.
- Dùng chung hành vi menu đã có: bàn phím, menu con, trạng thái active, ưu tiên mở
  xuống dưới và tự mở lên trên khi không đủ chỗ; submenu tự đổi phía ở mép màn hình.
- Các mục chính: `model-router`, `AGENTS.md`, `SKILL.md`, `experience.md`,
  `peak-verification.md`, `Khác`.
- `experience.md` đính kèm được; submenu chỉ có `coding.md`, `design.md`, `general.md`.
- `Khác` không đính kèm được; submenu có `ai-standards.md`, `docker.md`, `seo.md`,
  `ui-generator.md`, `recover-chat-history.md`.
- Tìm file đúng project trước; chỉ khi không tồn tại mới tìm lõi. File rỗng,
  không đọc được, không phải file hoặc vượt 256 KiB phải báo lỗi, không âm thầm bỏ qua.
- Đính kèm vào bản nháp, không tự gửi, không tự tạo chat hay thay Login/tài khoản.
- Layout VS Code dùng token theme Google, không lấy màu menu workbench của VS Code
  hoặc viền hover xanh của Anti IDE. Không thêm animation hay transition.
- Logo chính thức chỉ dùng cho thông tin extension; composer tiếp tục là nút chữ.
- Bỏ khoảng trắng cuối do phía tích hợp thêm thừa. Adapter thu gọn cặp whitespace
  Google tự tạo quanh mention mới xuống một dấu cách, có kiểm tra editor/caret và
  snapshot mention trước khi chèn. Không trim toàn bộ bản nháp, không sửa mention cũ.
  Nếu editor thay đổi hoặc không chắc mục tiêu, bỏ qua chuẩn hóa thay vì sửa liều.
  Đếm cả dải text node liền sau mention: hai node có một dấu cách vẫn là hai dấu
  cách trong chuỗi link. Biên của mention mới phải còn đúng một dấu cách, không
  chỉ kiểm tra node đầu tiên hoặc ghi thêm dấu cách ở lệnh đính kèm.
  Google có thể giữ focus ở nút model/menu sau khi đã chèn mention; hasFocus()
  cũng có thể false trong iframe. Không dùng hai cờ focus để bỏ qua xử lý.
  Khi editor không thực sự focus, dùng `skip-dom-selection` để không kéo focus;
  vẫn bắt buộc caret collapsed ở dải khoảng trắng của mention mới và
  owner/project/route khớp. Caret đã di chuyển hoặc có selection thì không sửa.
- Chỉ `extension.cjs` chuẩn hóa một lần cho cả dropdown/Command Palette; `false`
  nghĩa là bỏ qua an toàn, không phải gọi lại. Chỉ chờ IPC khi mention mới chưa xuất
  hiện (đọc mỗi 40 ms, tối đa 800 ms); không lặp update editor. Đã đúng khoảng trắng,
  caret/focus thay đổi hoặc state không an toàn thì dừng ngay, không kéo focus.
  Snapshot gắn với owner/project/route; đổi khung chat thì không áp dụng.

## Các module và phụ thuộc

`extension.cjs`: đăng ký lệnh, giải file, kiểm tra workspace và gọi API đính kèm.

`composer-session.cjs`: nối CDP local, xác minh window ID + đường dẫn workbench +
cây frame + workspace URI; binding/receipt theo owner; chống trùng và cleanup.

`draft-spacing.cjs`: adapter whitespace nhỏ cho editor Google; cần kiểm tra lại khi
Google thay Lexical. Không thay bằng sửa trực tiếp DOM hoặc gửi Backspace tùy tiện.

### Nhiều cửa sổ VS Code

ID workbench đối chiếu `context.logUri` xác định host; cây frame CDP phải chứng
minh iframe thuộc đúng host đó, và `workspaceUri` phải thuộc workspace của host.
Chỉ đúng project hoặc trùng ID iframe là chưa đủ. Google có thể báo ID iframe 1
trong host window 2 hoặc cao hơn; không dùng nó để suy ra cửa sổ cha. Sau khi
xác minh ancestry/project, truyền ID thực của renderer vào guard nội bộ dùng
chung. Không gán lại global Google, không bỏ guard hoặc sửa Anti IDE cũ.

Kiểm tra route cùng heartbeat hiện có, không thêm timer/watcher/discovery khi
đang nối ổn định. Đổi project, mất trust hoặc dispose phải giải phóng ownership
và socket. Discovery đang chờ lúc dispose không được gắn lại nút. Regression
test có host 2 / iframe 1, sai ancestry, nhiều frame trùng điều kiện, mất ID,
reload frame, đổi project và đóng trong lúc discovery.

`layouts/vscode.css`: layout chỉ dành cho bản mới. `assets/agentsfullai-logo.png`:
logo chính thức đã có, không tạo logo khác.

`package.ps1`: đóng VSIX bằng danh sách file tường minh. Khi build, sao chép các
module tái sử dụng `instruction-controller.cjs`, `cdp-client.cjs`,
`composer-button.cjs`, `ui/composer-view.cjs` từ nguồn Anti IDE cũ vào gói mới.
Đây là tái sử dụng mã lúc build, không chạy nhờ extension cũ đang cài và không ghi
ngược vào nguồn cũ. Không tự ý sửa các module đó chỉ để phục vụ layout mới.

## Bảo vệ và tài nguyên

- Cổng 9338 phải chỉ listen loopback `127.0.0.1`. Đây là endpoint debug có quyền
  đọc/điều khiển giao diện; phần mềm local khác có thể truy cập khi VS Code đang chạy.
- Cổng thuộc tiến trình VS Code, không phải server chạy nền riêng; chỉ mất khi
  thoát toàn bộ VS Code. Đóng một cửa sổ trong nhiều cửa sổ chưa tắt endpoint.
- Cấu hình nằm ở `~/.vscode/argv.json`; bản sao trước thay đổi:
  `~/.vscode/argv.agentsfullai-before-composer.json`. Không đưa token vào tài liệu.
- Frame không rõ hoặc nhiều khung chat trùng điều kiện phải từ chối chèn.
- Chỉ cửa sổ có focus, project trùng frame và workspace trusted mới được gán.
- MutationObserver lọc thay đổi liên quan composer; không quét lại do streaming.
- Giữ một heartbeat nhỏ mỗi 4 giây; không discovery HTTP lặp khi đã nối.
  Khi lỗi, discovery backoff tối đa 30 giây; lease renderer hết sau 16 giây nếu mất host.
- Gỡ DOM/listener/style/timer/socket khi ngừng; không tự gửi lại tài liệu sau lỗi.

## MCP / Model Router

Giữ cấu hình MCP và skill đã có ở `~/.gemini/config`. Dropdown chỉ giúp chọn tài
liệu, không chứng minh đã gọi model. Không tự đoán ID hội thoại, thay account ghim,
gỡ lease hay nới hợp đồng Router để chạy được trên môi trường mới.

## Kiểm tra và áp dụng

Từ root repository:

```powershell
node tools/vscode-model-router/test.cjs
node tools/vscode-model-router/session-test.cjs
node tools/vscode-model-router/spacing-test.cjs
node tools/antigravity-model-router-chat-button/checks/renderer-performance.cjs
node tools/antigravity-model-router-chat-button/checks/instruction-catalog.cjs
```

Kiểm tra cú pháp mọi file CJS đã sửa bằng `node --check`. Đóng gói bằng
`tools/vscode-model-router/package.ps1`; cài VSIX trả về qua CLI VS Code, sau đó
`Developer: Reload Window` để nhận mã runtime mới. Không tự đóng file chưa lưu.

Sau khi đã cài tính năng cập nhật tại chỗ, sửa JS/CSS thông thường không cần đóng
gói/cài lại: lưu source rồi chạy **AgentsFullAI: Cập nhật Extension — không reload
cửa sổ**. Lần đầu chọn source nếu chưa tìm được; `agentsfullai.vscode.sourceRoot`
ghi nhớ đường dẫn đó. `runtime-files.json` liệt kê runtime được áp dụng; file mới
cần được đưa vào cả danh sách này lẫn bước đóng gói VSIX.

`bootstrap.cjs` là entry ổn định; lệnh cập nhật không ghi đè nó hoặc `package.json`.
Thay entry, khai báo command/settings hoặc dependency vẫn cần VSIX và Reload Window.
`runtime-updater.cjs` kiểm tra identity/cú pháp/path, sao lưu và rollback khi lỗi;
bootstrap dọn runtime cũ, nạp mới hoặc phục hồi module cache nếu thất bại. Không
chạy watcher và không ghi vào extension Anti IDE cũ. `node tools/vscode-model-router/update-test.cjs`
kiểm tra các trường hợp này bằng thư mục fixture tạm riêng.

`verify-live.cjs --menu` kiểm tra menu/submenu thật mà không chọn tài liệu hay gửi AI.
`verify-spacing-live.cjs` là phép thử có tác động: thêm một `model-router` vào bản
nháp trống rồi quan sát; không gửi Enter/prompt. Chỉ chạy khi được phép thử và phải
để người dùng biết còn tài liệu thử trong draft. Không chạy nó vào bản nháp đang có chữ.

Đã kiểm tra hiển thị thực tế và thu gọn whitespace trên editor Google. Các test mock
không thay thế kiểm tra sau cập nhật Google: lệnh đính kèm, DOM composer và discovery
Lexical là những điểm tương thích có thể đổi. Không cam kết không lỗi mọi phiên bản.
