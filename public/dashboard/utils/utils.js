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
    /* [LOCKED: Argon đã gộp vào hạn mức Gemini Models trong Anti IDE v2.8.0]
    const gemini_argon = q.gemini_argon ? {
      ...q.gemini_argon,
      weekly: normalize(q.gemini_argon.weekly, true),
      five_hour: normalize(q.gemini_argon.five_hour, true),
    } : null;
    */
    const live = [rolling_5h, rolling_week, claude_gpt.five_hour, claude_gpt.weekly].filter(Boolean).some(w => Number.isFinite(w.percentage));
    return {
      ...q, source: live ? q.source : 'ide_quota_unavailable', freshness: live ? 'fresh' : 'unknown',
      rolling_5h, rolling_week, claude_gpt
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

    const hours = Math.floor(diff / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);

    if (hours >= 24) {
      const days = Math.floor(hours / 24);
      return `${days}d ${hours % 24}h`;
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

  function updateAllCountdowns(root = document) {
    const targetRoot = (root && typeof root.querySelectorAll === 'function') ? root : (typeof document !== 'undefined' ? document : null);
    if (!targetRoot) return;
    const elements = targetRoot.querySelectorAll('.quota-countdown-live');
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

  const ESCAPE_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, m => ESCAPE_MAP[m]);
  }

  function normalizeProvider(prov) {
    const p = String(prov || '').toLowerCase();
    return p === 'gpt' ? 'openai' : p;
  }

  function findCachedAccount(id) {
    if (!id || !Array.isArray(window.cachedAccounts)) return null;
    const strId = String(id);
    return window.cachedAccounts.find(a => a && String(a.id) === strId) || null;
  }

  // ==========================================
  // fetchAPI — Client-side Response Cache (SWR-like, TTL mặc định 5 phút)
  // ==========================================
  const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;
  const _apiCache = new Map();   // key -> { data, expiresAt }
  const _inFlight = new Map();   // key -> Promise

  function readCache(key) {
    const entry = _apiCache.get(key);
    if (!entry) return undefined;
    if (Date.now() >= entry.expiresAt) { _apiCache.delete(key); return undefined; }
    return entry.data;
  }

  function writeCache(key, data, ttl = DEFAULT_CACHE_TTL_MS) {
    if (_apiCache.size >= 100) {
      const now = Date.now();
      for (const [k, v] of _apiCache) if (now >= v.expiresAt) _apiCache.delete(k);
    }
    _apiCache.set(key, { data, expiresAt: Date.now() + ttl });
  }

  function withAbort(promise, signal) {
    if (!signal) return promise;
    if (signal.aborted) return Promise.reject(signal.reason || new Error('Aborted'));
    return new Promise((resolve, reject) => {
      const onAbort = () => reject(signal.reason || new Error('Aborted'));
      signal.addEventListener('abort', onAbort, { once: true });
      promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
    });
  }

  /**
   * GET JSON có cache. Chỉ cache GET.
   * @param {string} url
   * @param {RequestInit} [options] - fetch options (signal chỉ hủy phía người gọi, không hủy request dùng chung)
   * @param {{ ttl?: number, force?: boolean, cacheKey?: string }} [cacheConfig]
   */
  async function fetchAPI(url, options = {}, { ttl = DEFAULT_CACHE_TTL_MS, force = false, cacheKey } = {}) {
    const method = String(options.method || 'GET').toUpperCase();
    const key = cacheKey || `${method}:${url}`;
    const cacheable = method === 'GET' && ttl > 0;
    const { signal, ...fetchOptions } = options;

    if (cacheable && !force) {
      const hit = readCache(key);
      if (hit !== undefined) return hit;
      if (_inFlight.has(key)) return withAbort(_inFlight.get(key), signal);
    }

    const request = (async () => {
      const res = await fetch(url, cacheable ? fetchOptions : options);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (cacheable) writeCache(key, data, ttl);
      return data;
    })();

    if (cacheable) {
      _inFlight.set(key, request);
      request.catch(() => { }).finally(() => { if (_inFlight.get(key) === request) _inFlight.delete(key); });
    }
    return withAbort(request, cacheable ? signal : null);
  }

  // Xóa cache: không tham số = xóa hết; truyền key chính xác hoặc path prefix theo segment (vd '/api/models', '/api/accounts/abc').
  function invalidateApiCache(target) {
    if (!target) { _apiCache.clear(); return; }
    for (const k of _apiCache.keys()) {
      const path = k.slice(k.indexOf(':') + 1);
      if (k === target || path === target || path.startsWith(target + '/') || path.startsWith(target + '?')) _apiCache.delete(k);
    }
  }

  fetchAPI.has = (key) => readCache(key) !== undefined;
  fetchAPI.get = (key) => readCache(key) ?? null;
  fetchAPI.set = writeCache;

  function isApiAccountMode(acc) {
    return Boolean(acc && (acc.execution_mode ? acc.execution_mode === 'api' : acc.auth_type === 'api_key'));
  }

  window.formatTokenCount = formatTokenCount;
  window.parseLiveResetTime = parseLiveResetTime;
  window.formatResetCountdown = formatResetCountdown;
  window.formatQuotaResetTitle = formatQuotaResetTitle;
  window.updateAllCountdowns = updateAllCountdowns;
  window.escapeHtml = escapeHtml;
  window.normalizeGeminiIdeQuota = normalizeGeminiIdeQuota;
  window.normalizeProvider = normalizeProvider;
  window.findCachedAccount = findCachedAccount;
  window.isApiAccountMode = isApiAccountMode;
  window.fetchAPI = fetchAPI;
  window.invalidateApiCache = invalidateApiCache;

  // Khởi chạy timer đếm ngược tự động 1s/lần
  setInterval(updateAllCountdowns, 1000);
})();
