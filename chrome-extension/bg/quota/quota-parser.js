/**
 * Quota Parsing & Formatting Utilities
 */

export function formatRelativeDuration(targetMs, originalTimeStr = '') {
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

export function formatResetTimeValue(resetVal, prefix = 'Đặt lại sau') {
  if (!resetVal) return '';
  if (typeof resetVal === 'number') {
    const ms = resetVal < 1e11 ? resetVal * 1000 : resetVal;
    const d = new Date(ms);
    if (!isNaN(d.getTime())) {
      const now = new Date();
      const isDifferentDay = d.toDateString() !== now.toDateString();
      const timeStr = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' });
      if (isDifferentDay || prefix.includes('vào') || prefix.includes('tuần') || prefix.includes('week')) {
        const dateStr = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
        return formatRelativeDuration(ms, `${timeStr} ${dateStr}`);
      }
      return formatRelativeDuration(ms, timeStr);
    }
  }
  if (typeof resetVal === 'string') {
    const trimmed = resetVal.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('Đặt lại sau')) return trimmed;
    return `Đặt lại sau ${trimmed.replace(/^Đặt lại\s*(vào|lúc)?\s*/i, '').trim()}`;
  }
  return '';
}

/**
 * @typedef {Object} ChatGptQuotaResult
 * @property {boolean} success - Trạng thái phân tích thành công.
 * @property {number} current_pct - KHÓA CỨNG: Phần trăm Quota 5 giờ CÒN LẠI (0..100%). Bắt buộc là % CÒN LẠI (Remaining %), KHÔNG PHẢI % đã dùng.
 * @property {string} current_reset_text - Chuỗi thời gian đếm ngược đặt lại 5 giờ (vd: "Đặt lại sau 20m").
 * @property {number|null} [reset_5h_at] - Timestamp ms đặt lại 5 giờ.
 * @property {number} weekly_pct - KHÓA CỨNG: Phần trăm Quota Tuần CÒN LẠI (0..100%). Bắt buộc là % CÒN LẠI (Remaining %), KHÔNG PHẢI % đã dùng.
 * @property {string} weekly_reset_text - Chuỗi thời gian đếm ngược đặt lại tuần (vd: "Đặt lại sau 1d 23h").
 * @property {number|null} [reset_week_at] - Timestamp ms đặt lại tuần.
 * @property {string|null} [email] - Email tài khoản.
 * @property {string|null} [plan_type] - Gói cước (free, k12, plus, pro, team).
 * @property {string|null} [user_id] - User ID OpenAI.
 * @property {string|null} [account_id] - Account ID OpenAI.
 * @property {string} [source] - Nguồn dữ liệu ('chatgpt_wham_api').
 */

/**
 * Phân tích đối tượng JSON trả về từ API /backend-api/wham/usage của ChatGPT.
 * KHÓA CỨNG QUY CHUẨN: Toàn bộ current_pct và weekly_pct BẮT BUỘC trả về % CÒN LẠI (Remaining %).
 * 
 * @param {Object} data - Dữ liệu JSON từ API Wham hoặc Settings Usage
 * @returns {ChatGptQuotaResult|null}
 */
export function parseChatGptQuotaJSON(data) {
  if (!data || typeof data !== 'object') return null;

  // 0. Cấu trúc chuẩn xác từ /backend-api/wham/usage (rate_limit.primary_window & secondary_window)
  if (data.rate_limit && (data.rate_limit.primary_window || data.rate_limit.secondary_window)) {
    const rateLimit = data.rate_limit;
    const primary = rateLimit.primary_window;
    const secondary = rateLimit.secondary_window;
    const now = Date.now();

    function isWeeklyOrLongWindow(win) {
      if (!win || typeof win !== 'object') return false;
      const sec = win.limit_window_seconds ?? win.window_seconds ?? win.duration_seconds ?? win.limit_window ?? win.window;
      if (typeof sec === 'number') {
        if (sec > 86400) return true;
        if (sec > 0 && sec <= 86400) return false;
      }
      if (typeof sec === 'string') {
        if (/week|7d|day/i.test(sec) || Number(sec) > 86400) return true;
        if (Number(sec) > 0 && Number(sec) <= 86400) return false;
      }

      const type = win.type ?? win.name ?? win.window_type ?? win.limit_type ?? '';
      if (typeof type === 'string' && /week|7d|secondary|long/i.test(type)) return true;
      if (typeof type === 'string' && /5h|hour|short|primary/i.test(type) && !/week/i.test(type)) return false;

      const rVal = win.reset_at ?? win.resets_at ?? win.reset_time;
      if (typeof rVal === 'number') {
        const rMs = rVal < 1e11 ? rVal * 1000 : rVal;
        if (rMs - now > 24 * 3600 * 1000) return true;
      }
      return false;
    }

    const isPrimaryLong = isWeeklyOrLongWindow(primary);
    const isSecondaryLong = isWeeklyOrLongWindow(secondary);

    let window5h = null;
    let windowWeek = null;

    if (primary && secondary) {
      if (isPrimaryLong && !isSecondaryLong) {
        windowWeek = primary;
        window5h = secondary;
      } else if (!isPrimaryLong && isSecondaryLong) {
        window5h = primary;
        windowWeek = secondary;
      } else {
        // Khi cả hai cùng thuộc tính (cùng long hoặc cùng short), so sánh window_seconds để phân định
        const secP = primary.limit_window_seconds ?? primary.window_seconds ?? 0;
        const secS = secondary.limit_window_seconds ?? secondary.window_seconds ?? 0;
        if (secP >= secS) {
          windowWeek = primary;
          window5h = secondary;
        } else {
          windowWeek = secondary;
          window5h = primary;
        }
      }
    } else if (primary) {
      if (isPrimaryLong) {
        windowWeek = primary;
      } else {
        window5h = primary;
      }
    } else if (secondary) {
      if (isSecondaryLong) {
        windowWeek = secondary;
      } else {
        window5h = secondary;
      }
    }

    function extractRemainingPercent(win) {
      if (!win || typeof win !== 'object') return null;
      if (typeof win.remaining_percent === 'number' || typeof win.remaining_percentage === 'number') {
        const rawRem = win.remaining_percent ?? win.remaining_percentage;
        return Math.max(0, Math.min(100, Math.round(rawRem)));
      }
      if (typeof win.used_percent === 'number' || typeof win.used_percentage === 'number' || typeof win.consumed_percentage === 'number') {
        const rawUsed = win.used_percent ?? win.used_percentage ?? win.consumed_percentage;
        return Math.max(0, Math.min(100, Math.round(100 - rawUsed)));
      }
      if (typeof win.remaining === 'number' && typeof win.limit === 'number' && win.limit > 0) {
        return Math.max(0, Math.min(100, Math.round((win.remaining / win.limit) * 100)));
      }
      if (typeof win.used === 'number' && typeof win.limit === 'number' && win.limit > 0) {
        const usedPct = (win.used / win.limit) * 100;
        return Math.max(0, Math.min(100, Math.round(100 - usedPct)));
      }
      return null;
    }

    let currentPct = null;
    let reset5hMs = null;
    let reset5hText = '';

    if (window5h) {
      currentPct = extractRemainingPercent(window5h);
      const rVal = window5h.reset_at || window5h.resets_at || window5h.reset_time;
      if (rVal) {
        reset5hMs = typeof rVal === 'number' && rVal < 1e11 ? rVal * 1000 : rVal;
        reset5hText = formatResetTimeValue(rVal, 'Đặt lại sau');
      }
    }

    let weeklyPct = null;
    let resetWeekMs = null;
    let resetWeekText = '';

    if (windowWeek) {
      weeklyPct = extractRemainingPercent(windowWeek);
      const rVal = windowWeek.reset_at || windowWeek.resets_at || windowWeek.reset_time;
      if (rVal) {
        resetWeekMs = typeof rVal === 'number' && rVal < 1e11 ? rVal * 1000 : rVal;
        resetWeekText = formatResetTimeValue(rVal, 'Đặt lại sau');
      }
    }

    if (window5h !== null || windowWeek !== null) {
      return {
        success: true,
        has_5h: window5h !== null,
        has_weekly: windowWeek !== null,
        current_pct: currentPct,
        current_reset_text: reset5hText,
        reset_5h_at: reset5hMs,
        weekly_pct: weeklyPct,
        weekly_reset_text: resetWeekText,
        reset_week_at: resetWeekMs,
        email: data.email || null,
        plan_type: data.plan_type || null,
        user_id: data.user_id || null,
        account_id: data.account_id || null,
        source: 'chatgpt_wham_api',
        timestamp: Date.now()
      };
    }
  }

  let remaining5h = null;
  let remainingWeek = null;
  let reset5hText = '';
  let resetWeekText = '';

  // 1. Kiểm tra cấu trúc limits / rate_limits / usage / account_limits
  const limits = data.limits || data.rate_limits || data.usage || data.account_limits || data;

  // 5h limit
  const fiveHour = limits.five_hour || limits.hourly || limits['5h'] || limits.window_5h || limits.short_window || null;
  if (fiveHour) {
    if (typeof fiveHour.remaining_percentage === 'number') remaining5h = fiveHour.remaining_percentage;
    else if (typeof fiveHour.remaining === 'number') remaining5h = fiveHour.remaining;
    else if (typeof fiveHour.used_percentage === 'number') remaining5h = 100 - fiveHour.used_percentage;
    else if (typeof fiveHour.consumed_percentage === 'number') remaining5h = 100 - fiveHour.consumed_percentage;

    const resetVal = fiveHour.resets_at || fiveHour.reset_at || fiveHour.reset_time || fiveHour.resets_after;
    if (resetVal) reset5hText = formatResetTimeValue(resetVal, 'Đặt lại sau');
  }

  // Weekly limit
  const weekly = limits.weekly || limits['7d'] || limits.week || limits.window_weekly || limits.long_window || null;
  if (weekly) {
    if (typeof weekly.remaining_percentage === 'number') remainingWeek = weekly.remaining_percentage;
    else if (typeof weekly.remaining === 'number') remainingWeek = weekly.remaining;
    else if (typeof weekly.used_percentage === 'number') remainingWeek = 100 - weekly.used_percentage;
    else if (typeof weekly.consumed_percentage === 'number') remainingWeek = 100 - weekly.consumed_percentage;

    const resetVal = weekly.resets_at || weekly.reset_at || weekly.reset_time || weekly.resets_after;
    if (resetVal) resetWeekText = formatResetTimeValue(resetVal, 'Đặt lại sau');
  }

  // Fallback đọc trực tiếp tại root object
  if (remaining5h === null) {
    if (typeof data.five_hour_remaining_pct === 'number') remaining5h = data.five_hour_remaining_pct;
    else if (typeof data.five_hour_used_pct === 'number') remaining5h = 100 - data.five_hour_used_pct;
  }
  if (remainingWeek === null) {
    if (typeof data.weekly_remaining_pct === 'number') remainingWeek = data.weekly_remaining_pct;
    else if (typeof data.weekly_used_pct === 'number') remainingWeek = 100 - data.weekly_used_pct;
  }

  if (remaining5h === null && remainingWeek === null) return null;

  return {
    success: true,
    has_5h: remaining5h !== null,
    has_weekly: remainingWeek !== null,
    current_pct: remaining5h !== null ? Math.max(0, Math.min(100, Math.round(remaining5h))) : null,
    current_reset_text: reset5hText,
    weekly_pct: remainingWeek !== null ? Math.max(0, Math.min(100, Math.round(remainingWeek))) : null,
    weekly_reset_text: resetWeekText,
  };
}
