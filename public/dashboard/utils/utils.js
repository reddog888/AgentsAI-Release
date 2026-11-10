/**
 * Agents AI Local — Pure Utilities & Formatters
 */
(() => {
  'use strict';

  /**
   * Cửa sổ Gemini IDE chỉ hiển thị khi có quan sát Live mới của đúng email.
   * Hàng rào UI độc lập cho DTO cũ: live_google_api/fresh chưa đủ; hai thanh
   * Gemini cần provenance gRPC consumer đã kiểm chứng. Không áp điều kiện này
   * lên Claude/GPT REST hợp lệ, không dùng số Snapshot/countdown để bù N/A.
   * @param {object|null} quota - DTO quota trả từ server.
   * @param {string} [expectedEmail] - Email trên thẻ tài khoản, nếu có.
   * @returns {object} Bản sao DTO; cửa sổ cũ/thiếu bằng chứng trở thành N/A.
   */
  function normalizeGeminiIdeQuota(quota, expectedEmail) {
    const q = quota || {};
    const identityOk = !expectedEmail || String(q.email || '').trim().toLowerCase() === expectedEmail.trim().toLowerCase();
    const sourceOk = identityOk && !q.refresh_error && (!q.auth_state || q.auth_state === 'valid')
      && ['live_language_server', 'live_google_api'].includes(q.source);
    const normalize = (value, gemini = false) => {
      const age = Date.now() - Number(value?.observed_at);
      return sourceOk && value?.freshness === 'fresh' && value.is_snapshot !== true
        && value.source === q.source && Number.isFinite(age) && age >= 0 && age < (30 * 60 * 1000)
        && (!gemini || q.source === 'live_language_server' || (value.verified === true &&
          value.transport === 'grpc' && value.endpoint === 'daily-cloudcode-pa.googleapis.com'))
        ? value : { percentage: null, reset_time: null, reset_text: 'N/A', freshness: 'unknown' };
    };
    const rolling_5h = normalize(q.rolling_5h, true), rolling_week = normalize(q.rolling_week, true);
    const claude_gpt = { ...q.claude_gpt, five_hour: normalize(q.claude_gpt?.five_hour), weekly: normalize(q.claude_gpt?.weekly) };
    const gemini_argon = q.gemini_argon ? {
      ...q.gemini_argon,
      weekly: normalize(q.gemini_argon.weekly, true),
      five_hour: normalize(q.gemini_argon.five_hour, true),
    } : null;
    const live = [rolling_5h, rolling_week, claude_gpt.five_hour, claude_gpt.weekly,
      gemini_argon?.weekly, gemini_argon?.five_hour].filter(Boolean).some(w => Number.isFinite(w.percentage));
    return {
      ...q, source: live ? q.source : 'ide_quota_unavailable', freshness: live ? 'fresh' : 'unknown',
      rolling_5h, rolling_week, claude_gpt, ...(gemini_argon ? { gemini_argon } : {})
    };
  }

  function formatTokenCount(num) {
    if (!num || num <= 0) return '0';
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'k';
    return num.toString();
  }

  function parseLiveResetTime(timeStr) {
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

  function formatResetCountdown(targetTime) {
    if (!targetTime) return '';
    const now = Date.now();
    const target = typeof targetTime === 'string' ? new Date(targetTime).getTime() : Number(targetTime);
    if (!target || isNaN(target)) return '';

    const diff = target - now;
    if (diff <= 0) return 'Đã reset';

    const days = Math.floor(diff / (24 * 3600000));
    const hours = Math.floor((diff % (24 * 3600000)) / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);

    if (days > 0) {
      return `${days}d ${hours}h`;
    }
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
  }

  /** Tooltip from a provider reset timestamp; elapsed time is not proof of replenishment. */
  function formatQuotaResetTitle(quotaWindow) {
    const target = quotaWindow?.reset_time;
    const timestamp = typeof target === 'number' ? target : (target ? new Date(target).getTime() : NaN);
    if (Number.isFinite(timestamp) && timestamp > 0) {
      return timestamp <= Date.now()
        ? 'Đã tới mốc reset — bấm Tải lại để cập nhật quota'
        : `Reset sau: ${formatResetCountdown(timestamp)}`;
    }
    const text = quotaWindow?.reset_text;
    if (!text || ['N/A', '5h', 'Tuần'].includes(text)) return 'Chưa có thời điểm reset';
    return /đã.*reset/i.test(text)
      ? 'Đã tới mốc reset — bấm Tải lại để cập nhật quota'
      : `Reset sau: ${text}`;
  }

  function updateAllCountdowns() {
    const elements = document.querySelectorAll('.quota-countdown-live');
    if (!elements.length) return;

    const now = Date.now();
    elements.forEach((el) => {
      const rawTarget = el.dataset.target;
      if (!rawTarget) return;

      let target = /^\d{12,14}$/.test(rawTarget) ? parseInt(rawTarget, 10) : new Date(rawTarget).getTime();
      if (!target || isNaN(target)) return;

      const diff = target - now;
      if (diff <= 0) {
        // API expiry is only a clock milestone, not evidence of replenishment.
        const expiredText = el.dataset.expiredText || 'Đã reset';
        if (el.textContent !== expiredText) {
          el.textContent = expiredText;
          el.classList.add('is-ready');
        }
        return;
      }

      const days = Math.floor(diff / (24 * 3600000));
      const h = Math.floor((diff % (24 * 3600000)) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);

      let newText = '';
      if (days > 0) {
        newText = `${days}d ${h}h`;
      } else if (h > 0) {
        newText = `${h}h ${m}m`;
      } else {
        newText = `${m}m ${s}s`;
      }

      if (el.textContent !== newText) {
        el.textContent = newText;
      }
    });
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
    }[m]));
  }

  window.formatTokenCount = formatTokenCount;
  window.parseLiveResetTime = parseLiveResetTime;
  window.formatResetCountdown = formatResetCountdown;
  window.formatQuotaResetTitle = formatQuotaResetTitle;
  window.updateAllCountdowns = updateAllCountdowns;
  window.escapeHtml = escapeHtml;
  window.normalizeGeminiIdeQuota = normalizeGeminiIdeQuota;

  // Khởi chạy timer đếm ngược tự động 1s/lần
  setInterval(updateAllCountdowns, 1000);
})();
