/**
 * Agents AI Local — Account Card Component Container
 * Chịu trách nhiệm render thẻ tài khoản (Cards, Badges, Quota Bars, SVG Rings, Action Buttons).
 */
(() => {
  'use strict';

  const ESCAPE_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  const escapeHtml = window.escapeHtml || (s => String(s || '').replace(/[&<>"']/g, m => ESCAPE_MAP[m]));
  const parseLiveResetTime = window.parseLiveResetTime || (() => null);
  const quotaResetTitle = window.formatQuotaResetTitle || (q => q?.reset_text || 'Chưa có thời điểm reset');
  const apiMoneyFormat = new Intl.NumberFormat('en-US', { useGrouping: false, maximumFractionDigits: 2 });

  // Kho SVG Icons dùng chung

  const ICONS = {
    reload: `<svg class="icon-reload-card" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"></path></svg>`,
    chat: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>`,
    edit: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>`,
    delete: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>`
  };

  const CIRCUMFERENCE = 87.964;

  function renderSvgRing(strokeClass, offset, display, subLabel, itemClass = '', title = '') {
    const cls = itemClass ? `quota-ring-item ${itemClass}` : 'quota-ring-item';
    return `
      <div class="${cls}" title="${title}">
        <div class="quota-ring-visual">
          <svg class="quota-ring-svg" viewBox="0 0 36 36" aria-hidden="true">
            <circle class="quota-ring-bg" cx="18" cy="18" r="14"></circle>
            <circle class="quota-ring-stroke ${strokeClass}" cx="18" cy="18" r="14" style="stroke-dashoffset: ${offset};"></circle>
          </svg>
          <span class="quota-ring-val mono">${display}</span>
        </div>
        <span class="quota-ring-sub">${subLabel}</span>
      </div>
    `;
  }

  function patchSingleRing(ringEl, ringData, extraClass = '') {
    if (!ringEl || !ringData) return;
    ringEl.className = ['quota-ring-item', extraClass, ringData.tier, ringData.disabled && 'is-disabled'].filter(Boolean).join(' ');
    ringEl.title = ringData.title;
    const stroke = ringEl.querySelector('.quota-ring-stroke');
    if (stroke) stroke.style.strokeDashoffset = ringData.offset;
    const val = ringEl.querySelector('.quota-ring-val');
    if (val) val.textContent = ringData.display;
  }

  function parseSingleElement(html) {
    if (!html) return null;
    const temp = document.createElement('div');
    temp.innerHTML = html;
    return temp.firstElementChild || null;
  }

  function extractStandardQuota(acc, rawQuota, defaultTier = 'free') {
    const quota = rawQuota || {
      tier: defaultTier,
      rolling_5h: { percentage: 0, reset_text: '' },
      rolling_week: { percentage: 0, reset_text: '' }
    };
    const detectedTier = (acc.detected_tier || quota.tier || defaultTier).toLowerCase();
    const raw5hPct = quota.rolling_5h?.percentage;
    const rawWeekPct = quota.rolling_week?.percentage;
    const pct5h = (raw5hPct !== null && raw5hPct !== undefined) ? Math.min(100, Math.max(0, raw5hPct)) : null;
    const pctWeek = (rawWeekPct !== null && rawWeekPct !== undefined) ? Math.min(100, Math.max(0, rawWeekPct)) : null;
    const reset5hText = quota.rolling_5h?.reset_text || '';
    const resetWeekText = quota.rolling_week?.reset_text || '';
    const isLive = quota.source === 'live' || quota.source === 'chatgpt_wham_api';
    const target5hTimestamp = quota.reset_5h_at || (isLive && reset5hText ? parseLiveResetTime(reset5hText) : null);
    return { detectedTier, pct5h, pctWeek, reset5hText, resetWeekText, target5hTimestamp };
  }

  function patchCol(col, isWeek, q, acc) {
    if (!col) return;
    const isGeminiIde = q.isIdeMode && q.isGemini;
    if (isGeminiIde) col.title = isWeek ? q.weekTitleRaw : quotaResetTitle(acc.ide_quota?.rolling_5h);
    else col.removeAttribute('title');

    const time = col.querySelector('.quota-minimal-time');
    if (time) {
      const label = isWeek ? (acc.ide_quota?.rolling_week?.label || 'Tuần') : '5h';
      const isCd = !isWeek && q.isCooldown && acc.cooldown_until && !q.isApi;
      const target = isWeek ? q.targetWeekTimestamp : (isCd ? acc.cooldown_until : q.target5hTimestamp);
      time.textContent = isCd ? '5h (tính...)' : label;
      time.className = `quota-minimal-time${isWeek ? ' time-week' : ''}${target ? ' quota-countdown-live' : ''}`;
      if (target) {
        time.dataset.target = String(target);
        if (isCd) time.removeAttribute('title');
        else time.title = isGeminiIde ? (isWeek ? q.weekTitleRaw : quotaResetTitle(acc.ide_quota?.rolling_5h)) : (isWeek ? q.weekTitleRaw : q.reset5hText);
      } else {
        time.removeAttribute('data-target');
        delete time.dataset.target;
        time.title = isWeek ? q.weekTitleRaw : (q.reset5hText && q.reset5hText !== '5h' ? q.reset5hText : 'Hạn mức 5 giờ');
      }
    }
    const tier = isWeek ? q.tierWeek : q.tier5h;
    const pct = col.querySelector('.quota-minimal-percent');
    if (pct) {
      pct.className = `quota-minimal-percent mono ${tier.pct}`;
      pct.textContent = isWeek ? q.pctWeekDisplay : q.pct5hDisplay;
    }
    const bar = col.querySelector('.quota-minimal-bar');
    if (bar) {
      bar.className = `quota-minimal-bar ${tier.fill}`;
      bar.style.width = `${isWeek ? q.barWeekWidth : q.bar5hWidth}%`;
    }
  }
  const patchCol5h = (col, q, acc) => patchCol(col, false, q, acc);
  const patchColWeek = (col, q, acc) => patchCol(col, true, q, acc);

  function resolveAccountQuotaData(acc) {
    if (acc.provider === 'gemini' && acc.execution_mode === 'ide' && acc.ide_quota && window.normalizeGeminiIdeQuota) {
      acc = { ...acc, ide_quota: window.normalizeGeminiIdeQuota(acc.ide_quota, acc.email) };
    }
    const isSticky = Boolean(acc.is_sticky === true || acc.is_active_sticky === true);
    const isProviderSticky = Boolean(!isSticky && acc.is_provider_sticky === true);
    const isCooldown = acc.status === 'cooldown';
    const isExpired = acc.status === 'expired';
    const isDisabled = acc.status === 'disabled';
    const provider = typeof window.normalizeProvider === 'function' ? window.normalizeProvider(acc.provider) : String(acc.provider || '').toLowerCase();
    const isGemini = provider === 'gemini';
    const isOpenAI = provider === 'openai';
    const isCookie = acc.auth_type === 'cli_token' || acc.auth_type === 'cookie' || acc.auth_type === 'web_cookie';
    const isApi = typeof window.isApiAccountMode === 'function' ? window.isApiAccountMode(acc) : Boolean(acc.execution_mode ? acc.execution_mode === 'api' : acc.auth_type === 'api_key');
    const supportsIde = isGemini && !isApi;
    const supportsCli = (isOpenAI || provider === 'claude') && !isApi;
    const supportsModeToggle = supportsIde || supportsCli;
    const currentMode = acc.execution_mode || (typeof window.getAccountMode === 'function' ? window.getAccountMode(acc.id) : 'web');
    const isIdeActive = supportsIde && (currentMode === 'ide' || currentMode === 'cli');
    const isCliActive = supportsCli && (currentMode === 'cli' || currentMode === 'ide');
    const isIdeMode = isIdeActive || isCliActive;
    const isWebQuotaStale = !isApi && !isIdeMode
      && Boolean(acc.quota?.stale || acc.quota?.requires_refresh);
    const hasCodexObservation = isOpenAI
      && ['codex_app_server', 'codex_native'].includes(acc.ide_quota?.source)
      && (
        Number.isFinite(acc.ide_quota?.rolling_5h?.percentage) ||
        Number.isFinite(acc.ide_quota?.rolling_week?.percentage)
      );
    const isCodexLive = hasCodexObservation && (
      acc.ide_quota?.freshness === 'live' ||
      (Number.isFinite(acc.ide_quota?.observed_at) && Date.now() - acc.ide_quota.observed_at <= 600_000)
    );
    const isNative = isGemini && Boolean(
      acc.is_native === true ||
      acc.is_live_active === true ||
      acc.ide_quota?.source === 'live_language_server'
    );
    const isGeminiQuotaLive = isGemini && acc.ide_quota?.freshness === 'fresh'
      && ['live_language_server', 'live_google_api'].includes(acc.ide_quota?.source);

    // 1. Status Badge resolution
    let badgeClass = 'status-badge-active';
    let badgeLabel = 'ACTIVE';
    let hoverAction = 'SỬ DỤNG';
    let actionType = 'switch';

    if (isDisabled) {
      badgeClass = 'status-badge-disabled';
      badgeLabel = 'TẠM DỪNG';
      hoverAction = 'KÍCH HOẠT';
      actionType = 'toggle';
    } else if (isExpired) {
      badgeClass = 'status-badge-expired';
      badgeLabel = 'HẾT HẠN COOKIE';
      hoverAction = 'ĐỒNG BỘ LẠI';
      actionType = 'reset-cooldown';
    } else if (isSticky) {
      badgeClass = 'status-badge-sticky';
      badgeLabel = 'ĐANG DÙNG';
      hoverAction = 'ĐÃ KHÓA';
      actionType = 'none';
    } else if (isProviderSticky) {
      badgeClass = 'status-badge-pinned';
      badgeLabel = 'ĐÃ GHIM';
      hoverAction = 'SỬ DỤNG';
      actionType = 'switch';
    } else if (isCooldown) {
      badgeClass = 'status-badge-cooldown';
      badgeLabel = 'COOLDOWN';
      hoverAction = 'PHỤC HỒI';
      actionType = 'reset-cooldown';
    }

    const showQuotaRefreshBadge = (isWebQuotaStale || (isIdeMode && isGemini && !isGeminiQuotaLive))
      && !isDisabled && !isExpired && !isCooldown && !isProviderSticky;
    const showActivePinPill = Boolean(isSticky && showQuotaRefreshBadge);
    if (showQuotaRefreshBadge) {
      badgeClass = 'status-badge-expired';
      badgeLabel = 'HẾT HẠN';
      hoverAction = 'HẾT HẠN';
      actionType = 'none';
    }
    const statusTitle = showQuotaRefreshBadge
      ? 'HẾT HẠN'
      : (isSticky
        ? 'Tài khoản Đang Dùng chỉ được thay thế bằng cách ghim thủ công một tài khoản khác'
        : (isProviderSticky ? 'Đã ghim sẵn cho hãng này • Click để chuyển sang ĐANG DÙNG' : `Click để ${hoverAction}`));

    // 2. Mode Badge
    let modeBadgeHtml = '';
    let modeTitle = '';
    if (supportsModeToggle) {
      const isTargetActive = supportsIde ? isIdeActive : isCliActive;
      const targetLabel = (currentMode === 'ide' || supportsIde) ? 'IDE' : 'CLI';
      const modeBadgeClass = isTargetActive ? 'mode-badge-ide' : 'mode-badge-web';
      const modeDefaultText = isTargetActive ? targetLabel : 'WEB';
      const modeHoverText = isTargetActive ? 'WEB' : targetLabel;
      modeTitle = isTargetActive
        ? `Đang ở chế độ ${targetLabel}. Click để chuyển sang Web`
        : `Đang ở chế độ Web. Click để chuyển sang ${targetLabel}`;

      modeBadgeHtml = `
        <span class="interactive-mode-badge ${modeBadgeClass}" title="${modeTitle}" data-action="toggle-mode" data-acc-id="${escapeHtml(acc.id)}">
          <span class="default-text">${modeDefaultText}</span>
          <span class="hover-text">${modeHoverText}</span>
        </span>
      `;
    } else {
      const isProxy = Boolean(!isCookie && acc.base_url && String(acc.base_url).trim());
      const authBadge = isCookie ? 'Web' : (isProxy ? 'Proxy' : 'API');
      const badgeCls = isProxy ? 'acc-auth-tag mono acc-auth-proxy' : 'acc-auth-tag mono';
      const badgeTitle = isProxy ? `Endpoint bên thứ 3: ${escapeHtml(acc.base_url)}` : (isCookie ? 'Web Session Cookie' : 'Official API Key');
      modeBadgeHtml = `<span class="${badgeCls}" title="${badgeTitle}">${authBadge}</span>`;
    }

    // 3. Quota & Tier Data
    let detectedTier = 'free';
    let pct5h = 0;
    let pctWeek = 0;
    let reset5hText = '';
    let resetWeekText = '';
    let target5hTimestamp = null;
    const effectivePrefix = acc.user_prefix || '';

    if (isGemini && isIdeActive) {
      if (acc.ide_quota) {
        const ideQ = acc.ide_quota;
        detectedTier = (ideQ.tier || 'pro').toLowerCase();
        pct5h = Number.isFinite(ideQ.rolling_5h?.percentage) ? Math.min(100, Math.max(0, ideQ.rolling_5h.percentage)) : null;
        pctWeek = Number.isFinite(ideQ.rolling_week?.percentage) ? Math.min(100, Math.max(0, ideQ.rolling_week.percentage)) : null;
        reset5hText = ideQ.rolling_5h?.reset_text || '5h';
        resetWeekText = ideQ.rolling_week?.reset_text || 'Tuần';
        target5hTimestamp = ideQ.rolling_5h?.reset_time || null;
      } else {
        detectedTier = 'free';
        reset5hText = 'Chưa có Token';
        resetWeekText = 'Chưa có Token';
      }
    } else if (isOpenAI && isCliActive) {
      // OpenAI Codex CLI / Native Harness
      if (hasCodexObservation) {
        const ideQ = acc.ide_quota;
        detectedTier = (ideQ.tier || acc.detected_tier || 'pro').toLowerCase();
        pct5h = ideQ.rolling_5h?.percentage ?? null;
        pctWeek = ideQ.rolling_week?.percentage ?? null;
        reset5hText = ideQ.rolling_5h?.reset_text || acc.quota?.rolling_5h?.reset_text || '5h';
        resetWeekText = ideQ.rolling_week?.reset_text || acc.quota?.rolling_week?.reset_text || 'Tuần';
        target5hTimestamp = ideQ.rolling_5h?.reset_time || acc.quota?.reset_5h_at || null;
      } else if (acc.quota && (acc.quota.source === 'live' || acc.quota.source === 'chatgpt_wham_api' || acc.quota.source === 'tracked')) {
        // Fallback to Web/Extension Quota if Codex Observation is not yet established
        const std = extractStandardQuota(acc, acc.quota, 'free');
        detectedTier = std.detectedTier;
        pct5h = std.pct5h;
        pctWeek = std.pctWeek;
        reset5hText = std.reset5hText;
        resetWeekText = std.resetWeekText;
        target5hTimestamp = std.target5hTimestamp;
      } else {
        detectedTier = (acc.detected_tier || 'pro').toLowerCase();
        pct5h = null;
        pctWeek = null;
        reset5hText = 'Chưa có Quota Live';
        resetWeekText = 'Chưa có Quota Live';
      }
    } else {
      const std = extractStandardQuota(acc, acc.quota, provider === 'claude' && isCliActive ? 'free' : 'pro');
      detectedTier = std.detectedTier;
      pct5h = std.pct5h;
      pctWeek = std.pctWeek;
      reset5hText = std.reset5hText;
      resetWeekText = std.resetWeekText;
      target5hTimestamp = std.target5hTimestamp;
    }

    // Normalize the view only. Guards continue to receive the original meter.
    if (isApi || isWebQuotaStale) {
      pct5h = null;
      pctWeek = null;
    } else if (typeof window.getRemainingQuotaPct === 'function') {
      const displayContext = { provider, isIdeMode, quota: isIdeMode ? acc.ide_quota : acc.quota };
      pct5h = window.getRemainingQuotaPct(pct5h, displayContext);
      pctWeek = window.getRemainingQuotaPct(pctWeek, displayContext);
    }

    const tierBadge = isApi ? { cls: 'tier-badge-k12', label: 'PAYG' } : typeof window.resolveTierBadge === 'function'
      ? window.resolveTierBadge(provider, detectedTier)
      : { cls: 'tier-badge-free', label: 'FREE' };

    const tier5h = typeof window.getTierClass === 'function'
      ? window.getTierClass({ pct: pct5h, isIdeMode, status: acc.status, tier: detectedTier, provider, isRemaining: true })
      : { fill: 'quota-fill-safe', pct: 'quota-pct-safe', tier: 'is-safe' };

    const tierWeek = typeof window.getTierClass === 'function'
      ? window.getTierClass({ pct: pctWeek, isIdeMode, status: acc.status, tier: detectedTier, provider, isRemaining: true })
      : { fill: 'quota-fill-safe', pct: 'quota-pct-safe', tier: 'is-safe' };

    // Phân định cấu hình: có 5h không, có Tuần không
    const has5h = isApi || (isIdeMode
      ? (pct5h !== null && (!acc.ide_quota || acc.ide_quota.has_5h !== false))
      : (acc.quota ? (acc.quota.has_5h !== false && pct5h !== null) : (pct5h !== null && pct5h !== undefined)));
    const hasWeek = isApi || (isIdeMode
      ? (pctWeek !== null || !has5h)
      : (acc.quota ? (acc.quota.has_weekly !== false && (pctWeek !== null || !has5h)) : (pctWeek !== null || !has5h)));
    const isSingleCol = (has5h && !hasWeek) || (!has5h && hasWeek);

    // 4. Time Headers & Live Countdown
    let time5hHtml = `<span class="quota-minimal-time" title="Hạn mức 5 giờ">5h</span>`;
    if (isCooldown && acc.cooldown_until && !isApi) {
      time5hHtml = `<span class="quota-minimal-time quota-countdown-live" data-target="${acc.cooldown_until}">5h (tính...)</span>`;
    } else if (target5hTimestamp) {
      time5hHtml = `<span class="quota-minimal-time quota-countdown-live" data-target="${target5hTimestamp}" title="${escapeHtml(isIdeMode && isGemini ? quotaResetTitle(acc.ide_quota?.rolling_5h) : reset5hText)}">5h</span>`;
    } else if (reset5hText && reset5hText !== '5h') {
      time5hHtml = `<span class="quota-minimal-time" title="${escapeHtml(reset5hText)}">5h</span>`;
    }

    /* [LOCKED: Argon đã gộp vào hạn mức Gemini Models, không cần hậu tố tooltip]
    const argonWeeklyPct = acc.ide_quota?.gemini_argon?.weekly?.percentage;
    const argon5hPct = acc.ide_quota?.gemini_argon?.five_hour?.percentage;
    const argonParts = [];
    if (Number.isFinite(argon5hPct)) argonParts.push(`5h: ${argon5hPct}%`);
    if (Number.isFinite(argonWeeklyPct)) argonParts.push(`Tuần: ${argonWeeklyPct}%`);
    const argonSuffix = argonParts.length > 0
      ? (argonParts.length === 1 && Number.isFinite(argonWeeklyPct)
        ? ` • Gemini 4 Argon: ${argonWeeklyPct}%`
        : ` • Gemini 4 Argon (${argonParts.join(', ')})`)
      : '';
    */

    const longWindowLabel = acc.ide_quota?.rolling_week?.label || 'Tuần';
    const weekTitleRaw = isIdeMode && isGemini
      ? quotaResetTitle(acc.ide_quota?.rolling_week)
      : (resetWeekText || `Hạn mức ${longWindowLabel}`);

    const targetWeekTimestamp = acc.ide_quota?.rolling_week?.reset_time || acc.quota?.reset_week_at || (resetWeekText ? parseLiveResetTime(resetWeekText) : null);
    let timeWeekHtml = `<span class="quota-minimal-time time-week" title="${escapeHtml(weekTitleRaw)}">${escapeHtml(longWindowLabel)}</span>`;
    if (targetWeekTimestamp) {
      timeWeekHtml = `<span class="quota-minimal-time time-week quota-countdown-live" data-target="${targetWeekTimestamp}" title="${escapeHtml(weekTitleRaw)}">${escapeHtml(longWindowLabel)}</span>`;
    } else if (resetWeekText && resetWeekText !== longWindowLabel) {
      timeWeekHtml = `<span class="quota-minimal-time time-week" title="${escapeHtml(weekTitleRaw)}">${escapeHtml(longWindowLabel)}</span>`;
    }

    let cooldownStrip = '';
    if (isCooldown && acc.cooldown_until && !isApi) {
      const remMs = Math.max(0, acc.cooldown_until - Date.now());
      const m = Math.floor(remMs / 60000);
      const s = Math.floor((remMs % 60000) / 1000);
      cooldownStrip = `<div class="quota-cooldown-strip"><span>⏳</span> Cooldown: hồi phục sau ${m}m ${s}s</div>`;
    }

    const pct5hDisplay = isApi ? '— USD' : (isIdeMode && !acc.ide_quota) ? 'N/A' : (pct5h !== null ? `${pct5h}%` : 'N/A');
    const pctWeekDisplay = isApi ? '— USD' : (isIdeMode && !acc.ide_quota) ? 'N/A' : (pctWeek !== null ? `${pctWeek}%` : 'N/A');
    const bar5hWidth = (isIdeMode && !acc.ide_quota) ? 0 : (pct5h ?? 0);
    const barWeekWidth = (isIdeMode && !acc.ide_quota) ? 0 : (pctWeek ?? 0);

    // Dựng nội dung thanh đo Quota: linh hoạt 1 cột chiếm hết hoặc 2 cột kép
    let quotaGridContentHtml = '';
    let gridCls = isSingleCol ? 'quota-minimal-grid is-single-col' : 'quota-minimal-grid';
    const ide5hTitle = isIdeMode && isGemini ? ` title="${escapeHtml(quotaResetTitle(acc.ide_quota?.rolling_5h))}"` : '';
    const ideWeekTitle = isIdeMode && isGemini
      ? ` title="${escapeHtml(weekTitleRaw)}"`
      : '';

    const renderCol = (isWeek, isFull = false) => {
      const titleAttr = isWeek ? ideWeekTitle : ide5hTitle;
      const timeHtml = isWeek ? timeWeekHtml : time5hHtml;
      const tier = isWeek ? tierWeek : tier5h;
      const display = isWeek ? pctWeekDisplay : pct5hDisplay;
      const barWidth = isWeek ? barWeekWidth : bar5hWidth;
      return `<div class="quota-col${isFull ? ' quota-col-full' : ''}"${titleAttr}><div class="quota-minimal-header">${timeHtml}<span class="quota-minimal-percent mono ${tier.pct}">${display}</span></div><div class="quota-minimal-track"><div class="quota-minimal-bar ${tier.fill}" style="width: ${barWidth}%"></div></div></div>`;
    };

    quotaGridContentHtml = (!has5h && hasWeek) ? renderCol(true, true)
      : (has5h && !hasWeek) ? renderCol(false, true)
      : `${renderCol(false)}<div class="quota-col-divider"></div>${renderCol(true)}`;

    if (isApi) {
      const observed = acc.quota?.provider_usage;
      const billing = observed || acc.quota?.billing || {};
      const profile = acc.quota?.billing_profile || null;
      const billingCurrency = String(billing.currency || profile?.currency || 'USD').toUpperCase();
      const limits = Array.isArray(observed?.limits) ? observed.limits.filter(q => Number.isFinite(q.limit_usd) && q.limit_usd > 0) : [];
      const fmtMoney = (value, curOrOpts = billingCurrency, maybeOpts) => {
        const cur = (typeof curOrOpts === 'string' && curOrOpts) ? curOrOpts : billingCurrency;
        const opts = (typeof curOrOpts === 'string') ? maybeOpts : curOrOpts;
        return window.GATEWAY_CATALOG?.formatMoney
          ? window.GATEWAY_CATALOG.formatMoney(value, cur, opts)
          : (Number.isFinite(value) && value >= 0 ? `${apiMoneyFormat.format(value)}${cur === 'CNY' ? '¥' : '$'}` : `${cur} chưa rõ`);
      };
      const count = Number.isSafeInteger(billing.total_tokens) ? billing.total_tokens
        : Number.isSafeInteger(billing.input_tokens) && Number.isSafeInteger(billing.output_tokens) ? billing.input_tokens + billing.output_tokens : null;
      const tokenCount = Number.isSafeInteger(count) && count >= 0 ? count : null;
      const tokenText = tokenCount === null ? 'Token chưa rõ' : `${tokenCount.toLocaleString('vi-VN')} token`;
      const groupName = billing.group || profile?.group || '';
      const groupRatio = billing.group_ratio ?? profile?.group_ratio ?? null;
      const groupLine = groupName ? `\nNhóm: ${groupName}${groupRatio != null ? ` (${groupRatio}x)` : ''}` : '';
      const sourceTitle = `${observed ? `Cập nhật: ${new Date(observed.observed_at).toLocaleString('vi-VN')}` : (acc.quota?.observed_at ? `Cập nhật: ${new Date(acc.quota.observed_at).toLocaleString('vi-VN')}` : 'Chỉ tính lượt dùng đã ghi tại Local')}${groupLine}`;
      const actualCost = acc.quota?.token_quota?.used_cny != null ? acc.quota.token_quota.used_cny : billing.cost_usd;
      const summary = `${tokenText}${Number.isFinite(actualCost) ? ` • ${fmtMoney(actualCost)}` : ''}`;
      const isXpiki = observed?.source === 'xpiki_key_usage_api';
      const daily = isXpiki ? observed.daily_usage : null;
      const dailyTitle = daily ? `\n${daily.day}: ${Number.isSafeInteger(daily.total_tokens) ? daily.total_tokens.toLocaleString('vi-VN') + ' token' : 'Token chưa rõ'}` : '';
      const usageTitle = `Tổng: ${summary}${dailyTitle}\n${sourceTitle}`;
      const plainTitle = `${dailyTitle ? dailyTitle.trim() + '\n' : ''}${sourceTitle}`;
      const tokenInfo = acc.quota?.token_quota || observed?.token_quota || null;
      let columns = [];
      if (limits.length) {
        columns = limits.map(q => {
          const pct = Number.isFinite(q.remaining_pct) ? Math.max(0, Math.min(100, q.remaining_pct)) : 0;
          const title = `${q.label} • Tổng: ${summary}\n${sourceTitle}`;
          const hasReset = Number.isFinite(q.reset_at) && q.reset_at > 0;
          const resetAttrs = hasReset ? ` data-target="${q.reset_at}" data-expired-text="Tải lại"` : '';
          const resetText = hasReset && q.reset_at <= Date.now() ? 'Tải lại'
            : hasReset && typeof window.formatResetCountdown === 'function' ? window.formatResetCountdown(q.reset_at) : q.label;
          return `<div class="quota-col" title="${escapeHtml(title)}"><div class="quota-minimal-header"><span class="quota-minimal-time${hasReset ? ' quota-countdown-live' : ''}"${resetAttrs}>${escapeHtml(resetText)}</span><span class="quota-minimal-percent mono">${escapeHtml(fmtMoney(q.used_usd))} / ${escapeHtml(fmtMoney(q.limit_usd))}</span></div><div class="quota-minimal-track"><div class="quota-minimal-bar quota-fill-safe" style="width:${pct}%"></div></div></div>`;
        });
      } else if (tokenInfo && (Number.isFinite(tokenInfo.remain_quota) || tokenInfo.unlimited_quota)) {
        const isUnlimited = Boolean(tokenInfo.unlimited_quota);
        const remQ = Number(tokenInfo.remain_quota);
        const usedQ = Number(tokenInfo.used_quota);
        const hasRemQ = Number.isFinite(remQ);
        const hasUsedQ = Number.isFinite(usedQ);
        const totalQ = (hasRemQ ? remQ : 0) + (hasUsedQ ? usedQ : 0);
        let pct = null;
        if (isUnlimited) {
          pct = 100;
        } else if (totalQ > 0 && hasRemQ) {
          pct = Math.max(0, Math.min(100, (remQ / totalQ) * 100));
        } else if (hasRemQ && remQ > 0) {
          pct = 100;
        } else if (hasRemQ) {
          pct = 0;
        }
        const tokenCur = tokenInfo.remain_cny != null ? 'CNY' : (tokenInfo.currency || billingCurrency);
        const remValStr = tokenInfo.remain_cny != null ? fmtMoney(tokenInfo.remain_cny, tokenCur, (tokenInfo.remain_cny > 0 && tokenInfo.remain_cny < 1) ? 6 : 4)
          : (tokenInfo.remain_usd != null ? fmtMoney(tokenInfo.remain_usd, tokenCur, 4)
          : (hasRemQ ? `${remQ.toLocaleString('vi-VN')} quota` : ''));
        const pctStr = pct !== null ? `${apiMoneyFormat.format(pct)}%` : '';
        const remainingText = isUnlimited
          ? 'Không giới hạn'
          : (pctStr && remValStr ? `Còn ${pctStr} (${remValStr})` : (pctStr ? `Còn ${pctStr}` : (remValStr ? `Còn ${remValStr}` : 'Chưa rõ')));
        const tierObj = typeof window.getTierClass === 'function'
          ? window.getTierClass({ pct: pct ?? 0, isRemaining: true, status: acc.status })
          : { fill: 'quota-fill-safe', pct: 'quota-pct-safe' };
        const tierFill = isUnlimited ? 'quota-fill-safe' : (tierObj.fill || 'quota-fill-safe');
        const tierPct = isUnlimited ? 'quota-pct-safe' : (tierObj.pct || '');
        const tokenTitle = `Quota còn lại: ${remainingText}\nTổng: ${summary}${dailyTitle}\n${sourceTitle}`;
        const barWidth = pct !== null ? Math.round(pct * 100) / 100 : 0;
        columns = [`<div class="quota-col quota-col-full" title="${escapeHtml(tokenTitle)}"><div class="quota-minimal-header"><span class="quota-minimal-time">Quota</span><span class="quota-minimal-percent mono ${tierPct}">${escapeHtml(remainingText)}</span></div><div class="quota-minimal-track"><div class="quota-minimal-bar ${tierFill}" style="width:${barWidth}%"></div></div></div>`];
      } else if (isXpiki && Number.isFinite(observed.credit_quota?.limit) && observed.credit_quota.limit > 0) {
        const q = observed.credit_quota;
        const pct = Number.isFinite(q.remaining_pct) ? Math.max(0, Math.min(100, q.remaining_pct)) : null;
        const remainingText = pct === null ? 'Chưa rõ' : `Còn ${apiMoneyFormat.format(pct)}%`;
        const title = usageTitle;
        const tierObj = typeof window.getTierClass === 'function'
          ? window.getTierClass({ pct: pct ?? 0, isRemaining: true, status: acc.status })
          : { fill: 'quota-fill-safe', pct: 'quota-pct-safe' };
        columns = [`<div class="quota-col quota-col-full" title="${escapeHtml(title)}"><div class="quota-minimal-header"><span class="quota-minimal-time">Quota</span><span class="quota-minimal-percent mono ${tierObj.pct || ''}">${escapeHtml(remainingText)}</span></div><div class="quota-minimal-track"><div class="quota-minimal-bar ${tierObj.fill || 'quota-fill-safe'}" style="width:${pct ?? 0}%"></div></div></div>`];
      } else {
        columns = [`<div class="quota-col quota-col-full" title="${escapeHtml(plainTitle)}"><div class="quota-minimal-header"><span class="quota-minimal-time">${observed ? 'Tổng' : 'Local'}</span><span class="quota-minimal-percent mono">${escapeHtml(summary)}</span></div><div class="quota-minimal-track"><div class="quota-minimal-bar quota-fill-safe" style="width:0%"></div></div></div>`];
      }
      gridCls = limits.length > 1 ? 'quota-minimal-grid is-api-multi-col' : 'quota-minimal-grid is-single-col';
      quotaGridContentHtml = columns.join('');
    }

    // 5. SVG Claude / GPT Rings
    let claudeCirclesHtml = '';
    let ringsHtml = '';
    const rings = { cGpt5h: null, cGptWeek: null };

    if (isIdeMode && acc.ide_quota?.claude_gpt) {
      const cGpt = acc.ide_quota.claude_gpt;
        const c5hPct = cGpt.five_hour?.is_snapshot !== true && Number.isFinite(cGpt.five_hour?.percentage) ? Math.min(100, Math.max(0, cGpt.five_hour.percentage)) : null;
        const cWeekPct = cGpt.weekly?.is_snapshot !== true && Number.isFinite(cGpt.weekly?.percentage) ? Math.min(100, Math.max(0, cGpt.weekly.percentage)) : null;
        const showC5h = c5hPct !== null;
        const showCWeek = cWeekPct !== null;

        if (showC5h) {
          const c5hDisplay = `${c5hPct}%`;
          const c5hReset = quotaResetTitle(cGpt.five_hour);
          const tierC5h = window.getTierClass ? window.getTierClass({ pct: c5hPct, isIdeMode: true, status: 'active', tier: 'pro' }) : { tier: 'is-safe' };
          const offset5h = (CIRCUMFERENCE * (1 - c5hPct / 100)).toFixed(2);
          const isC5hDisabled = Boolean(cGpt.five_hour?.disabled || cGpt.five_hour?.is_disabled_by_weekly);
          const ring5hReset = escapeHtml(c5hReset);
          const ring5hTitle = isC5hDisabled
            ? `Claude & GPT (5h): ${c5hDisplay} (Tạm khóa do hết hạn mức tuần — ${ring5hReset})`
            : `Claude & GPT (5h): ${c5hDisplay} (${ring5hReset})`;

          rings.cGpt5h = {
            show: true,
            pct: c5hPct,
            display: c5hDisplay,
            offset: offset5h,
            tier: tierC5h.tier,
            title: ring5hTitle,
            disabled: isC5hDisabled
          };

          ringsHtml += renderSvgRing('stroke-5h', offset5h, c5hDisplay, '5h', `${tierC5h.tier}${isC5hDisabled ? ' is-disabled' : ''}`, ring5hTitle);
        }

        if (showCWeek) {
          const cWeekDisplay = `${cWeekPct}%`;
          const cWeekReset = quotaResetTitle(cGpt.weekly);
          const tierCWeek = window.getTierClass ? window.getTierClass({ pct: cWeekPct, isIdeMode: true, status: 'active', tier: 'pro' }) : { tier: 'is-safe' };
          const offsetWeek = (CIRCUMFERENCE * (1 - cWeekPct / 100)).toFixed(2);
          const ringWeekReset = escapeHtml(cWeekReset);
          const ringWeekTitle = `Claude & GPT (Tuần): ${cWeekDisplay} (${ringWeekReset})`;

          rings.cGptWeek = {
            show: true,
            pct: cWeekPct,
            display: cWeekDisplay,
            offset: offsetWeek,
            tier: tierCWeek.tier,
            title: ringWeekTitle,
            disabled: false
          };

          ringsHtml += renderSvgRing('stroke-week', offsetWeek, cWeekDisplay, 'Tuần', tierCWeek.tier, ringWeekTitle);
        }

      /* [LOCKED: Vòng tròn bổ trợ thứ 3: Gemini 4 Argon đã gộp vào hạn mức chính]
      if (acc.ide_quota?.gemini_argon) {
        const aGpt = acc.ide_quota.gemini_argon;
        const aWeekPct = Number.isFinite(aGpt.weekly?.percentage) ? Math.min(100, Math.max(0, aGpt.weekly.percentage)) : null;
        if (aWeekPct !== null) {
          const aWeekDisplay = `${aWeekPct}%`;
          const aWeekReset = quotaResetTitle(aGpt.weekly);
          const tierArgon = window.getTierClass ? window.getTierClass({ pct: aWeekPct, isIdeMode: true, status: 'active', tier: 'pro' }) : { tier: 'is-safe' };
          const offsetArgon = (CIRCUMFERENCE * (1 - aWeekPct / 100)).toFixed(2);
          const ringArgonReset = escapeHtml(aWeekReset);
          const ringArgonTitle = `Gemini 4 Argon (Tuần): ${aWeekDisplay} (${ringArgonReset})`;

          rings.argonWeek = {
            show: true,
            pct: aWeekPct,
            display: aWeekDisplay,
            offset: offsetArgon,
            tier: tierArgon.tier,
            title: ringArgonTitle,
            disabled: false
          };

          ringsHtml += renderSvgRing('stroke-argon', offsetArgon, aWeekDisplay, 'Argon', `argon ${tierArgon.tier}`, ringArgonTitle);
        }
      }
      */

      if (ringsHtml) {
        claudeCirclesHtml = `
          <div class="quota-claude-divider" title="Mô hình bổ trợ (Claude • GPT)"></div>
          <div class="quota-claude-group" title="Mô hình bổ trợ (Claude • GPT)">
            ${ringsHtml}
          </div>
        `;
      }
    }

    const targetModeName = (currentMode === 'ide' || isGemini) ? 'IDE' : 'CLI';
    const reloadBtnTitle = isGemini && !isIdeMode && !effectivePrefix
      ? 'Chưa có session index (/u/N). Vui lòng mở đúng tab Google trên Chrome và đồng bộ từ Extension trước!'
      : `Tải lại tài khoản này (${isIdeMode ? (isGeminiQuotaLive || isCodexLive ? `${targetModeName} Live` : (hasCodexObservation ? `${targetModeName} — dữ liệu lần cập nhật gần nhất` : `${targetModeName} chưa có Quota Live`)) : 'Web'})`;

    return {
      acc,
      isSticky,
      isProviderSticky,
      isCooldown,
      isExpired,
      isDisabled,
      provider,
      isGemini,
      isOpenAI,
      isCookie,
      isApi,
      supportsIde,
      supportsCli,
      supportsModeToggle,
      isIdeActive,
      isCliActive,
      currentMode,
      isIdeMode,
      isWebQuotaStale,
      hasCodexObservation,
      isCodexLive,
      isNative,
      isGeminiQuotaLive,
      showActivePinPill,
      badgeClass,
      badgeLabel,
      hoverAction,
      actionType,
      statusTitle,
      modeTitle,
      modeBadgeHtml,
      effectivePrefix,
      tierBadge,
      tier5h,
      tierWeek,
      has5h,
      hasWeek,
      isSingleCol,
      pct5h,
      pctWeek,
      pct5hDisplay,
      pctWeekDisplay,
      bar5hWidth,
      barWeekWidth,
      time5hHtml,
      timeWeekHtml,
      target5hTimestamp,
      targetWeekTimestamp,
      ide5hTitle,
      ideWeekTitle,
      weekTitleRaw,
      reset5hText,
      resetWeekText,
      gridCls,
      quotaGridContentHtml,
      claudeCirclesHtml,
      ringsHtml,
      rings,
      cooldownStrip,
      reloadBtnTitle
    };
  }

  function renderAccountCard(acc) {
    const q = resolveAccountQuotaData(acc);
    acc = q.acc;

    // Dựng thẻ Card
    const card = document.createElement('div');
    const classes = ['acc-card'];
    if (q.isSticky) classes.push('is-sticky-active');
    if (q.isProviderSticky) classes.push('is-provider-pinned');
    if (q.isNative) classes.push('is-native-live');
    if (q.isApi) {
      classes.push('is-api-card');
      card.title = 'Click vào thẻ để xem chi tiết thông tin API Gateway';
    }
    card.className = classes.join(' ');
    card.dataset.accId = acc.id;

    card.innerHTML = `
      <div class="acc-card-top">
        <div class="acc-info">
          <div class="acc-title" title="${escapeHtml(acc.label || acc.id)}">${escapeHtml(acc.label || acc.id)}</div>
          <div class="acc-id mono">ID: ${escapeHtml(acc.id)}</div>
        </div>
        <div class="acc-badges">
          <span class="acc-tier-tag ${q.tierBadge.cls}">${q.tierBadge.label}</span>
          ${q.modeBadgeHtml}
          ${q.showActivePinPill ? '<span class="acc-tier-tag status-badge-sticky acc-pin-pill" title="Tài khoản Đang Dùng">ĐANG DÙNG</span>' : ''}
          <span class="interactive-status-badge ${q.badgeClass}" title="${escapeHtml(q.statusTitle)}" data-action="status" data-action-type="${q.actionType}" data-acc-id="${escapeHtml(acc.id)}">
            <span class="default-text">${q.badgeLabel}</span>
            <span class="hover-text">${q.hoverAction}</span>
          </span>
        </div>
      </div>

      <div class="quota-row-combined">
        <div class="${q.gridCls}"${q.isApi ? '' : ' title="Quota còn lại có thể sử dụng (%)"'}>
          ${q.quotaGridContentHtml}
        </div>
        ${q.claudeCirclesHtml}
      </div>
      ${q.cooldownStrip}

      <div class="acc-meta">
        <span class="acc-priority">Ưu tiên: <strong>${escapeHtml(acc.priority || 1)}</strong></span>
        <div class="acc-actions">
          <button class="btn-acc-action btn-reload btn-reload-card" type="button" title="${escapeHtml(q.reloadBtnTitle)}" data-action="reload" data-acc-id="${escapeHtml(acc.id)}" data-user-prefix="${escapeHtml(q.effectivePrefix)}" data-is-native="${q.isNative ? '1' : '0'}" data-is-ide="${q.isIdeMode ? '1' : '0'}">
            ${ICONS.reload}
            <span>Tải lại</span>
          </button>
          <button class="btn-acc-action btn-reset-session" type="button" title="${q.isApi ? 'Làm mới cuộc trò chuyện API (Xóa Session cũ, dừng tiến trình và bắt đầu Chat mới)' : 'Làm mới cuộc trò chuyện trên Web (Xóa Session cũ, bắt đầu Chat mới)'}" data-action="reset-session" data-acc-id="${escapeHtml(acc.id)}">
            ${ICONS.chat}
            <span>Chat mới</span>
          </button>
          <button class="btn-acc-action btn-edit" type="button" title="Chỉnh sửa thông tin tài khoản" data-action="edit" data-acc-id="${escapeHtml(acc.id)}">
            ${ICONS.edit}
            <span>Sửa</span>
          </button>
          <button class="btn-acc-action btn-delete" type="button" title="Xóa tài khoản khỏi hệ thống" data-action="delete" data-acc-id="${escapeHtml(acc.id)}">
            ${ICONS.delete}
            <span>Xóa</span>
          </button>
        </div>
      </div>
    `;

    return card;
  }

  function patchAccountCardQuota(card, acc) {
    if (!card || typeof card.querySelector !== 'function') return false;
    const quotaRow = card.querySelector('.quota-row-combined');
    if (!quotaRow) return false;

    const q = resolveAccountQuotaData(acc);
    acc = q.acc;

    card.classList.toggle('is-api-card', Boolean(q.isApi));
    if (q.isApi) {
      if (!card.title) card.title = 'Click vào thẻ để xem chi tiết thông tin API Gateway';
    } else if (card.title === 'Click vào thẻ để xem chi tiết thông tin API Gateway') {
      card.removeAttribute('title');
    }

    // 0. Update Account Info (Title, ID, SubText, Priority, Mode Badge)
    const accTitleEl = card.querySelector('.acc-title');
    if (accTitleEl) {
      const titleText = acc.label || acc.id;
      if (accTitleEl.textContent !== titleText) accTitleEl.textContent = titleText;
      if (accTitleEl.title !== titleText) accTitleEl.title = titleText;
    }
    const accIdEl = card.querySelector('.acc-id');
    if (accIdEl) {
      const expectedIdText = `ID: ${acc.id}`;
      if (accIdEl.textContent !== expectedIdText) accIdEl.textContent = expectedIdText;
    }
    const accPrioEl = card.querySelector('.acc-priority strong');
    if (accPrioEl && acc.priority !== undefined) {
      const prioStr = String(acc.priority || 1);
      if (accPrioEl.textContent !== prioStr) accPrioEl.textContent = prioStr;
    }
    const modeBadge = card.querySelector('.interactive-mode-badge');
    const authTag = (card.querySelectorAll ? Array.from(card.querySelectorAll('.acc-auth-tag')).find(el => !el.classList.contains('acc-tier-tag')) : null) || null;

    const replaceOrInsertBadge = (newHtml) => {
      const newBadge = parseSingleElement(newHtml);
      if (!newBadge) return;
      if (modeBadge?.parentNode) modeBadge.replaceWith(newBadge);
      else if (authTag?.parentNode) authTag.replaceWith(newBadge);
      else {
        const sb = card.querySelector('.interactive-status-badge');
        if (sb?.parentNode) sb.parentNode.insertBefore(newBadge, sb);
      }
    };

    if (q.supportsModeToggle) {
      const isTargetActive = q.supportsIde ? q.isIdeActive : q.isCliActive;
      const targetLabel = (q.currentMode === 'ide' || q.supportsIde) ? 'IDE' : 'CLI';
      if (modeBadge) {
        const keepModeLoading = Boolean(modeBadge.classList?.contains?.('loading'));
        const keepModeCooling = Boolean(modeBadge.classList?.contains?.('cooling-down'));
        const modeBadgeClass = isTargetActive ? 'mode-badge-ide' : 'mode-badge-web';
        const expectedClass = `interactive-mode-badge ${modeBadgeClass}${keepModeLoading ? ' loading' : ''}${keepModeCooling ? ' cooling-down' : ''}`;
        if (modeBadge.className !== expectedClass) modeBadge.className = expectedClass;
        if (q.modeTitle && modeBadge.title !== q.modeTitle) modeBadge.title = q.modeTitle;
        const defText = modeBadge.querySelector('.default-text');
        const expectedDef = isTargetActive ? targetLabel : 'WEB';
        if (defText && defText.textContent !== expectedDef) defText.textContent = expectedDef;
        const hovText = modeBadge.querySelector('.hover-text');
        const expectedHov = isTargetActive ? 'WEB' : targetLabel;
        if (hovText && hovText.textContent !== expectedHov) hovText.textContent = expectedHov;
      } else {
        replaceOrInsertBadge(q.modeBadgeHtml);
      }
    } else {
      if (authTag) {
        const isProxy = Boolean(!q.isCookie && acc.base_url && String(acc.base_url).trim());
        const authBadge = q.isCookie ? 'Web' : (isProxy ? 'Proxy' : 'API');
        const badgeCls = isProxy ? 'acc-auth-tag mono acc-auth-proxy' : 'acc-auth-tag mono';
        const badgeTitle = isProxy ? `Endpoint bên thứ 3: ${acc.base_url}` : (q.isCookie ? 'Web Session Cookie' : 'Official API Key');
        if (authTag.className !== badgeCls) authTag.className = badgeCls;
        if (authTag.title !== badgeTitle) authTag.title = badgeTitle;
        if (authTag.textContent !== authBadge) authTag.textContent = authBadge;
      } else {
        replaceOrInsertBadge(q.modeBadgeHtml);
      }
    }

    // 1. Quota Minimal Grid
    const gridEl = quotaRow.querySelector('.quota-minimal-grid');
    if (!gridEl) return false;
    if (gridEl.className !== q.gridCls) gridEl.className = q.gridCls;
    if (!q.isApi) {
      if (gridEl.title !== 'Quota còn lại có thể sử dụng (%)') gridEl.title = 'Quota còn lại có thể sử dụng (%)';
    } else if (gridEl.hasAttribute('title')) {
      gridEl.removeAttribute('title');
    }

    const cols = gridEl.querySelectorAll('.quota-col');
    if (!q.isApi && cols.length === 2 && q.has5h && q.hasWeek) {
      patchCol(cols[0], false, q, acc);
      patchCol(cols[1], true, q, acc);
    } else if (!q.isApi && cols.length === 1 && q.isSingleCol) {
      patchCol(cols[0], q.hasWeek, q, acc);
    } else if (gridEl.innerHTML !== q.quotaGridContentHtml) {
      gridEl.innerHTML = q.quotaGridContentHtml;
    }

    // 2. Update SVG Rings
    const dividerEl = quotaRow.querySelector('.quota-claude-divider');
    const claudeGroup = quotaRow.querySelector('.quota-claude-group');

    if (q.claudeCirclesHtml) {
      if (claudeGroup && dividerEl) {
        let canPatchRings = true;
        const ring5h = claudeGroup.querySelector('.stroke-5h')?.closest('.quota-ring-item');
        const ringWeek = claudeGroup.querySelector('.stroke-week')?.closest('.quota-ring-item');
        /* [LOCKED: Argon đã gộp vào hạn mức chính, không cần patch ringArgon]
        const ringArgon = claudeGroup.querySelector('.stroke-argon')?.closest('.quota-ring-item') || claudeGroup.querySelector('.quota-ring-item.argon');
        if (Boolean(ringArgon) !== Boolean(q.rings.argonWeek?.show)) canPatchRings = false;
        */

        if (Boolean(ring5h) !== Boolean(q.rings.cGpt5h?.show)) canPatchRings = false;
        if (Boolean(ringWeek) !== Boolean(q.rings.cGptWeek?.show)) canPatchRings = false;

        if (canPatchRings) {
          patchSingleRing(ring5h, q.rings.cGpt5h);
          patchSingleRing(ringWeek, q.rings.cGptWeek);
          // [LOCKED: patchSingleRing(ringArgon, q.rings.argonWeek, 'argon');]
        } else {
          claudeGroup.innerHTML = q.ringsHtml;
        }
      } else {
        if (dividerEl) dividerEl.remove();
        if (claudeGroup) claudeGroup.remove();
        if (typeof quotaRow.insertAdjacentHTML === 'function') {
          quotaRow.insertAdjacentHTML('beforeend', q.claudeCirclesHtml);
        } else {
          const temp = document.createElement('div');
          temp.innerHTML = q.claudeCirclesHtml;
          const nodes = Array.from(temp.childNodes || temp.children || []);
          for (const node of nodes) quotaRow.appendChild(node);
        }
      }
    } else {
      if (dividerEl) dividerEl.remove();
      if (claudeGroup) claudeGroup.remove();
    }

    // 3. Update Cooldown Strip
    const existingStrip = card.querySelector('.quota-cooldown-strip');
    if (q.cooldownStrip) {
      if (existingStrip) existingStrip.innerHTML = q.cooldownStrip.replace(/^<div[^>]*>|<\/div>$/g, '');
      else if (quotaRow.insertAdjacentHTML) quotaRow.insertAdjacentHTML('afterend', q.cooldownStrip);
      else {
        const stripNode = parseSingleElement(q.cooldownStrip);
        if (stripNode && quotaRow.parentNode) quotaRow.parentNode.insertBefore(stripNode, quotaRow.nextSibling);
      }
    } else if (existingStrip) {
      existingStrip.remove();
    }

    // 4. Update Status Badge & Tier Tag
    const statusBadge = card.querySelector('.interactive-status-badge');
    const existingPinPill = card.querySelector('.acc-pin-pill');
    if (q.showActivePinPill) {
      if (!existingPinPill && statusBadge?.parentNode) {
        const pinPill = parseSingleElement('<span class="acc-tier-tag status-badge-sticky acc-pin-pill" title="Tài khoản Đang Dùng">ĐANG DÙNG</span>');
        if (pinPill) statusBadge.parentNode.insertBefore(pinPill, statusBadge);
      }
    } else if (existingPinPill) {
      existingPinPill.remove();
    }
    if (statusBadge) {
      const keepLoading = Boolean(statusBadge.classList?.contains?.('loading'));
      const keepCooling = Boolean(statusBadge.classList?.contains?.('cooling-down'));
      statusBadge.className = `interactive-status-badge ${q.badgeClass}${keepLoading ? ' loading' : ''}${keepCooling ? ' cooling-down' : ''}`;
      statusBadge.title = q.statusTitle;
      statusBadge.dataset.actionType = q.actionType;
      statusBadge.setAttribute?.('data-action-type', q.actionType);
      if (!keepLoading) {
        const defText = statusBadge.querySelector('.default-text');
        if (defText) defText.textContent = q.badgeLabel;
      }
      const hovText = statusBadge.querySelector('.hover-text');
      if (hovText) hovText.textContent = q.hoverAction;
    }
    const tierTag = [...(card.querySelectorAll?.('.acc-tier-tag') || []), card.querySelector('.acc-tier-tag')]
      .find(el => el && !el.classList?.contains?.('acc-pin-pill'));
    if (tierTag) {
      tierTag.className = `acc-tier-tag ${q.tierBadge.cls}`;
      tierTag.textContent = q.tierBadge.label;
    }

    // 5. Update Action Buttons & Card Meta
    const reloadBtn = card.querySelector('.btn-reload-card, [data-action="reload"]');
    if (reloadBtn) {
      reloadBtn.title = q.reloadBtnTitle;
      reloadBtn.dataset.userPrefix = q.effectivePrefix;
      reloadBtn.dataset.isNative = q.isNative ? '1' : '0';
      reloadBtn.dataset.isIde = q.isIdeMode ? '1' : '0';
      reloadBtn.setAttribute?.('data-user-prefix', q.effectivePrefix);
      reloadBtn.setAttribute?.('data-is-native', q.isNative ? '1' : '0');
      reloadBtn.setAttribute?.('data-is-ide', q.isIdeMode ? '1' : '0');
    }
    const resetBtn = card.querySelector('.btn-reset-session');
    if (resetBtn) {
      const resetTitle = q.isApi ? 'Làm mới cuộc trò chuyện API (Xóa Session cũ, dừng tiến trình và bắt đầu Chat mới)' : 'Làm mới cuộc trò chuyện trên Web (Xóa Session cũ, bắt đầu Chat mới)';
      if (resetBtn.title !== resetTitle) resetBtn.title = resetTitle;
      if (resetBtn.dataset?.resetInflight !== '1') {
        resetBtn.disabled = false;
        resetBtn.removeAttribute?.('disabled');
        resetBtn.removeAttribute?.('aria-disabled');
      }
    }

    card.classList.toggle('is-sticky-active', q.isSticky);
    card.classList.toggle('is-provider-pinned', Boolean(q.isProviderSticky));
    card.classList.toggle('is-native-live', q.isNative);
    card.dataset.accId = acc.id;
    card.setAttribute?.('data-acc-id', acc.id);
    card.account = acc;

    if (typeof window.updateAllCountdowns === 'function' && typeof document !== 'undefined') {
      window.updateAllCountdowns(card);
    }

    return true;
  }

  window.renderAccountCard = renderAccountCard;
  window.patchAccountCardQuota = patchAccountCardQuota;
  window.resolveAccountQuotaData = resolveAccountQuotaData;
  window.ACCOUNT_ICONS = ICONS;
})();
