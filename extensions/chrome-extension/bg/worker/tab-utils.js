/**
 * @module TabUtils
 * @description Tập hợp các hàm tiện ích kiểm tra URL, giải mã JWT token và truy vấn danh tính tab trình duyệt ChatGPT.
 */

/**
 * Kiểm tra xem một chuỗi URL có phải thuộc tên miền chatgpt.com hoặc subdomain hợp lệ của OpenAI hay không.
 * Lưu ý: executor chỉ chấp nhận origin chatgpt.com (không có subdomain); hàm này dùng cho inventory tab.
 * Nếu dùng để chọn tab thực thi, cần kiểm tra hostname === 'chatgpt.com'.
 * 
 * @function isChatGPTUrl
 * @param {string|null|undefined} rawUrl - Chuỗi URL cần kiểm tra.
 * @returns {boolean} `true` nếu là URL hợp lệ của chatgpt.com với giao thức HTTPS.
 */
export function isChatGPTUrl(rawUrl) {
  if (!rawUrl) return false;
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'https:' && (u.hostname === 'chatgpt.com' || u.hostname.endsWith('.chatgpt.com'));
  } catch {
    return false;
  }
}

/**
 * Giải mã phần payload của JWT Access Token để trích xuất email của người dùng.
 * Hỗ trợ namespace claim `https://api.openai.com/profile` theo chuẩn OpenAI,
 * ngoài ra còn fallback sang `email` và `user.email`.
 * Lưu ý: Không verify chữ ký JWT — chỉ dùng cho display/hint, KHÔNG dùng làm nguồn danh tính khi dispatch.
 * 
 * @function jwtEmailFromToken
 * @param {string|null|undefined} token - Chuỗi JWT Access Token (định dạng: header.payload.signature).
 * @returns {string} Địa chỉ email viết thường nếu trích xuất thành công, ngược lại trả về chuỗi rỗng `''`.
 */
export function jwtEmailFromToken(token) {
  if (!token || typeof token !== 'string') return '';
  const parts = token.split('.');
  if (parts.length < 2) return '';
  try {
    // Patch U1: Thêm Base64 padding an toàn và dùng TextDecoder('utf-8') để handle ký tự multi-byte
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - b64.length % 4) % 4);
    const jsonStr = new TextDecoder('utf-8', { fatal: true }).decode(
      Uint8Array.from(atob(padded), c => c.charCodeAt(0)));
    const parsed = JSON.parse(jsonStr);
    // Patch U1: Thêm namespace claim theo chuẩn OpenAI JWT
    return String(
      parsed?.['https://api.openai.com/profile']?.email ||
      parsed?.email ||
      parsed?.user?.email || ''
    ).trim().toLowerCase();
  } catch {
    return '';
  }
}

/**
 * Tiêm script nhẹ vào tab chatgpt.com để truy vấn email của tài khoản đang đăng nhập hiện tại qua `/api/auth/session`.
 * Kết quả chỉ dùng để xác định danh tính tab (display/hint), không dùng làm nguồn danh tính khi dispatch.
 * 
 * @async
 * @function getTabLoginEmail
 * @param {number} tabId - ID của tab trình duyệt cần truy vấn danh tính.
 * @returns {Promise<string>} Địa chỉ email viết thường của tài khoản đăng nhập, hoặc chuỗi rỗng `''` nếu thất bại.
 */
export async function getTabLoginEmail(tabId) {
  try {
    const res = await chrome.scripting.executeScript({
      target: { tabId },
      func: async () => {
        try {
          // Patch U1: Thêm origin guard, cache: 'no-store', redirect: 'error' và timeout 10s
          if (location.origin !== 'https://chatgpt.com') return '';
          const r = await fetch('/api/auth/session', {
            credentials: 'include',
            cache: 'no-store',
            redirect: 'error',
            signal: AbortSignal.timeout(10000),
          });
          if (!r.ok) return '';
          const d = await r.json();
          return String(d?.user?.email || '').trim().toLowerCase();
        } catch {
          return '';
        }
      },
    });
    return res?.[0]?.result || '';
  } catch {
    return '';
  }
}
