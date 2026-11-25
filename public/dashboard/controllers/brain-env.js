/**
 * Agents AI Local — Brain Environment & Filter Controller
 * Quản lý nạp trạng thái Anti App / Anti IDE / Quota Live và bộ lọc nhanh danh sách phiên Brain.
 */
(() => {
  'use strict';

  let envRequest;
  let envGeneration = 0;
  let envFetchedAt = 0;
  let envSnapshot = null;
  const ENV_CLIENT_TTL_MS = 3000;

  window.__brainFilter = window.__brainFilter || { mode: 'all', query: '' };
  const find = id => window.findInView?.('brain', '#' + id) || document.getElementById(id);

  function fetchBrainEnvironment({ force = false } = {}) {
    if (!force && envSnapshot && (Date.now() - envFetchedAt) < ENV_CLIENT_TTL_MS) {
      window.renderBrainEnvironment?.(envSnapshot);
      return Promise.resolve(envSnapshot);
    }
    if (envRequest && !force) return envRequest.promise;
    envRequest?.abort.abort();
    const generation = ++envGeneration;
    const abort = new AbortController();
    const refreshBtn = find('brain-env-refresh');
    if (refreshBtn) refreshBtn.disabled = true;

    const deadline = setTimeout(() => abort.abort(), 10000);
    const url = `/api/dashboard/brain/environment${force ? '?force=true' : ''}`;

    const promise = Promise.resolve().then(async () => {
      try {
        if (generation !== envGeneration) return;
        const res = await fetch(url, { cache: 'no-store', signal: abort.signal });
        if (!res.ok) throw new Error('Environment unavailable');
        const data = await res.json();
        if (generation !== envGeneration) return;
        envSnapshot = data;
        envFetchedAt = Date.now();
        window.renderBrainEnvironment?.(data);
        return data;
      } catch (err) {
        if (generation !== envGeneration || err?.name === 'AbortError') return;
        const badge = find('brain-env-badge');
        if (badge) {
          badge.className = 'badge badge-warning';
          badge.textContent = 'CHƯA KẾT NỐI';
        }
        const grid = find('brain-env-grid');
        if (grid) {
          grid.innerHTML = '<div class="loading-box">Không đọc được trạng thái Anti & IDE. Hãy bấm Làm mới IDE & Quota để thử lại.</div>';
        }
      } finally {
        clearTimeout(deadline);
        if (generation === envGeneration) {
          envRequest = undefined;
          const btn = find('brain-env-refresh');
          if (btn) btn.disabled = false;
        }
      }
    });

    envRequest = { abort, promise };
    return promise;
  }

  document.addEventListener('click', event => {
    const envBtn = event.target.closest?.('[data-action="brain-env-refresh"]');
    if (envBtn && !envBtn.disabled) {
      void fetchBrainEnvironment({ force: true });
      return;
    }

    const pill = event.target.closest?.('[data-brain-filter]');
    if (pill) {
      const mode = pill.dataset.brainFilter || 'all';
      window.__brainFilter.mode = mode;
      const group = pill.closest('.brain-filter-group');
      if (group) {
        group.querySelectorAll('[data-brain-filter]').forEach(el => {
          el.classList.toggle('active', el === pill);
        });
      }
      if (Array.isArray(window.__lastBrainConversations)) {
        window.renderBrainList?.(window.__lastBrainConversations);
      }
    }
  });

  let searchRaf = 0;
  document.addEventListener('input', event => {
    if (event.target?.id !== 'brain-filter-search') return;
    window.__brainFilter.query = event.target.value || '';
    const paint = () => {
      searchRaf = 0;
      if (Array.isArray(window.__lastBrainConversations)) {
        window.renderBrainList?.(window.__lastBrainConversations);
      }
    };
    if (typeof requestAnimationFrame === 'function') {
      if (searchRaf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(searchRaf);
      searchRaf = requestAnimationFrame(paint);
    } else {
      paint();
    }
  });

  window.fetchBrainEnvironment = fetchBrainEnvironment;
})();

