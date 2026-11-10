/**
 * @module BridgeSender
 * @description Module đảm nhiệm việc gửi kết quả hoàn tất tác vụ (Completion Task) từ Extension về Node.js Fastify Server.
 * Áp dụng cơ chế Full Jitter Exponential Backoff Retry và kiểm tra Application-level ACK chặt chẽ (task_id, handled, success).
 */

/**
 * Gửi completion task về Node.js server với cơ chế Full Jitter Exponential Backoff và kiểm tra ACK nghiêm ngặt.
 * Lưu ý: Trên tuyến GPT chính, runner (`bridge-task-runner.js`) dùng `acknowledge()` nội bộ và outbox durable.
 * Hàm này phục vụ các đường gửi phụ hoặc retry có kiểm soát từ ngoài runner.
 * 
 * @async
 * @function sendBridgeCompleteWithRetry
 * @param {string} activeServerUrl - Địa chỉ URL gốc của server Fastify (ví dụ: 'http://127.0.0.1:8787').
 * @param {Object} payload - Dữ liệu kết quả tác vụ cần gửi về.
 * @param {string} payload.task_id - Mã định danh duy nhất của tác vụ — dùng để xác minh ACK.
 * @param {string} payload.provider - Nhà cung cấp AI ('openai', 'claude', 'gemini').
 * @param {string} payload.status - Trạng thái tác vụ ('success' hoặc 'error').
 * @param {string} [payload.text] - Nội dung phản hồi văn bản từ AI khi thành công.
 * @param {string} [payload.error] - Thông báo lỗi khi thất bại.
 * @param {string} [payload.commitState] - Trạng thái commit ('NOT_SENT', 'SEND_UNKNOWN', 'SENT', 'COMPLETED').
 * @param {string} [payload.conversation_id] - ID phiên đàm thoại Web.
 * @param {string} [payload.parent_message_id] - ID node cha của phản hồi (cursor).
 * @param {number} [maxRetries=3] - Số lần thử lại tối đa khi gặp sự cố mạng (1..10).
 * @returns {Promise<boolean>} `true` nếu server ACK hợp lệ (`{ success: true, task_id: <khớp>, handled !== false }`), ngược lại `false`.
 */
export async function sendBridgeCompleteWithRetry(activeServerUrl, payload, maxRetries = 3) {
  // Patch S1: Validate maxRetries input
  if (!Number.isInteger(maxRetries) || maxRetries < 1 || maxRetries > 10)
    throw new TypeError('maxRetries must be an integer in range 1..10');

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(`${activeServerUrl}/api/bridge/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        // Patch S1: Thêm timeout 10s và redirect: 'error'
        signal: AbortSignal.timeout(10000),
        redirect: 'error',
      });

      // Patch S1: Kiểm tra chặt ACK — task_id phải khớp, handled không được false
      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (json?.success === true && json.handled !== false && json.task_id === payload.task_id) {
          return true;
        }
        // Lỗi contract: không retry vì đây không phải lỗi mạng tạm thời
        console.warn(`[Bridge Sender] ACK không hợp lệ (lần ${attempt}/${maxRetries}):`, json);
      } else if (res.status === 400 || res.status === 401 || res.status === 403 || res.status === 409) {
        // Lỗi contract/auth/claim: không retry
        console.warn(`[Bridge Sender] Lỗi contract (${res.status}), dừng retry.`);
        return false;
      }
    } catch (e) {
      console.warn(`[Bridge Sender] Gửi completion thất bại (lần ${attempt}/${maxRetries}):`, e.message);
    }

    if (attempt < maxRetries) {
      // Patch S1: Full Jitter Exponential Backoff thay cho linear 1s, 2s
      const jitterMs = Math.random() * Math.min(30000, 1000 * 2 ** (attempt - 1));
      await new Promise(r => setTimeout(r, jitterMs));
    }
  }
  return false;
}
