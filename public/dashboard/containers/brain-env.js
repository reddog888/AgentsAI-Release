/**
 * Agents AI Local — Brain & IDE Environment Cockpit Container
 * Hiển thị trạng thái kết nối Anti App, Antigravity IDE, Language Server Hubs, Tài khoản & Quota IDE Live.
 */
(() => {
  'use strict';

  const escapeHtml = window.escapeHtml || (s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m])));
  const find = id => window.findInView?.('brain', '#' + id) || document.getElementById(id);
  const envSignatures = new WeakMap();
  const metaSignatures = new WeakMap();

  function hasQuotaMetric(win) {
    if (!win || win.is_snapshot === true) return false;
    const rawPct = win.remaining_percentage ?? win.percentage;
    return rawPct !== null && rawPct !== undefined && rawPct !== '' && Number.isFinite(Number(rawPct));
  }

  function fmtQuotaCell(win) {
    if (!hasQuotaMetric(win)) {
      return '<span class="text-muted">N/A</span>';
    }
    const pct = Math.min(100, Math.max(0, Number(win.remaining_percentage ?? win.percentage)));
    const cls = pct <= 10 ? 'quota-low' : pct <= 40 ? 'quota-mid' : 'quota-ok';
    const reset = win.reset_text && win.reset_text !== 'N/A' ? ` • ${escapeHtml(win.reset_text)}` : '';
    return `<span class="mono ${cls}">${pct}%${reset}</span>`;
  }

  function renderBrainSummaryMeta(summaryMeta) {
    if (!summaryMeta) return;
    const sourceBadge = find('brain-source-badge');
    const counters = find('brain-summary-counters');
    const isSqlite = summaryMeta.source === 'conversation_summaries.db' || summaryMeta.summaries_db_available === true;
    const sourceText = isSqlite ? 'SQLite Summaries DB' : 'Brain Folder Index';

    if (sourceBadge && sourceBadge.textContent !== sourceText) {
      sourceBadge.textContent = sourceText;
    }

    const c = summaryMeta.counts;
    if (counters && c) {
      const sig = `${c.total || 0}|${c.running || 0}|${c.subagents || 0}`;
      if (metaSignatures.get(counters) === sig && counters.innerHTML !== '') return;
      counters.innerHTML = `
        <span class="brain-counter-chip">Tổng: <strong>${Number(c.total || 0).toLocaleString()}</strong></span>
        <span class="brain-counter-chip">Đang chạy: <strong>${Number(c.running || 0).toLocaleString()}</strong></span>
        <span class="brain-counter-chip">Subagents: <strong>${Number(c.subagents || 0).toLocaleString()}</strong></span>
      `;
      metaSignatures.set(counters, sig);
    } else if (counters && counters.innerHTML !== '') {
      counters.innerHTML = '';
      metaSignatures.delete(counters);
    }
  }

  function renderBrainEnvironment(env) {
    const grid = find('brain-env-grid');
    if (!grid || !env) return;

    const badge = find('brain-env-badge');
    const hubs = Array.isArray(env.hubs) ? env.hubs : [];
    const antiAppRunning = Boolean(env.anti_app?.running);
    const antiIdeRunning = Boolean(env.anti_ide?.running);
    const connected = Boolean(env.connected && hubs.length > 0);

    if (badge) {
      let badgeClass = 'badge badge-warning';
      let badgeText = 'OFFLINE';
      if (connected && antiIdeRunning && antiAppRunning) {
        badgeClass = 'badge badge-success';
        badgeText = 'ANTI & IDE LIVE';
      } else if (connected || antiIdeRunning || antiAppRunning) {
        badgeClass = 'badge badge-success';
        badgeText = connected ? `LIVE (${hubs.length} HUB)` : 'RUNNING';
      }
      if (badge.className !== badgeClass) badge.className = badgeClass;
      if (badge.textContent !== badgeText) badge.textContent = badgeText;
    }

    const storage = env.storage || {};
    renderBrainSummaryMeta({
      summaries_db_available: Boolean(storage.summaries_db_available),
      source: storage.data_source,
      counts: storage.counts,
    });

    const quota = env.ide_quota || {};
    const signature = JSON.stringify([
      connected, antiAppRunning, antiIdeRunning,
      env.anti_app?.pids?.[0], env.anti_ide?.pids?.[0],
      env.host_kind, env.ls_version, env.active_email, env.active_name, env.plan_name,
      storage.data_source, hubs.length,
      hubs.slice(0, 4).map(h => [h.workspace, h.httpPort, h.httpsPort, h.csrfMasked]),
      quota.source, quota.freshness, quota.refresh_error, quota.email, quota.name, quota.plan_name, quota.tier,
      quota.rolling_5h?.remaining_percentage ?? quota.rolling_5h?.percentage, quota.rolling_5h?.reset_text, quota.rolling_5h?.is_snapshot,
      quota.rolling_week?.remaining_percentage ?? quota.rolling_week?.percentage, quota.rolling_week?.reset_text, quota.rolling_week?.is_snapshot,
      quota.claude_gpt?.five_hour?.remaining_percentage ?? quota.claude_gpt?.five_hour?.percentage, quota.claude_gpt?.five_hour?.reset_text, quota.claude_gpt?.five_hour?.is_snapshot,
      quota.claude_gpt?.weekly?.remaining_percentage ?? quota.claude_gpt?.weekly?.percentage, quota.claude_gpt?.weekly?.reset_text, quota.claude_gpt?.weekly?.is_snapshot,
      /* [LOCKED: Argon đã gộp vào hạn mức chính]
      quota.gemini_argon?.five_hour?.remaining_percentage ?? quota.gemini_argon?.five_hour?.percentage, quota.gemini_argon?.five_hour?.is_snapshot,
      quota.gemini_argon?.weekly?.remaining_percentage ?? quota.gemini_argon?.weekly?.percentage, quota.gemini_argon?.weekly?.reset_text,
      */
    ]);
    if (envSignatures.get(grid) === signature && grid.innerHTML !== '') return;

    const quotaSource = quota.source || 'unavailable';
    const isLiveQuota = quotaSource === 'live_language_server' || quotaSource === 'live_google_api';

    const hubsHtml = hubs.length > 0
      ? hubs.slice(0, 4).map(h => `
          <div class="brain-hub-row">
            <span class="brain-hub-ws" title="${escapeHtml(h.workspace)}">${escapeHtml(h.workspace || 'Workspace')}</span>
            <span class="mono brain-hub-port">:${escapeHtml(h.httpPort)}${h.httpsPort ? ` / :${escapeHtml(h.httpsPort)}` : ''}</span>
            <span class="mono brain-hub-csrf" title="CSRF Token đã xác thực">${escapeHtml(h.csrfMasked || 'CSRF OK')}</span>
          </div>
        `).join('') + (hubs.length > 4 ? `<div class="brain-hubs-more mono">+${hubs.length - 4} hub khác đang chạy</div>` : '')
      : '<div class="text-muted mono" style="font-size: 0.72rem;">Chưa phát hiện Language Server Hub đang chạy.</div>';

    const emailText = env.active_email || quota.email || 'Chưa đăng nhập';
    const planText = env.plan_name || quota.plan_name || (quota.tier ? String(quota.tier).toUpperCase() : 'N/A');
    const nameText = env.active_name || quota.name || '';
    const lsVer = env.ls_version ? `v${env.ls_version}` : 'N/A';

    grid.innerHTML = `
      <div class="brain-env-tile">
        <div class="brain-tile-head">
          <span class="stat-label">Tiến Trình Anti & IDE</span>
          <span class="badge ${connected ? 'badge-success' : 'badge-warning'}">${escapeHtml(lsVer)}</span>
        </div>
        <div class="brain-tile-rows">
          <div class="brain-kv">
            <span class="brain-k">Antigravity IDE</span>
            <span class="mono brain-v ${antiIdeRunning ? 'is-online' : 'is-offline'}">
              ${antiIdeRunning ? `ONLINE (${escapeHtml(env.anti_ide.pids?.[0] || 'PID')})` : 'OFFLINE'}
            </span>
          </div>
          <div class="brain-kv">
            <span class="brain-k">Antigravity App</span>
            <span class="mono brain-v ${antiAppRunning ? 'is-online' : 'is-offline'}">
              ${antiAppRunning ? `ONLINE (${escapeHtml(env.anti_app.pids?.[0] || 'PID')})` : 'OFFLINE'}
            </span>
          </div>
          <div class="brain-kv">
            <span class="brain-k">LS Hubs Hoạt Động</span>
            <span class="mono brain-v">${hubs.length} workspace hub(s)</span>
          </div>
        </div>
      </div>

      <div class="brain-env-tile">
        <div class="brain-tile-head">
          <span class="stat-label">Cổng Kết Nối & CSRF</span>
          <span class="badge badge-info">${escapeHtml(env.host_kind || 'offline')}</span>
        </div>
        <div class="brain-hubs-list">
          ${hubsHtml}
        </div>
      </div>

      <div class="brain-env-tile">
        <div class="brain-tile-head">
          <span class="stat-label">Tài Khoản & Kho Phiên</span>
          <span class="badge badge-purple">${escapeHtml(planText)}</span>
        </div>
        <div class="brain-tile-rows">
          <div class="brain-kv">
            <span class="brain-k">Email IDE</span>
            <span class="mono brain-v brain-email-val" title="${escapeHtml(emailText)}">${escapeHtml(emailText)}</span>
          </div>
          <div class="brain-kv">
            <span class="brain-k">Hồ sơ</span>
            <span class="brain-v">${escapeHtml(nameText || 'Standard Profile')}</span>
          </div>
          <div class="brain-kv">
            <span class="brain-k">Nguồn Danh Mục</span>
            <span class="mono brain-v">${escapeHtml(storage.data_source || 'brain_index')}</span>
          </div>
        </div>
      </div>

      <div class="brain-env-tile">
        <div class="brain-tile-head">
          <span class="stat-label">IDE Live Quota</span>
          <span class="badge ${isLiveQuota ? 'badge-success' : 'badge-warning'}">${isLiveQuota ? 'LIVE LS' : 'UNKNOWN'}</span>
        </div>
        <div class="brain-tile-rows">
          <div class="brain-kv">
            <span class="brain-k">Gemini (5h / Tuần)</span>
            <span class="brain-v">${fmtQuotaCell(quota.rolling_5h)} / ${fmtQuotaCell(quota.rolling_week)}</span>
          </div>
          ${(hasQuotaMetric(quota.claude_gpt?.five_hour) || hasQuotaMetric(quota.claude_gpt?.weekly)) ? `<div class="brain-kv">
            <span class="brain-k">Claude/GPT (5h / Tuần)</span>
            <span class="brain-v">${fmtQuotaCell(quota.claude_gpt?.five_hour)} / ${fmtQuotaCell(quota.claude_gpt?.weekly)}</span>
          </div>` : ''}
          <!-- [LOCKED: Argon đã gộp vào hạn mức Gemini Models trong Anti IDE v2.8.0]
          <div class="brain-kv">
            <span class="brain-k">Gemini 4 Argon</span>
            <span class="brain-v">${quota.gemini_argon?.five_hour ? `${fmtQuotaCell(quota.gemini_argon.five_hour)} / ` : ''}${fmtQuotaCell(quota.gemini_argon?.weekly)}</span>
          </div>
          -->
        </div>
      </div>
    `;
    envSignatures.set(grid, signature);
  }

  window.renderBrainEnvironment = renderBrainEnvironment;
  window.renderBrainSummaryMeta = renderBrainSummaryMeta;
})();
