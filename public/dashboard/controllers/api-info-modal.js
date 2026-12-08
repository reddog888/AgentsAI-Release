/**
 * Agents AI Local — API Gateway Info Modal Controller
 * Điều khiển đóng/mở an toàn, chống Stale Response (Sequence + AbortController),
 * sao chép 1 chạm và hỗ trợ truy cập bàn phím (Keyboard Accessibility).
 */
(() => {
  'use strict';

  const BACKDROP_GUARD_MS = 250;
  const SOURCE_STATIC_MAP = {
    google_ai_studio: ['Google AI Studio', 'is-gemini'],
    openai_direct: ['OpenAI Direct', 'is-openai'],
    custom_proxy: ['Custom Proxy Live', 'is-proxy'],
    newapi: ['NewAPI Live', 'is-proxy'],
    local: ['Local Log', 'is-local']
  };
  let currentAccId = null;
  let currentPage = 1;
  let openedAt = 0;
  let requestSeq = 0;
  let activeFetchCtrl = null;
  let lastLiveStat = null;

  const dlg = () => document.getElementById('api-info-dialog');
  const getAcc = id => (typeof window.findCachedAccount === 'function' ? window.findCachedAccount(id) : ((Array.isArray(window.cachedAccounts) ? window.cachedAccounts.find(a => String(a.id) === String(id)) : null) || null));

  function setStatus(text, isErr = false) {
    const el = document.getElementById('api-info-status');
    if (!el) return;
    if (el.textContent !== text) el.textContent = text;
    el.classList.toggle('is-error', isErr);
  }

  function abortPendingFetch() {
    if (activeFetchCtrl) {
      activeFetchCtrl.abort();
      activeFetchCtrl = null;
    }
  }

  async function loadRequestLogs(accId, page = 1, options = {}) {
    const box = document.getElementById('api-info-logs-container');
    const badge = document.getElementById('api-info-logs-source');
    if (!box || !accId) return;

    const force = typeof options === 'boolean' ? options : Boolean(options?.force);
    const skipSummaryRender = typeof options === 'object' && Boolean(options?.skipSummaryRender);

    abortPendingFetch();
    const ctrl = new AbortController();
    activeFetchCtrl = ctrl;
    const seq = ++requestSeq;
    const targetAccId = accId;

    const url = `/api/accounts/${encodeURIComponent(targetAccId)}/request-logs?page=${page}&limit=20`;
    const cacheKey = `GET:${url}`;
    const hasFreshCache = !force && window.fetchAPI.has(cacheKey);

    const oldWrap = box.querySelector('.api-info-logs-wrap');
    if (oldWrap) {
      if (!hasFreshCache) {
        oldWrap.style.opacity = '0.5';
        oldWrap.style.pointerEvents = 'none';
      }
    } else if (!hasFreshCache) {
      box.innerHTML = '<div class="api-info-logs-loading">Đang tải nhật ký từng lượt gọi...</div>';
    }

    try {
      const data = await window.fetchAPI(url, { cache: 'no-store', signal: ctrl.signal }, { force, cacheKey });

      // Chống ghi đè chéo dữ liệu (Stale Response Guard)
      if (seq !== requestSeq || targetAccId !== currentAccId) return;

      if (data.token_info || data.billing_profile) {
        const cached = getAcc(targetAccId);
        if (cached) {
          cached.quota = cached.quota || {};
          let shouldRerender = false;
          if (data.token_info) {
            cached.quota.token_quota = data.token_info;
            cached.quota.observed_at = Date.now();
            const logItems = Array.isArray(data.items) ? data.items : [];
            let inT = 0, outT = 0, cr = 0, cw = 0;
            for (const it of logItems) { inT += (it.input_tokens || 0); outT += (it.output_tokens || 0); cr += (it.cache_read || 0); cw += (it.cache_write || 0); }
            const reqCount = data.total || logItems.length || cached.quota.billing?.requests || 0;
            const existingBilling = cached.quota.billing || {};
            const hasFullTokens = Number(existingBilling.input_tokens) > 0 && Number(existingBilling.input_tokens) >= inT;
            cached.quota.billing = {
              ...existingBilling,
              cost_usd: data.token_info.used_cny,
              currency: 'CNY',
              group: data.token_info.group,
              cost_known: true,
              requests: reqCount,
              ...(hasFullTokens ? {} : (logItems.length ? { input_tokens: inT, output_tokens: outT, cache_read_tokens: cr, cache_creation_tokens: cw } : {})),
              is_live_gateway: true,
            };
            shouldRerender = true;
            const pool = document.getElementById(`pool-${cached.provider}`) || document.getElementById(`${cached.provider}-pool`);
            const card = pool?.querySelector(`[data-acc-id="${cached.id}"]`);
            if (card && typeof window.patchAccountCardQuota === 'function') {
              window.patchAccountCardQuota(card, cached);
            }
          }
          if (data.billing_profile) {
            const prevGroup = cached.quota.billing_profile?.group;
            const prevRatio = cached.quota.billing_profile?.group_ratio;
            cached.quota.billing_profile = data.billing_profile;
            if (prevGroup !== data.billing_profile.group || prevRatio !== data.billing_profile.group_ratio) {
              shouldRerender = true;
            }
          }
          if (!skipSummaryRender && shouldRerender && page === 1 && currentAccId === targetAccId) {
            renderModal(cached);
          }
        }
      }

      if (page === 1 && data.stat) {
        lastLiveStat = data.stat;
      } else if (page > 1 && !data.stat && lastLiveStat) {
        data.stat = lastLiveStat;
      }

      if (badge) {
        const src = data.source || 'local';
        const isLocal = src.endsWith('_local');
        const gwId = isLocal ? src.slice(0, -6) : src;
        const gw = (window.GATEWAY_CATALOG && typeof window.GATEWAY_CATALOG.getGateway === 'function')
          ? window.GATEWAY_CATALOG.getGateway(gwId)
          : null;

        const [label, cls] = SOURCE_STATIC_MAP[src] || (gw
          ? [`${gw.name.replace(' Gateway', '')} ${isLocal ? 'Log' : 'Live'}`, gw.sourceBadgeClass || `is-${gwId}`]
          : [isLocal ? `${gwId.toUpperCase()} Log` : 'Local Log', isLocal ? `is-${gwId}` : 'is-local']);

        const freshBadge = document.getElementById('api-info-logs-source') || badge;
        if (freshBadge) {
          freshBadge.textContent = label;
          freshBadge.className = `api-info-source-badge ${cls}`;
        }
      }

      if (typeof window.renderRequestLogs === 'function') {
        const freshBox = document.getElementById('api-info-logs-container') || box;
        freshBox.innerHTML = window.renderRequestLogs(data);
        currentPage = typeof data.page === 'number' ? data.page : page;
      }
      return true;
    } catch (err) {
      if (err?.name === 'AbortError' || seq !== requestSeq || targetAccId !== currentAccId) return;
      const freshBox = document.getElementById('api-info-logs-container') || box;
      const errDiv = document.createElement('div');
      errDiv.className = 'api-info-empty-logs';
      errDiv.textContent = `Không thể tải nhật ký: ${err?.message || 'Lỗi mạng'}`;
      freshBox.replaceChildren(errDiv);
      return false;
    } finally {
      if (activeFetchCtrl === ctrl) activeFetchCtrl = null;
      if (seq === requestSeq && targetAccId === currentAccId) {
        const freshBox = document.getElementById('api-info-logs-container') || box;
        const wrap = freshBox?.querySelector('.api-info-logs-wrap');
        if (wrap) {
          wrap.style.opacity = '1';
          wrap.style.pointerEvents = 'auto';
        }
      }
    }
  }

  function renderModal(acc) {
    const target = acc || getAcc(currentAccId);
    if (!target) return;

    const summaryEl = document.getElementById('api-info-summary');
    if (summaryEl && typeof window.renderApiInfoSummary === 'function') {
      const newSummaryHtml = window.renderApiInfoSummary(target, target.quota?.provider_usage);
      if (summaryEl.innerHTML !== newSummaryHtml) {
        summaryEl.innerHTML = newSummaryHtml;
      }
    } else {
      const body = document.getElementById('api-info-body');
      if (body && typeof window.renderApiInfoModalContent === 'function') {
        const existingLogs = document.getElementById('api-info-logs-container');
        const hasLoadedLogs = existingLogs && !existingLogs.querySelector('.api-info-logs-loading');
        const savedHtml = hasLoadedLogs ? existingLogs.innerHTML : null;
        const existingBadge = document.getElementById('api-info-logs-source');
        const savedBadgeText = existingBadge?.textContent;
        const savedBadgeCls = existingBadge?.className;

        body.innerHTML = window.renderApiInfoModalContent(target, target.quota?.provider_usage);

        if (savedHtml) {
          const newLogs = document.getElementById('api-info-logs-container');
          if (newLogs) newLogs.innerHTML = savedHtml;
        }
        if (savedBadgeText && savedBadgeCls) {
          const newBadge = document.getElementById('api-info-logs-source');
          if (newBadge) {
            newBadge.textContent = savedBadgeText;
            newBadge.className = savedBadgeCls;
          }
        }
      }
    }

    const obs = target.quota?.provider_usage;
    const obsAt = obs?.observed_at || target.quota?.observed_at;
    if (obsAt) {
      const isStale = (Date.now() - Number(obsAt)) > 30 * 60 * 1000;
      setStatus(`Dữ liệu quan sát lúc: ${new Date(obsAt).toLocaleString('vi-VN')}${isStale ? ' (Dữ liệu cũ — bấm Cập nhật ngay)' : ''}`);
    } else {
      setStatus('Dữ liệu đo lường thời gian thực (Cửa sổ trượt 5h & Tuần · Local Gateway Events)');
    }
  }

  function openApiInfoModal(acc) {
    if (!acc?.id) return;
    abortPendingFetch();
    requestSeq++;
    currentAccId = acc.id;
    currentPage = 1;
    lastLiveStat = null;
    const modal = dlg();
    if (!modal) return;

    renderModal(acc);
    loadRequestLogs(acc.id, 1);
    openedAt = Date.now();
    if (!modal.open) modal.showModal();
  }

  function closeApiInfoModal() {
    abortPendingFetch();
    requestSeq++;
    currentAccId = null;
    currentPage = 1;
    lastLiveStat = null;
    const modal = dlg();
    if (modal?.open) modal.close();
  }

  async function handleRefreshLive() {
    const acc = getAcc(currentAccId);
    const btn = document.querySelector('[data-action="api-info-refresh"]');
    if (!acc || !btn || btn.disabled) return;

    const targetAccId = currentAccId;
    btn.classList.add('is-spinning');
    btn.disabled = true;
    setStatus('Đang truy vấn số liệu & nhật ký từ Gateway...');

    try {
      if (typeof window.reloadAccountQuota !== 'function') {
        setStatus('Tính năng cập nhật Quota chưa sẵn sàng.', true);
        return;
      }
      window.invalidateApiCache(`/api/accounts/${encodeURIComponent(targetAccId)}`);
      // Nạp song song đồng thời Quota thẻ và Request Logs từ Gateway (Tăng tốc tối đa)
      const [res, logsOk] = await Promise.all([
        window.reloadAccountQuota(acc, null, { silent: true }),
        loadRequestLogs(targetAccId, 1, { force: true, skipSummaryRender: true })
      ]);
      if (!currentAccId || currentAccId !== targetAccId) return;
      if (res && res.ok === false) {
        setStatus(res.skipped ? 'Đang có lượt tải khác; thử lại sau.' : `Lỗi cập nhật: ${res.error || 'Không thể lấy quota'}`, true);
        return;
      }
      renderModal();
      if (logsOk === false) {
        setStatus('Đã cập nhật hạn mức, nhưng không thể tải nhật ký.', true);
      } else {
        setStatus(`Cập nhật thành công lúc: ${new Date().toLocaleTimeString('vi-VN')}`);
      }
    } catch (err) {
      if (!currentAccId || currentAccId !== targetAccId) return;
      setStatus(`Lỗi cập nhật: ${err?.message || 'Thất bại'}`, true);
    } finally {
      if (!currentAccId || currentAccId === targetAccId) {
        btn.classList.remove('is-spinning');
        btn.disabled = false;
      }
    }
  }

  function toggleLogDetail(modal, logRow) {
    const idx = logRow.dataset.logIdx;
    const detailRow = modal.querySelector(`.log-detail-row[data-detail-idx="${idx}"]`);
    if (!detailRow) return;
    const isOpen = detailRow.classList.toggle('is-open');
    logRow.classList.toggle('is-expanded', isOpen);
    logRow.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }

  function handleCopyBtn(copyBtn) {
    const text = copyBtn.dataset.copy;
    const originalHtml = copyBtn.innerHTML;
    const finish = (label, isOk) => {
      copyBtn.textContent = label;
      if (isOk) copyBtn.classList.add('is-copied');
      setTimeout(() => {
        copyBtn.innerHTML = originalHtml;
        copyBtn.classList.remove('is-copied');
      }, 1200);
    };
    if (!text || !navigator.clipboard?.writeText) {
      finish('✕ Lỗi chép', false);
      return;
    }
    navigator.clipboard.writeText(text).then(() => finish('✓ Đã chép', true)).catch(() => finish('✕ Lỗi chép', false));
  }

  document.addEventListener('DOMContentLoaded', () => {
    const modal = dlg();
    if (!modal) return;

    modal.addEventListener('close', () => {
      requestSeq++;
      abortPendingFetch();
      currentAccId = null;
      currentPage = 1;
      lastLiveStat = null;
    });

    modal.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (btn) {
        const act = btn.dataset.action;
        if (act === 'api-info-close') return closeApiInfoModal();
        if (act === 'api-info-refresh') return handleRefreshLive();
        if (act === 'log-prev' && currentPage > 1) return loadRequestLogs(currentAccId, currentPage - 1);
        if (act === 'log-next') return loadRequestLogs(currentAccId, currentPage + 1);
      }

      const copyBtn = e.target.closest('[data-copy]');
      if (copyBtn) {
        e.stopPropagation();
        return handleCopyBtn(copyBtn);
      }

      const logRow = e.target.closest('.log-row.has-detail');
      if (logRow) return toggleLogDetail(modal, logRow);

      if (e.target === modal && Date.now() - openedAt >= BACKDROP_GUARD_MS) closeApiInfoModal();
    });

    modal.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const logRow = e.target.closest('.log-row.has-detail');
      if (!logRow) return;
      e.preventDefault();
      toggleLogDetail(modal, logRow);
    });
  });

  window.openApiInfoModal = openApiInfoModal;
  window.closeApiInfoModal = closeApiInfoModal;
})();
