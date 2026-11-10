/**
 * GPT Live Quota Engine (3-Tier Zero-Navigation & Controlled Tab)
 */

import { OPENAI_QUOTA_ENDPOINTS } from '../config.js';
import { getActiveServerUrl, serverReadyPromise } from '../server-discovery.js';
import { isChatGptUrl } from '../tab-tracker.js';
import { parseChatGptQuotaJSON } from './quota-parser.js';

// Serialize every requested account instead of returning account A's in-flight
// result to account B when two Reload buttons are clicked close together.
let quotaSyncQueue = Promise.resolve();

/**
 * Hàm Scraper chạy trực tiếp trong ngữ cảnh trang https://chatgpt.com/settings/usage
 */
export function scrapeChatGptUsageDOM() {
  if (!document.body) {
    return { success: false, error: 'empty_dom' };
  }

  const fullText = document.body.innerText || '';
  if (!fullText) return { success: false, error: 'empty_dom' };

  if (fullText.includes('Log in') && fullText.includes('Sign up')) {
    return { success: false, error: 'not_authenticated' };
  }
  if (document.title.includes('Just a moment') || fullText.includes('Cloudflare')) {
    return { success: false, error: 'cloudflare_challenge' };
  }

  let remaining5h = null;
  let reset5hText = '';
  let remainingWeek = null;
  let resetWeekText = '';

  function formatRelativeDuration(targetMs, originalTimeStr = '') {
    if (!targetMs || isNaN(targetMs)) return originalTimeStr ? `Đặt lại sau ${originalTimeStr}` : '';
    const now = Date.now();
    const diff = targetMs - now;
    if (diff <= 0) return 'Đã sẵn sàng đặt lại';

    const days = Math.floor(diff / (24 * 3600000));
    const hours = Math.floor((diff % (24 * 3600000)) / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);

    let dur = '';
    if (days > 0) {
      dur = `${days}d ${hours}h`;
    } else if (hours > 0) {
      dur = `${hours}h ${minutes}m`;
    } else {
      dur = `${Math.max(1, minutes)}m`;
    }

    if (originalTimeStr) {
      const cleanOrig = originalTimeStr.replace(/^Đặt lại\s*(vào|lúc|sau)?\s*/i, '').trim();
      return `Đặt lại sau ${dur} (${cleanOrig})`;
    }
    return `Đặt lại sau ${dur}`;
  }

  function parse5hTimeToMs(timeStr) {
    if (!timeStr) return null;
    const match = timeStr.match(/(\d{1,2}):(\d{2})(?:\s*([AP]M))?/i);
    if (!match) return null;
    let hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);
    const ampm = match[3] ? match[3].toUpperCase() : null;
    if (ampm === 'PM' && hours < 12) hours += 12;
    if (ampm === 'AM' && hours === 12) hours = 0;

    const now = new Date();
    const resetDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0);
    if (resetDate.getTime() <= now.getTime()) {
      resetDate.setDate(resetDate.getDate() + 1);
    }
    return resetDate.getTime();
  }

  function parseWeeklyTimeToMs(dateStr) {
    if (!dateStr) return null;
    const now = new Date();
    const currentYear = now.getFullYear();

    const viMatch = dateStr.match(/(?:(\d{1,2}):(\d{2})\s+)?(\d{1,2})\s+thg\s+(\d{1,2})(?:,\s*(\d{4}))?(?:\s+(?:lúc\s+)?(\d{1,2}):(\d{2}))?/i);
    if (viMatch) {
      const hours = parseInt(viMatch[1] || viMatch[6] || '0', 10);
      const minutes = parseInt(viMatch[2] || viMatch[7] || '0', 10);
      const day = parseInt(viMatch[3], 10);
      const month = parseInt(viMatch[4], 10) - 1;
      const year = parseInt(viMatch[5] || String(currentYear), 10);
      const resetDate = new Date(year, month, day, hours, minutes, 0);
      if (resetDate.getTime() <= now.getTime() && !viMatch[5]) {
        resetDate.setFullYear(currentYear + 1);
      }
      return resetDate.getTime();
    }

    const slashMatch = dateStr.match(/(?:(\d{1,2}):(\d{2})\s+)?(\d{1,2})\/(\d{1,2})(?:[\/\s](\d{4}))?(?:\s+(\d{1,2}):(\d{2}))?/);
    if (slashMatch) {
      const hours = parseInt(slashMatch[1] || slashMatch[6] || '0', 10);
      const minutes = parseInt(slashMatch[2] || slashMatch[7] || '0', 10);
      const day = parseInt(slashMatch[3], 10);
      const month = parseInt(slashMatch[4], 10) - 1;
      const year = parseInt(slashMatch[5] || String(currentYear), 10);
      const resetDate = new Date(year, month, day, hours, minutes, 0);
      if (resetDate.getTime() <= now.getTime() && !slashMatch[5]) {
        resetDate.setFullYear(currentYear + 1);
      }
      return resetDate.getTime();
    }

    const parsed = Date.parse(dateStr);
    if (!isNaN(parsed)) return parsed;
    return null;
  }

  // 1. Quét theo semantic elements (Settings rows / Usage cards / Dialog / Container)
  const candidateRows = Array.from(document.querySelectorAll(
    '[class*="settings-row"], [class*="usage"], [class*="limit"], [class*="quota"], [role="dialog"] div, [role="region"] div, div[class*="py-3"], div[class*="items-center"]'
  ));

  // Đánh giá điểm ưu tiên để duyệt container chuẩn nhất (chống đọc nhầm thẻ cha bao ngoài)
  function scoreRow(el) {
    const txt = el.innerText || '';
    // Nếu chứa cả 2 loại giới hạn => thẻ cha bao ngoài, trừ điểm mạnh để ưu tiên thẻ con riêng biệt
    const isParentContainer = (txt.includes('5 giờ') || /5\s*hour/i.test(txt)) &&
      (txt.includes('hằng tuần') || /weekly/i.test(txt));
    if (isParentContainer) return -100;

    const hasProgress = el.querySelector('progress[value]') ? 20 : 0;
    const has5h = (txt.includes('5 giờ') || /5\s*hour/i.test(txt)) ? 10 : 0;
    const hasWeek = (txt.includes('hằng tuần') || /weekly/i.test(txt)) ? 10 : 0;
    const hasRemain = (/Còn lại|remaining/i.test(txt)) ? 5 : 0;
    return hasProgress + has5h + hasWeek + hasRemain;
  }
  candidateRows.sort((a, b) => scoreRow(b) - scoreRow(a));

  let remain5h = null;
  let remainWeek = null;

  for (const row of candidateRows) {
    const text = row.innerText?.trim() || '';
    if (!text) continue;

    // ── Hạn mức 5 giờ ──
    if (
      (text.includes('Giới hạn sử dụng 5 giờ') || /5\s*hour limit/i.test(text)) &&
      remain5h === null
    ) {
      // 1. Kiểm tra text "Còn lại XX%" hoặc "Đã sử dụng XX%"
      const matchRemain = text.match(/(?:Còn lại|remaining)\s*(\d+)\s*%/i);
      const matchUsed = text.match(/(?:Đã sử dụng|Đã dùng|Used)\s*(\d+)\s*%/i);

      if (matchRemain) {
        remain5h = Math.max(0, Math.min(100, Number(matchRemain[1])));
      } else if (matchUsed) {
        remain5h = Math.max(0, Math.min(100, 100 - Number(matchUsed[1])));
      } else {
        // 2. Fallback đọc progress[value]
        const progress = row.querySelector('progress[value]');
        if (progress) {
          const val = Number(progress.getAttribute('value') || progress.value);
          if (!Number.isNaN(val) && val >= 0 && val <= 100) {
            remain5h = val;
          }
        }
      }

      // Thời gian reset 5h
      const resetMatch = text.match(/(?:Đặt lại vào|Resets at|Resets on)\s*([0-9]{1,2}:[0-9]{2}(?:\s*[AP]M)?|[^\n\r]+)/i);
      if (resetMatch) {
        const rawTime = resetMatch[1].trim();
        const ms = parse5hTimeToMs(rawTime);
        reset5hText = ms ? formatRelativeDuration(ms, rawTime) : `Đặt lại sau ${rawTime}`;
      }
    }

    // ── Hạn mức Hằng tuần ──
    if (
      (text.includes('Giới hạn sử dụng hằng tuần') || /Weekly limit/i.test(text)) &&
      remainWeek === null
    ) {
      const matchRemain = text.match(/(?:Còn lại|remaining)\s*(\d+)\s*%/i);
      const matchUsed = text.match(/(?:Đã sử dụng|Đã dùng|Used)\s*(\d+)\s*%/i);

      if (matchRemain) {
        remainWeek = Math.max(0, Math.min(100, Number(matchRemain[1])));
      } else if (matchUsed) {
        remainWeek = Math.max(0, Math.min(100, 100 - Number(matchUsed[1])));
      } else {
        const progress = row.querySelector('progress[value]');
        if (progress) {
          const val = Number(progress.getAttribute('value') || progress.value);
          if (!Number.isNaN(val) && val >= 0 && val <= 100) {
            remainWeek = val;
          }
        }
      }

      const resetMatch = text.match(/(?:Đặt lại vào|Resets on|Resets at)\s*([0-9]{1,2}:[0-9]{2}\s+[0-9]{1,2}\s+thg\s+[0-9]{1,2}(?:,\s*[0-9]{4})?|[A-Za-z]+\s+[0-9]{1,2}(?:,\s*[0-9]{4})?(?:\s+at\s+[0-9]{1,2}:[0-9]{2})?|[^\n\r]+)/i);
      if (resetMatch) {
        const rawTime = resetMatch[1].trim();
        const ms = parseWeeklyTimeToMs(rawTime);
        resetWeekText = ms ? formatRelativeDuration(ms, rawTime) : `Đặt lại sau ${rawTime}`;
      }
    }
  }

  // 2. Fallback quét toàn bộ text nếu querySelector chưa bắt được
  if (remain5h === null) {
    const matchRemain5h = fullText.match(/(?:Giới hạn sử dụng 5 giờ|5\s*hour limit)[\s\S]{1,500}?(?:Còn lại|remaining)\s*(\d+)\s*%/i)
      || fullText.match(/(?:Còn lại|remaining)\s*(\d+)\s*%[\s\S]{1,500}?(?:Giới hạn sử dụng 5 giờ|5\s*hour limit)/i);
    const matchUsed5h = fullText.match(/(?:Giới hạn sử dụng 5 giờ|5\s*hour limit)[\s\S]{1,500}?(?:Đã sử dụng|Đã dùng|Used)\s*(\d+)\s*%/i);

    if (matchRemain5h) remain5h = Math.max(0, Math.min(100, Number(matchRemain5h[1])));
    else if (matchUsed5h) remain5h = Math.max(0, Math.min(100, 100 - Number(matchUsed5h[1])));

    const reset5hMatch = fullText.match(/(?:Giới hạn sử dụng 5 giờ|5\s*hour limit)[\s\S]{1,300}?(?:Đặt lại vào|Resets at|Resets on)\s*([0-9]{1,2}:[0-9]{2}(?:\s*[AP]M)?)/i);
    if (reset5hMatch && !reset5hText) {
      const rawTime = reset5hMatch[1].trim();
      const ms = parse5hTimeToMs(rawTime);
      reset5hText = ms ? formatRelativeDuration(ms, rawTime) : `Đặt lại sau ${rawTime}`;
    }
  }

  if (remainWeek === null) {
    const matchRemainWeek = fullText.match(/(?:Giới hạn sử dụng hằng tuần|Weekly limit)[\s\S]{1,500}?(?:Còn lại|remaining)\s*(\d+)\s*%/i)
      || fullText.match(/(?:Còn lại|remaining)\s*(\d+)\s*%[\s\S]{1,500}?(?:Giới hạn sử dụng hằng tuần|Weekly limit)/i);
    const matchUsedWeek = fullText.match(/(?:Giới hạn sử dụng hằng tuần|Weekly limit)[\s\S]{1,500}?(?:Đã sử dụng|Đã dùng|Used)\s*(\d+)\s*%/i);

    if (matchRemainWeek) remainWeek = Math.max(0, Math.min(100, Number(matchRemainWeek[1])));
    else if (matchUsedWeek) remainWeek = Math.max(0, Math.min(100, 100 - Number(matchUsedWeek[1])));

    const resetWeekMatch = fullText.match(/(?:Giới hạn sử dụng hằng tuần|Weekly limit)[\s\S]{1,300}?(?:Đặt lại vào|Resets on)\s*([0-9]{1,2}:[0-9]{2}\s+[0-9]{1,2}\s+thg\s+[0-9]{1,2}(?:,\s*[0-9]{4})?|[A-Za-z]+\s+[0-9]{1,2}(?:,\s*[0-9]{4})?(?:\s+at\s+[0-9]{1,2}:[0-9]{2})?|[0-9]{1,2}:[0-9]{2}\s+[0-9]{1,2}\/[0-9]{1,2})/i);
    if (resetWeekMatch && !resetWeekText) {
      const rawTime = resetWeekMatch[1].trim();
      const ms = parseWeeklyTimeToMs(rawTime);
      resetWeekText = ms ? formatRelativeDuration(ms, rawTime) : `Đặt lại sau ${rawTime}`;
    }
  }

  if (remain5h === null && remainWeek === null) {
    return { success: false, error: 'quota_not_found', rawSnippet: fullText.slice(0, 300) };
  }

  const has5h = remain5h !== null;
  const hasWeek = remainWeek !== null;

  return {
    success: true,
    has_5h: has5h,
    has_weekly: hasWeek,
    current_pct: has5h ? remain5h : null,
    current_reset_text: reset5hText || '',
    reset_5h_at: has5h ? (reset5hText ? parse5hTimeToMs(reset5hText) : null) : null,
    weekly_pct: hasWeek ? remainWeek : null,
    weekly_reset_text: resetWeekText || '',
    reset_week_at: hasWeek ? (resetWeekText ? parseWeeklyTimeToMs(resetWeekText) : null) : null,
  };
}

/**
 * Scraper chờ DOM hydrate với Polling (Tối đa ~5s, ngắt và trả về ngay khi có Quota)
 */
export function waitAndScrapeChatGptUsageDOM() {
  return new Promise((resolve) => {
    const MAX_ATTEMPTS = 25; // 25 x 200ms ~ 5s
    const INTERVAL = 200;
    let attempts = 0;

    const check = () => {
      attempts++;
      const res = scrapeChatGptUsageDOM();

      if (res && res.success) {
        return resolve(res);
      }

      if (res && (res.error === 'not_authenticated' || res.error === 'cloudflare_challenge')) {
        return resolve(res);
      }

      if (attempts >= MAX_ATTEMPTS) {
        return resolve(res || { success: false, error: 'quota_not_found' });
      }

      setTimeout(check, INTERVAL);
    };

    check();
  });
}

/**
 * Hàm In-Page Fetch thực thi bên trong Tab ChatGPT đang mở
 */
export async function inTabFetchUsageQuota() {
  try {
    const sessionRes = await fetch('/api/auth/session', {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    }).catch(() => null);

    const sessionData = sessionRes && sessionRes.ok ? await sessionRes.json().catch(() => null) : null;
    const token = sessionData?.accessToken || null;

    const reqHeaders = {
      Accept: 'application/json',
    };
    if (token) {
      reqHeaders['Authorization'] = `Bearer ${token}`;
    }

    const endpoints = [
      '/backend-api/wham/usage',
      '/backend-api/settings/usage',
      '/backend-api/accounts/check_limits',
      '/backend-api/user_limits',
      '/api/usage',
    ];

    for (const ep of endpoints) {
      try {
        const res = await fetch(ep, {
          method: 'GET',
          credentials: 'include',
          headers: reqHeaders,
        });
        if (res && res.ok) {
          const json = await res.json().catch(() => null);
          if (json) {
            const sessionEmail = sessionData?.user?.email || sessionData?.email || null;
            const data = (json && typeof json === 'object' && !Array.isArray(json))
              ? { ...json, email: json.email || sessionEmail }
              : json;
            return { success: true, data, endpoint: ep };
          }
        }
      } catch { }
    }
    return { success: false, reason: 'no_valid_endpoint_response' };
  } catch (err) {
    return { success: false, reason: err.message };
  }
}

/**
 * Tier 1: Fast-Path API ngầm thăm dò song song (Parallel Race <300ms)
 */
export async function tryFastPathChatGptQuota() {
  try {
    const sessionRes = await fetch('https://chatgpt.com/api/auth/session', {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(800),
    }).catch(err => {
      console.warn('[HybridQuota:FastPath] Không thể lấy auth session:', err.message);
      return null;
    });

    if (!sessionRes || !sessionRes.ok) return null;
    const sessionData = await sessionRes.json().catch(() => null);
    const token = sessionData?.accessToken || null;
    if (!token) return null;

    const reqHeaders = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    };

    const probePromises = OPENAI_QUOTA_ENDPOINTS.map(async (ep) => {
      try {
        const res = await fetch(ep, {
          method: 'GET',
          credentials: 'include',
          headers: reqHeaders,
          signal: AbortSignal.timeout(1200),
        });
        if (!res || !res.ok) throw new Error(`HTTP_${res?.status || 'FAIL'}`);
        const json = await res.json();
        const parsed = parseChatGptQuotaJSON(json);
        if (!parsed || !parsed.success) throw new Error('SCHEMA_MISMATCH');
        return {
          ...parsed,
          email: parsed.email || sessionData?.user?.email || sessionData?.email || null,
          endpoint: ep,
        };
      } catch (err) {
        throw new Error(`${ep}: ${err.message}`);
      }
    });

    const fastestResult = await Promise.any(probePromises);
    if (fastestResult && fastestResult.success) {
      console.log(`⚡ [HybridQuota:FastPath] Thành công thần tốc (<300ms) từ endpoint: ${fastestResult.endpoint}`);
      return fastestResult;
    }
  } catch (aggregateErr) {
    console.warn('[HybridQuota:FastPath] Tất cả endpoint probe đều trả về lỗi hoặc schema không khớp, kích hoạt Tier 2 Fallback...');
  }
  return null;
}

/**
 * Tier 2: In-Tab Execution qua Tracked Tab (Zero Navigation & Safety-First)
 */
export async function syncChatGptQuotaFromTab(targetAccountId) {
  // Tìm TẤT CẢ các tab ChatGPT đang mở bằng isChatGptUrl (bất kể URL có query, hash hay không)
  const allTabs = await chrome.tabs.query({}).catch(() => []);
  const openTabs = allTabs.filter(t => t && isChatGptUrl(t.url));

  if (!openTabs || openTabs.length === 0) {
    return {
      success: false,
      reason: 'NO_CURRENT_WINDOW',
      message: 'Hãy mở lại trình duyệt Chrome (tab chatgpt.com)'
    };
  }

  // Sắp xếp ưu tiên:
  // 1. Tab có URL chứa /settings/usage
  // 2. Tab đang active
  // 3. Các tab còn lại
  openTabs.sort((a, b) => {
    const aUsage = (a.url || '').includes('/settings/usage') ? 1 : 0;
    const bUsage = (b.url || '').includes('/settings/usage') ? 1 : 0;
    if (aUsage !== bUsage) return bUsage - aUsage;
    if (a.active !== b.active) return a.active ? -1 : 1;
    return 0;
  });

  // =========================================================================
  // ⚡ BƯỚC 1: QUÉT TRỰC TIẾP DOM TRÊN CÁC TAB CHATGPT ĐANG MỞ
  // Bất kể tab đang ở /settings/usage hay đang mở modal Settings trên trang chủ,
  // quét DOM trực tiếp trả về kết quả ngay lập tức (<50ms)!
  // =========================================================================
  for (const tab of openTabs) {
    try {
      const domResults = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: scrapeChatGptUsageDOM,
      }).catch(() => []);

      const domParsed = domResults?.[0]?.result;
      if (domParsed && domParsed.success) {
        console.log(`⚡ [HybridQuota:DOMScraper] Đã đọc trực tiếp quota từ tab ChatGPT đang mở (tabId: ${tab.id})`, domParsed);
        return {
          success: true,
          has_5h: domParsed.has_5h,
          has_weekly: domParsed.has_weekly,
          current_pct: domParsed.current_pct,
          current_reset_text: domParsed.current_reset_text,
          reset_5h_at: domParsed.reset_5h_at || null,
          weekly_pct: domParsed.weekly_pct,
          weekly_reset_text: domParsed.weekly_reset_text,
          reset_week_at: domParsed.reset_week_at || null,
          timestamp: Date.now(),
        };
      }
    } catch (e) {
      console.warn(`[HybridQuota:DOMScraper] Không thể inject script vào tab ${tab.id}:`, e.message);
    }
  }

  // =========================================================================
  // ⚡ BƯỚC 2: CONTROLLED TEMPORARY BACKGROUND TAB (Fallback nếu chưa mở Settings)
  // Load /settings/usage trong temp tab → chờ SPA render → scrape DOM trực tiếp
  // =========================================================================
  let tempTab = null;
  try {
    tempTab = await chrome.tabs.create({
      url: 'https://chatgpt.com/settings/usage',
      active: false,
    });

    // Đợi tab load xong (status=complete) hoặc timeout 8s
    await new Promise((resolve) => {
      const onUpdatedListener = (tabId, changeInfo) => {
        if (tabId === tempTab.id && changeInfo.status === 'complete') {
          chrome.tabs.onUpdated.removeListener(onUpdatedListener);
          resolve();
        }
      };
      chrome.tabs.onUpdated.addListener(onUpdatedListener);
      setTimeout(() => {
        chrome.tabs.onUpdated.removeListener(onUpdatedListener);
        resolve();
      }, 8000);
    });

    // Đợi 800ms cho React SPA hydrate rồi scrape DOM
    await new Promise(r => setTimeout(r, 800));

    const tempResults = await chrome.scripting.executeScript({
      target: { tabId: tempTab.id },
      func: waitAndScrapeChatGptUsageDOM,
    }).catch(() => []);

    const tempParsed = tempResults?.[0]?.result;
    if (tempParsed && tempParsed.success) {
      console.log('⚡ [HybridQuota:ControlledTab] Lấy thành công quota từ DOM temp tab', tempParsed);
      return {
        success: true,
        has_5h: tempParsed.has_5h,
        has_weekly: tempParsed.has_weekly,
        current_pct: tempParsed.current_pct,
        current_reset_text: tempParsed.current_reset_text,
        reset_5h_at: tempParsed.reset_5h_at || null,
        weekly_pct: tempParsed.weekly_pct,
        weekly_reset_text: tempParsed.weekly_reset_text,
        reset_week_at: tempParsed.reset_week_at || null,
        timestamp: Date.now(),
      };
    }
  } catch (tempErr) {
    console.warn('[HybridQuota:ControlledTab] Lỗi khi tạo temporary background tab:', tempErr.message);
  } finally {
    if (tempTab && tempTab.id) {
      chrome.tabs.remove(tempTab.id).catch(() => { });
    }
  }

  return { success: false, reason: 'quota_not_found' };
}

/**
 * Thực thi một lượt đồng bộ quota độc lập
 */
async function executeQuotaSync(targetAccountId) {
  await serverReadyPromise;
  const activeServerUrl = getActiveServerUrl();

  try {
    let fastResult = null;
    let firstVerifiedResult = null;
    let targetAccount = null;

    if (targetAccountId) {
      try {
        const accRes = await fetch(`${activeServerUrl}/api/accounts/${encodeURIComponent(targetAccountId)}?skip_live=1`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(2000),
        });
        if (!accRes.ok) {
          return {
            success: false,
            reason: 'ACCOUNT_NOT_FOUND',
            message: `Không tìm thấy tài khoản GPT "${targetAccountId}" trên Local Server.`,
          };
        }
        const accData = await accRes.json().catch(() => ({}));
        targetAccount = accData.account || accData;
      } catch (guardErr) {
        return {
          success: false,
          reason: 'ACCOUNT_LOOKUP_FAILED',
          message: `Không thể đối chiếu tài khoản GPT trước khi tải Quota: ${guardErr.message}`,
        };
      }

      if (!targetAccount?.email) {
        return {
          success: false,
          reason: 'ACCOUNT_NOT_SYNCED',
          message: `Tài khoản "${targetAccount?.label || targetAccountId}" chưa có email đã đồng bộ. Hãy đăng nhập đúng tài khoản trên ChatGPT và đồng bộ Extension trước.`,
        };
      }
    }

    // ── TIER 1: FAST-PATH API QUA /backend-api/wham/usage (<200ms) ──
    // Thử gọi trực tiếp trong các tab ChatGPT đang mở
    const allTabs = await chrome.tabs.query({}).catch(() => []);
    const openTabs = allTabs.filter(t => t && isChatGptUrl(t.url));

    if (openTabs && openTabs.length > 0) {
      for (const tab of openTabs) {
        try {
          const tabResults = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: inTabFetchUsageQuota,
          }).catch(() => []);

          const res = tabResults?.[0]?.result;
          if (res && res.success && res.data) {
            const parsed = parseChatGptQuotaJSON(res.data);
            if (parsed && parsed.success) {
              const candidate = { ...parsed, tabId: tab.id };
              if (!firstVerifiedResult) firstVerifiedResult = candidate;
              const targetEmail = String(targetAccount?.email || '').trim().toLowerCase();
              const candidateEmail = String(candidate.email || '').trim().toLowerCase();
              if (!targetEmail || (candidateEmail && candidateEmail === targetEmail)) {
                fastResult = candidate;
                console.log(`⚡ [HybridQuota:FastPath] Lấy thành công quota trực tiếp từ tab ${tab.id} qua ${res.endpoint}`, parsed);
                break;
              }
            }
          }
        } catch (inTabErr) {
          console.warn(`[HybridQuota:FastPath] Lỗi in-tab fetch trên tab ${tab.id}:`, inTabErr.message);
        }
      }
    }

    // Preserve an observed mismatching identity so the guard below can report
    // it explicitly instead of probing an unrelated browser-global session.
    if (!fastResult && firstVerifiedResult) {
      fastResult = firstVerifiedResult;
    }

    // Nếu in-tab chưa được, thử tiếp background probe
    if (!fastResult) {
      fastResult = await tryFastPathChatGptQuota();
    }

    // ── IDENTITY GUARD: NẠP & KIỂM TRA ĐIỀU KIỆN TIÊN QUYẾT TÀI KHOẢN MỤC TIÊU ──
    // ── IDENTITY GUARD: ĐỐI CHIẾU DANH TÍNH VỚI PHIÊN CHATGPT ĐANG MỞ (CHỐNG GHI ĐÈ NHẦM) ──
    if (fastResult && targetAccountId && targetAccount && targetAccount.email) {
      if (!fastResult.email) {
        const unknownMsg = 'Không thể xác định email tài khoản ChatGPT đang mở trong trình duyệt Chrome. Vui lòng đăng nhập lại!';
        console.warn(`⚠️ [HybridQuota:IdentityGuard] ${unknownMsg}`);
        return {
          success: false,
          reason: 'IDENTITY_UNKNOWN',
          message: unknownMsg,
        };
      }

      const targetEmail = targetAccount.email.trim().toLowerCase();
      const activeEmail = fastResult.email.trim().toLowerCase();
      if (targetEmail !== activeEmail) {
        const mismatchMsg = `Trình duyệt Chrome hiện đang đăng nhập tài khoản "${fastResult.email}", không khớp với tài khoản "${targetAccount.label || targetAccountId}" (${targetAccount.email}).\n\nĐể tránh ghi đè nhầm hạn mức, hệ thống đã dừng lại. Vui lòng đăng nhập đúng tài khoản trên Chrome trước khi tải lại!`;
        console.warn(`⚠️ [HybridQuota:IdentityGuard] ${mismatchMsg}`);
        return {
          success: false,
          reason: 'MISMATCH_ACCOUNT',
          message: mismatchMsg,
        };
      }
    }

    // Nếu Fast-Path thành công, gửi thẳng về Server Local không cần mở tab cào DOM
    if (fastResult && fastResult.success) {
      const quotaPayload = {
        has_5h: fastResult.has_5h !== undefined ? fastResult.has_5h : (fastResult.current_pct !== null && fastResult.current_pct !== undefined),
        has_weekly: fastResult.has_weekly !== undefined ? fastResult.has_weekly : (fastResult.weekly_pct !== null && fastResult.weekly_pct !== undefined),
        current_pct: fastResult.current_pct,
        current_reset_text: fastResult.current_reset_text,
        reset_5h_at: fastResult.reset_5h_at || null,
        weekly_pct: fastResult.weekly_pct,
        weekly_reset_text: fastResult.weekly_reset_text,
        reset_week_at: fastResult.reset_week_at || null,
        email: fastResult.email || null,
        plan_type: fastResult.plan_type || null,
        user_id: fastResult.user_id || null,
        account_id: fastResult.account_id || null,
        timestamp: Date.now(),
        source: fastResult.source || 'chatgpt_wham_api',
      };

      const syncRes = await fetch(`${activeServerUrl}/api/sync-quota`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'openai',
          account_id: targetAccountId || undefined,
          quota: quotaPayload,
        }),
        signal: AbortSignal.timeout(3000),
      });

      const syncData = await syncRes.json().catch(() => ({}));
      if (!syncRes.ok) {
        return {
          success: false,
          reason: syncData.reason || 'SYNC_QUOTA_REJECTED',
          message: syncData.error || syncData.message || `Local Server từ chối cập nhật Quota GPT (HTTP ${syncRes.status}).`,
        };
      }

      console.log(`🎉 [Agents AI] Đã đồng bộ Fast-Path Live Quota thành công cho ChatGPT: [${quotaPayload.current_pct}%]`, quotaPayload);
      return { success: true, quota: quotaPayload };
    }

    // ── TIER 2: FALLBACK SANG IN-TAB DOM SCRAPER (NẾU FAST-PATH CHƯA LẤY ĐƯỢC) ──
    // Nếu có targetAccountId và có email ràng buộc, KHÔNG cào DOM bừa bãi vì DOM không có trường email đối soát
    if (targetAccountId && targetAccount && targetAccount.email) {
      console.warn('[HybridQuota] Fast-Path không xác thực được email khớp cho tài khoản mục tiêu, từ chối cào DOM mù');
      return {
        success: false,
        reason: 'IDENTITY_UNVERIFIED',
        message: `Không thể đối soát email phiên đăng nhập trên Chrome với tài khoản "${targetAccount.label || targetAccountId}". Vui lòng kiểm tra lại tab ChatGPT!`,
      };
    }

    const tabResult = await syncChatGptQuotaFromTab(targetAccountId);
    if (!tabResult || !tabResult.success) {
      return tabResult || { success: false, reason: 'quota_not_found' };
    }
    const quotaPayload = {
      has_5h: tabResult.has_5h !== undefined ? tabResult.has_5h : (tabResult.current_pct !== null && tabResult.current_pct !== undefined),
      has_weekly: tabResult.has_weekly !== undefined ? tabResult.has_weekly : (tabResult.weekly_pct !== null && tabResult.weekly_pct !== undefined),
      current_pct: tabResult.current_pct,
      current_reset_text: tabResult.current_reset_text,
      reset_5h_at: tabResult.reset_5h_at || null,
      weekly_pct: tabResult.weekly_pct,
      weekly_reset_text: tabResult.weekly_reset_text,
      reset_week_at: tabResult.reset_week_at || null,
      timestamp: Date.now(),
      source: 'chatgpt_dom',
    };

    // Gửi Live Quota về Server Local
    const syncResponse = await fetch(`${activeServerUrl}/api/sync-quota`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'openai',
        account_id: targetAccountId || undefined,
        quota: quotaPayload,
      }),
      signal: AbortSignal.timeout(3000),
    });

    const syncDetail = await syncResponse.json().catch(() => ({}));
    if (!syncResponse.ok) {
      return {
        success: false,
        reason: syncDetail.reason || 'SYNC_QUOTA_REJECTED',
        message: syncDetail.error || syncDetail.message || `Local Server từ chối Quota GPT (HTTP ${syncResponse.status}).`,
      };
    }

    console.log(`🎉 [Agents AI] Đã đồng bộ DOM Scraper Live Quota cho ChatGPT Web: [${quotaPayload.current_pct}%]`, quotaPayload);
    return { success: true, quota: quotaPayload };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Điều phối Dual-Layer Hybrid Live Quota cho ChatGPT Web (Promise Mutex)
 */
export async function syncChatGptQuota(targetAccountId) {
  const run = quotaSyncQueue.then(
    () => executeQuotaSync(targetAccountId),
    () => executeQuotaSync(targetAccountId),
  );
  quotaSyncQueue = run.catch(() => {});
  return run;
}
