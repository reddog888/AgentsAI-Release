/**
 * Agents AI Local — API Gateway Info Modal Container
 * Chịu trách nhiệm render thống nhất 100% giao diện & Request Log cho cả 3 AI (OpenAI, Claude, Gemini)
 * và các Gateway (Xpiki, Mwapi, Google AI Studio, Direct API).
 */
(() => {
  'use strict';

  const cat = window.GATEWAY_CATALOG;
  const esc = window.escapeHtml || (s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m])));
  const fmtNum = n => typeof n === 'number' && Number.isFinite(n) ? n.toLocaleString('vi-VN') : '0';
  const curSymbol = cur => cat?.currencySymbol(cur) || '$';
  const fmtMoney = (val, cur = 'USD', dec) => cat?.formatMoney(val, cur, { decimals: dec, prefix: true, fixed: true }) ?? (Number.isFinite(val) ? `${curSymbol(cur)}${val.toFixed(dec ?? 2)}` : 'Chưa rõ');
  const fmtUsd = (val, dec = 2) => fmtMoney(val, 'USD', dec);
  const fmtCredit = (n, dec = 4) => (typeof n === 'number' && Number.isFinite(n)) ? n.toLocaleString('vi-VN', { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: dec }) : '0';
  const fmtXpikiRawCredit = (n, dec = 4) => (typeof n === 'number' && Number.isFinite(n)) ? fmtCredit(n / 10000, dec) : '0';

  function fmtTime(val) {
    if (!val) return 'N/A';
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }

  const fmtDuration = ms => (typeof ms === 'number' && Number.isFinite(ms) && ms >= 0) ? `${ms.toLocaleString('vi-VN')} ms` : 'N/A';
  const getGatewayInfo = id => cat?.getGateway(id) || null;
  const resolveGatewayHost = (baseUrl, provider = '') => cat?.resolveGateway(baseUrl, provider) ?? null;
  const renderRateLimitsSection = rows => rows
    ? `<div class="api-info-section"><div class="api-info-sec-title">Hạn Mức Tốc Độ & Cửa Sổ (Rate Limits)</div><table class="api-info-tbl"><thead><tr><th>Cửa sổ</th><th>Đã dùng</th><th>Hạn mức</th><th>Còn lại</th><th>Tiến trình</th><th>Reset</th></tr></thead><tbody>${rows}</tbody></table></div>` : '';

  const box = (lbl, valHtml, subHtml = '', extraHtml = '') =>
    `<div class="api-info-box"><span class="api-info-lbl">${esc(lbl)}</span><span class="api-info-val mono">${valHtml}</span>${subHtml ? `<span class="api-info-sub">${subHtml}</span>` : ''}${extraHtml}</div>`;

  const progressBar = (pct, pctText, acc) => {
    const cls = typeof window.getTierClass === 'function'
      ? window.getTierClass({ pct, status: acc?.status, tier: acc?.tier, provider: acc?.provider, isRemaining: true }).fill
      : (pct <= 10 ? 'quota-fill-critical' : (pct <= 25 ? 'quota-fill-warning' : 'quota-fill-safe'));
    return `<div class="api-info-track" title="Còn lại ${esc(pctText)}"><div class="api-info-bar ${cls}" style="width:${pct}%"></div></div>`;
  };

  const renderDailyBlock = (title, tok, extraHtml) => {
    const cr = tok.cache_read_tokens || 0, cw = tok.cache_creation_tokens || 0;
    const cacheStr = (cr || cw) ? ` • 🗑 Đọc: ${fmtNum(cr)} • 📝 Ghi: ${fmtNum(cw)}` : '';
    return `<div class="api-info-section"><div class="api-info-sec-title">${esc(title)}</div><div class="api-info-daily"><div>Token: <strong class="mono">${fmtNum(tok.total_tokens)}</strong> (Vào: ${fmtNum(tok.input_tokens)} • Ra: ${fmtNum(tok.output_tokens)}${cacheStr})</div><div>Requests: <strong class="mono">${fmtNum(tok.requests)}</strong>${extraHtml}</div></div></div>`;
  };

  const renderRollingLimitRow = (label, rolling, acc) => {
    const usedReq = rolling?.requests || 0, capReq = rolling?.cap_requests || 0;
    const usedTokens = rolling?.tokens || 0, capTokens = rolling?.cap_tokens || 0;
    const remReq = Math.max(0, capReq - usedReq);
    const remPct = Math.max(0, 100 - (typeof rolling?.percentage === 'number' ? Math.max(0, Math.min(100, rolling.percentage)) : 0));
    const pctText = `${remPct.toFixed(1)}%`;
    return `<tr><td><strong>${esc(label)}</strong></td><td class="mono">${fmtNum(usedReq)} req <span class="text-muted">(${fmtNum(usedTokens)} tok)</span></td><td class="mono">${fmtNum(capReq)} req <span class="text-muted">(${fmtNum(capTokens)} tok)</span></td><td class="mono">${fmtNum(remReq)} req</td><td>${progressBar(remPct, pctText, acc)}<span class="api-info-pct mono">${pctText}</span></td><td class="mono">${esc(rolling?.reset_text || 'Trượt')}</td></tr>`;
  };

  const renderPlanLimitRow = (acc, costText) => `<tr><td><strong>Gói Cước</strong></td><td class="mono">${costText}</td><td class="mono">${esc(acc.plan_name || acc.detected_tier || 'Pay-As-You-Go')}</td><td class="mono text-safe">Không giới hạn</td><td>${progressBar(100, '100%', acc)}<span class="api-info-pct mono">100%</span></td><td class="mono">Gateway</td></tr>`;

  function renderGatewayBody(acc, obs, gateway) {
    const gwInfo = getGatewayInfo(gateway);
    if (obs && (gwInfo?.normalizer === 'mwapi' || gateway === 'mwapi' || gateway === 'uuapi')) {
      const limits = Array.isArray(obs.limits) ? obs.limits : [];
      const limitRows = limits.map(lim => {
        const pct = typeof lim.remaining_pct === 'number' ? Math.max(0, Math.min(100, lim.remaining_pct)) : 0;
        const pctText = typeof lim.remaining_pct === 'number' ? `${lim.remaining_pct.toFixed(1)}%` : 'Chưa rõ';
        const reset = lim.reset_at ? new Date(lim.reset_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : 'Không';
        return `<tr><td><strong>${esc(lim.label || lim.window)}</strong></td><td class="mono">${fmtUsd(lim.used_usd)}</td><td class="mono">${fmtUsd(lim.limit_usd)}</td><td class="mono">${fmtUsd(lim.remaining_usd)}</td><td>${progressBar(pct, pctText, acc)}<span class="api-info-pct mono">${pctText}</span></td><td class="mono">${esc(reset)}</td></tr>`;
      }).join('');
      const t = obs.today;
      return `<div class="api-info-stats">${box('Chi Phí Thực Tế', `<span class="text-safe">${fmtUsd(obs.cost_usd, 4)}</span>`, `Gốc: ${fmtUsd(obs.base_cost_usd, 4)} • ${esc(obs.cost_basis || 'actual_cost')}`)}${box('Tổng Token', fmtNum(obs.total_tokens), `Vào: ${fmtNum(obs.input_tokens)} • Ra: ${fmtNum(obs.output_tokens)}`)}${box('Bộ Nhớ Đệm Cache', `<span class="text-accent mono">🗑 ${fmtNum(obs.cache_read_tokens || 0)}</span>`, `Ghi mới: <strong class="text-amber">📝 ${fmtNum(obs.cache_creation_tokens || 0)}</strong>`)}${box('Lượt Gọi (Requests)', `<span class="text-cyan">${fmtNum(obs.requests)}</span>`, 'Toàn thời gian tài khoản')}</div>${t && (t.requests > 0 || t.total_tokens > 0) ? renderDailyBlock('Thống Kê Hôm Nay (Today)', t, ` • Chi phí: <strong class="mono text-safe">${fmtUsd(t.cost_usd, 4)}</strong>`) : ''}${renderRateLimitsSection(limitRows)}`;
    }

    if (obs && gateway === 'xpiki') {
      const q = obs.credit_quota || {};
      const hasLimit = typeof q.limit === 'number' && q.limit > 0;
      const pct = typeof q.remaining_pct === 'number' ? Math.max(0, Math.min(100, q.remaining_pct)) : 0;
      const pctText = typeof q.remaining_pct === 'number' ? `${q.remaining_pct.toFixed(2)}%` : 'Chưa rõ';
      const d = obs.daily_usage || {};
      const xpikiLimitRows = hasLimit
        ? `<tr><td><strong>Credit Quota</strong></td><td class="mono">${fmtXpikiRawCredit(q.used)}</td><td class="mono">${fmtXpikiRawCredit(q.limit)}</td><td class="mono">${fmtXpikiRawCredit(q.remaining)}</td><td>${progressBar(pct, pctText, acc)}<span class="api-info-pct mono">${pctText}</span></td><td class="mono">Gói Credit</td></tr>` : '';
      return `<div class="api-info-stats">${box('Credit Quota', `<span class="text-amber">${hasLimit ? `${fmtXpikiRawCredit(q.used)} / ${fmtXpikiRawCredit(q.limit)} Credits` : 'Không giới hạn'}</span>`, hasLimit ? `Còn lại: ${fmtXpikiRawCredit(q.remaining)} Credits (${pctText})` : 'Chưa thiết lập', hasLimit ? `<div class="mt-xs">${progressBar(pct, pctText, acc)}</div>` : '')}${box('Tổng Token', fmtNum(obs.total_tokens), `Vào: ${fmtNum(obs.input_tokens)} • Ra: ${fmtNum(obs.output_tokens)}`)}${box('Bộ Nhớ Đệm Cache', `<span class="text-accent mono">🗑 ${fmtNum(obs.cache_read_tokens || 0)}</span>`, `Ghi mới: <strong class="text-amber">📝 ${fmtNum(obs.cache_creation_tokens || 0)}</strong>`)}${box('Lượt Gọi (Requests)', `<span class="text-cyan">${fmtNum(obs.requests)}</span>`, `Credits hôm nay: ${fmtXpikiRawCredit(obs.credits_used_today || 0)} Credits`)}</div>${d.day ? renderDailyBlock(`Thống Kê Hôm Nay (${d.day})`, d, ` • Credits trừ: <strong class="mono text-amber">${fmtXpikiRawCredit(obs.credits_used_today || 0)} Credits</strong>`) : ''}${renderRateLimitsSection(xpikiLimitRows)}`;
    }

    const billing = acc.quota?.billing || {};
    const profile = acc.quota?.billing_profile || null;
    const tokenInfo = acc.quota?.token_quota || null;
    const cur = String(billing.currency || profile?.currency || gwInfo?.currency || 'USD').toUpperCase();
    const cost = tokenInfo?.used_cny != null ? tokenInfo.used_cny : billing.cost_usd;
    const costText = (typeof cost === 'number' && Number.isFinite(cost)) ? fmtMoney(cost, cur, (cost > 0 && cost < 1) ? 6 : 4) : 'Chưa rõ';
    const totalTokens = (Number(billing.input_tokens) || 0) + (Number(billing.output_tokens) || 0);
    const inTokens = Number(billing.input_tokens) || 0, outTokens = Number(billing.output_tokens) || 0;
    const cacheRead = Number(billing.cache_read_tokens) || 0, cacheWrite = Number(billing.cache_creation_tokens) || 0;
    const requests = Number(billing.requests) || 0;
    const groupName = tokenInfo?.group || billing.group || profile?.group || '';
    const groupRatio = billing.group_ratio ?? profile?.group_ratio ?? null;
    const costSub = tokenInfo?.remain_cny != null
      ? `Số dư còn: <strong class="text-safe mono">${fmtMoney(tokenInfo.remain_cny, cur, 4)}</strong>${groupName ? ` • Nhóm: ${esc(groupName)}` : ''}`
      : (groupName ? `Nhóm: ${esc(groupName)}${groupRatio != null ? ` · ${groupRatio}x` : ''}` : (billing.cost_known ? 'Ghi nhận từ lượt gọi thực tế' : 'Ước tính theo biểu phí'));

    const isYetokenOrLinks = gateway === 'yetoken' || gateway === 'linksapi' || /yetoken|linksapi/i.test(acc.base_url || '') || /yetoken|linksapi/i.test(acc.id || '');
    const hasHourly = Boolean(acc.quota?.has_hourly_limit && typeof acc.quota?.rolling_5h?.percentage === 'number');
    const limitRows = isYetokenOrLinks ? '' : [
      hasHourly ? renderRollingLimitRow('5 Giờ (5h)', acc.quota.rolling_5h, acc) : '',
      hasHourly && acc.quota?.rolling_week ? renderRollingLimitRow('Tuần (7d)', acc.quota.rolling_week, acc) : '',
      renderPlanLimitRow(acc, costText),
    ].filter(Boolean).join('');

    return `<div class="api-info-stats">${box('Chi Phí Thực Tế', `<span class="text-safe">${costText}</span>`, costSub)}${box('Tổng Token', fmtNum(totalTokens), `Vào: ${fmtNum(inTokens)} • Ra: ${fmtNum(outTokens)}`)}${box('Bộ Nhớ Đệm Cache', `<span class="text-accent mono">🗑 ${fmtNum(cacheRead)}</span>`, `Ghi mới: <strong class="text-amber">📝 ${fmtNum(cacheWrite)}</strong>`)}${box('Lượt Gọi (Requests)', `<span class="text-cyan">${fmtNum(requests)}</span>`, billing.is_live_gateway || tokenInfo ? 'Toàn thời gian tài khoản' : 'Đã phục vụ trên hệ thống')}</div>${renderRateLimitsSection(limitRows)}`;
  }

  function renderRequestLogs(data, sourceHint = '') {
    const items = Array.isArray(data) ? data : (data?.items || []);
    const stat = data?.stat;
    const statCur = String(stat?.currency || data?.currency || data?.billing_profile?.currency || 'USD').toUpperCase();
    const statBarHtml = (stat && typeof stat.spent_amount === 'number' && Number.isFinite(stat.spent_amount))
      ? `<div class="api-info-stat-bar"><span>Tổng tiêu thụ kỳ (/stat): <strong class="mono">${fmtMoney(stat.spent_amount, statCur, stat.spent_amount < 1 ? 6 : 4)}</strong></span><span class="mono">RPM: ${fmtNum(stat.rpm || 0)} · TPM: ${fmtNum(stat.tpm || 0)}</span></div>` : '';
    if (!items.length) return `${statBarHtml}<div class="api-info-empty-logs">Chưa có lượt gọi nào được ghi nhận cho tài khoản này.</div>`;

    const page = typeof data?.page === 'number' ? data.page : 1;
    const hasMore = Boolean(data?.has_more);
    const source = data?.source || sourceHint || '';
    const isCreditSource = source === 'xpiki' || source === 'xpiki_key_usage_api' || source === 'xpiki_local';
    const hasCostUsd = !isCreditSource || items.some(it => it.cost_usd != null);
    const modalCurrency = String(data?.currency || data?.billing_profile?.currency || 'USD').toUpperCase();
    const costHeader = hasCostUsd ? (modalCurrency === 'CNY' ? 'Chi Phí (CNY ¥)' : 'Chi Phí (USD)') : 'Credits';

    const rows = items.map((it, idx) => {
      const ok = it.status === 'success';
      const durStr = fmtDuration(it.duration_ms);
      const cr = it.cache_read != null ? (Number(it.cache_read) || 0) : (Number(it.cache_tokens) || 0);
      const cw = Number(it.cache_write) || 0;
      const cw1h = Math.min(cw, Math.max(0, Number(it.cache_write_1h) || 0));
      const cw5m = Math.max(0, cw - cw1h);
      const cacheHtml = (cr > 0 || cw > 0)
        ? [
          cr > 0 ? `<span class="text-accent" title="Cache Read">🗑 ${fmtNum(cr)}</span>` : '',
          cw5m > 0 ? `<span class="text-amber" title="Cache Write">📝 ${fmtNum(cw5m)}</span>` : '',
          cw1h > 0 ? `<span class="text-cyan" title="Cache Write (1h)">📝 ${fmtNum(cw1h)} <span class="text-muted">1h</span></span>` : '',
        ].filter(Boolean).join(' ')
        : '<span class="text-muted">-</span>';

      let costHtml = '<span class="text-muted">-</span>';
      const costVal = it.cost_usd != null ? Number(it.cost_usd) : NaN;
      const creditVal = it.credit_cost != null ? Number(it.credit_cost) : NaN;
      if (Number.isFinite(costVal)) costHtml = `<span class="text-safe mono font-bold">${fmtMoney(costVal, it.cost_currency || modalCurrency || 'USD', costVal < 1 ? 6 : 4)}</span>`;
      else if (Number.isFinite(creditVal)) costHtml = `<span class="text-amber mono font-bold">${fmtCredit(creditVal)}</span>`;

      const groupBadge = it.billing_group ? `<span class="log-group-item">NHÓM: <code class="mono">${esc(it.billing_group)}${it.billing_ratio != null ? ` (${it.billing_ratio}x)` : ''}</code></span>` : '';
      const jobBadge = it.task_id ? `<span class="log-id-item">JOB ID: <code class="mono select-all">${esc(it.task_id)}</code> <button type="button" class="btn-copy-mini" data-copy="${esc(`Lấy kết quả ${it.task_id}`)}" title="Sao chép lệnh lấy kết quả">📋 Lấy KQ</button></span>` : '';
      const localReqBadge = (it.local_request_id && it.local_request_id !== it.request_id)
        ? `<span class="log-id-item">REQ: <code class="mono select-all">${esc(it.local_request_id)}</code></span>`
        : '';
      const hasDetail = Boolean(it.request_id || jobBadge || localReqBadge || it.error_message || groupBadge);
      const detailTip = [it.task_id ? `Job ID: ${it.task_id}` : '', it.request_id ? `Request ID: ${it.request_id}` : '', it.local_request_id && it.local_request_id !== it.request_id ? `Local Req: ${it.local_request_id}` : '', it.billing_group ? `Nhóm: ${it.billing_group}` : '', it.error_message ? `Lỗi: ${it.error_message}` : ''].filter(Boolean).join('\n');

      return `
        <tr class="log-row${hasDetail ? ' has-detail' : ''}" data-log-idx="${idx}"${hasDetail ? ' tabindex="0" role="button" aria-expanded="false"' : ''}${detailTip ? ` title="${esc(detailTip)}"` : ''}>
          <td class="col-time mono">${esc(fmtTime(it.time))}</td>
          <td class="col-model mono font-bold">${esc(it.model)}</td>
          <td class="col-status"><span class="status-pill ${ok ? 'status-pill-success' : 'status-pill-error'}">${esc(ok ? 'Success' : (it.status || 'Error'))}</span></td>
          <td class="col-token mono text-right">${fmtNum(it.input_tokens)}</td>
          <td class="col-cache mono text-right">${cacheHtml}</td>
          <td class="col-token mono text-right">${fmtNum(it.output_tokens)}</td>
          <td class="col-cost mono text-right">${costHtml}</td>
          <td class="col-dur mono text-right">${esc(durStr)}</td>
        </tr>
        ${hasDetail ? `<tr class="log-detail-row" data-detail-idx="${idx}"><td colspan="8"><div class="log-detail-box">${jobBadge}${it.request_id ? `<span class="log-id-item">REQUEST ID: <code class="mono select-all">${esc(it.request_id)}</code> <button type="button" class="btn-copy-mini" data-copy="${esc(it.request_id)}" title="Sao chép Request ID">📋 Copy</button></span>` : ''}${localReqBadge}${groupBadge}${it.error_message ? `<span class="text-rose font-bold">LỖI: ${esc(it.error_message)}</span>` : ''}</div></td></tr>` : ''}
      `;
    }).join('');

    const paginationHtml = (page > 1 || hasMore) ? `
      <div class="api-info-pagination">
        <button type="button" class="btn-page" data-action="log-prev" ${page <= 1 ? 'disabled' : ''}>‹ Trước</button>
        <span class="page-indicator mono">Trang ${page}</span>
        <button type="button" class="btn-page" data-action="log-next" ${!hasMore ? 'disabled' : ''}>Sau ›</button>
      </div>
    ` : '';

    return `${statBarHtml}<div class="api-info-logs-wrap"><table class="api-info-logs-tbl"><thead><tr><th>Thời Gian</th><th>Mô Hình</th><th>Trạng Thái</th><th class="text-right">Input</th><th class="text-right">Cache (Read/Write)</th><th class="text-right">Output</th><th class="text-right">${costHeader}</th><th class="text-right">Thời Lượng</th></tr></thead><tbody>${rows}</tbody></table></div>${paginationHtml}`;
  }

  function renderApiInfoSummary(acc, observation) {
    const prov = String(acc.provider || '').toLowerCase();
    const urlGw = resolveGatewayHost(acc.base_url, prov);
    const obsGw = (observation?.source === 'mwapi_usage_api' || observation?.source === 'uuapi_usage_api')
      ? (observation?.source === 'uuapi_usage_api' ? 'uuapi' : 'mwapi')
      : (observation?.source === 'xpiki_key_usage_api' ? 'xpiki' : null);
    const gateway = urlGw || obsGw;
    const endpointUrl = acc.base_url || (prov === 'gemini' ? 'https://generativelanguage.googleapis.com' : 'Endpoint mặc định');

    return `
      <div class="api-info-meta">
        <div class="api-info-head">
          <span class="api-info-name" title="${esc(acc.label || acc.id)}">${esc(acc.label || acc.id)}</span>
          <span class="api-info-id mono">ID: <span class="select-all">${esc(acc.id)}</span></span>
          <div class="api-info-endpoint" title="${esc(endpointUrl)}">
            <span class="text-muted">Endpoint:</span>
            <span class="mono endpoint-text select-all">${esc(endpointUrl)}</span>
          </div>
        </div>
      </div>
      ${renderGatewayBody(acc, observation, gateway)}
    `;
  }

  function renderApiInfoModalContent(acc, observation) {
    return `
      <div id="api-info-summary">${renderApiInfoSummary(acc, observation)}</div>
      <div class="api-info-sec-header">
        <div class="api-info-sec-title">Nhật Ký Lượt Gọi (Request Log)</div>
      </div>
      <div id="api-info-logs-container"><div class="api-info-logs-loading">Đang tải nhật ký từng lượt gọi...</div></div>
    `;
  }

  window.renderApiInfoSummary = renderApiInfoSummary;
  window.renderApiInfoModalContent = renderApiInfoModalContent;
  window.renderRequestLogs = renderRequestLogs;
})();
