/**
 * @file content.js
 * @description [INTENTIONAL ARCHITECTURE] Cầu nối giao tiếp không chạm (Zero-Touch Bridge).
 * Bối cảnh: Trang Local Dashboard (localhost:8787) bị giới hạn Sandbox bảo mật của trình duyệt, 
 * KHÔNG THỂ gọi trực tiếp các hàm `chrome.*` của tiện ích.
 * 
 * Thiết kế tệp này đóng vai trò "Trạm trung chuyển" 2 chiều cách ly vùng nhớ (Isolated World):
 * 1. [BẮT TÍN HIỆU]: Lắng nghe CustomEvent (vd: AGENTS_AI_FORCE_SYNC) phát ra từ trang Web Local.
 * 2. [THÔNG DỊCH]: Dịch tín hiệu đó thành tin nhắn nội bộ `chrome.runtime.sendMessage` gửi tới Background Worker.
 * 3. [HỒI ĐÁP]: Nhận kết quả từ Worker, đóng gói lại thành CustomEvent và trả ngược về Web Local để vẽ UI.
 * Thiết kế này hoàn toàn tuân thủ triết lý bảo mật Manifest V3: Giao tiếp mượt mà nhưng tuyệt đối không rò rỉ quyền.
 */

window.addEventListener('AGENTS_AI_FORCE_SYNC', (e) => {
  const detail = e.detail || {};
  const provider = detail.provider || null;
  const userPrefix = detail.userPrefix || '';
  const accountId = detail.accountId || '';
  const requestId = detail.requestId || '';

  try {
    chrome.runtime.sendMessage({ 
      action: 'FORCE_SYNC_ALL', 
      provider, 
      userPrefix, 
      accountId,
      requestId
    }, (response) => {
      if (chrome.runtime.lastError) {
        window.dispatchEvent(
          new CustomEvent('AGENTS_AI_SYNC_COMPLETED', {
            detail: { success: false, error: chrome.runtime.lastError.message, requestId, accountId },
          })
        );
      } else {
        window.dispatchEvent(
          new CustomEvent('AGENTS_AI_SYNC_COMPLETED', {
            detail: { ...(response || { success: true }), requestId, accountId },
          })
        );
      }
    });
  } catch (err) {
    console.warn('[Agents AI Bridge] Không thể kết nối với Extension Worker:', err.message);
    window.dispatchEvent(
      new CustomEvent('AGENTS_AI_SYNC_COMPLETED', {
        detail: { success: false, error: err.message, requestId, accountId },
      })
    );
  }
});
