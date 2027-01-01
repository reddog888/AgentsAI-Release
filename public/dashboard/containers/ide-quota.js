/**
 * Agents AI Local — IDE Quota Cockpit Container
 * Render giao diện Quota thời gian thực của Antigravity IDE & Bộ chọn tài khoản Token Vault.
 */
(() => {
  'use strict';

  const escapeHtml = window.escapeHtml || (s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m])));
  const quotaResetTitle = window.formatQuotaResetTitle || (q => q?.reset_text || 'Chưa có thời điểm reset');
  let cachedVaultAccounts = [];
  let isTargetSelectorInitialized = false;

  function getSelectedTargetEmail() {
    return localStorage.getItem('antigravity_ide_target') || 'auto';
  }

  function setSelectedTargetEmail(email) {
    const val = (email || '').trim();
    localStorage.setItem('antigravity_ide_target', val || 'auto');
    updateTargetSelectorUI(val || 'auto');
  }

  function renderTargetChips(vaultAccounts = null, onSelect = null) {
    if (Array.isArray(vaultAccounts)) {
      cachedVaultAccounts = vaultAccounts;
    }

    const container = document.getElementById('ide-target-chips');
    if (!container) return;

    const currentTarget = getSelectedTargetEmail();
    let html = `<span class="chip-label">Tài khoản:</span>`;

    // Auto chip (Luôn có ở vị trí đầu)
    const isAutoActive = !currentTarget || currentTarget === 'auto';
    html += `
      <button type="button" class="target-chip ${isAutoActive ? 'active' : ''}" data-email="auto" title="Tự động theo tài khoản Đang Dùng trên Web Local">
        <span class="chip-dot"></span> Auto (Web Local Đang Dùng)
      </button>
    `;

    const renderedEmails = new Set(['auto']);

    cachedVaultAccounts.forEach(acc => {
      if (!acc.email) return;
      const lower = acc.email.toLowerCase();
      if (renderedEmails.has(lower)) return;
      renderedEmails.add(lower);

      const isActive = currentTarget && currentTarget.toLowerCase() === lower;
      const isNativeActive = acc.is_live_active === true || acc.is_live === true;
      const dotClass = isNativeActive ? 'chip-dot live' : 'chip-dot vault';
      const tagHtml = isNativeActive
        ? `<span class="chip-tag live">IDE LIVE</span>`
        : `<span class="chip-tag vault">VAULT</span>`;
      const tip = isNativeActive
        ? `${acc.email} (Đang Active trên Antigravity IDE)`
        : `${acc.email} (Đã lưu phiên trong Token Vault)`;

      html += `
        <button type="button" class="target-chip ${isActive ? 'active' : ''}" data-email="${escapeHtml(acc.email)}" title="${escapeHtml(tip)}">
          <span class="${dotClass}"></span> ${escapeHtml(acc.email)} ${tagHtml}
        </button>
      `;
    });

    if (currentTarget && currentTarget !== 'auto' && !renderedEmails.has(currentTarget.toLowerCase())) {
      html += `
        <button type="button" class="target-chip active" data-email="${escapeHtml(currentTarget)}" title="Mục tiêu tùy chọn: ${escapeHtml(currentTarget)}">
          <span class="chip-dot vault"></span> ${escapeHtml(currentTarget)} <span class="chip-tag vault">CHỌN</span>
        </button>
      `;
    }

    container.innerHTML = html;

    const chips = Array.from(container.querySelectorAll('.target-chip'));
    chips.forEach(chip => {
      chip.addEventListener('click', () => {
        const email = chip.getAttribute('data-email') || 'auto';
        setSelectedTargetEmail(email);
        if (typeof onSelect === 'function') {
          onSelect(email);
        } else if (typeof window.fetchStats === 'function') {
          window.fetchStats();
        }
      });
    });
  }

  function updateTargetSelectorUI(target) {
    const targetEmailInput = document.getElementById('ide-target-email-input');
    if (targetEmailInput) {
      targetEmailInput.value = (target === 'auto') ? '' : target;
    }
    renderTargetChips();
  }

  function initTargetSelector(onApply) {
    if (isTargetSelectorInitialized) return;
    const targetEmailInput = document.getElementById('ide-target-email-input');
    const btnApplyTarget = document.getElementById('btn-apply-ide-target');
    const container = document.getElementById('ide-target-chips');

    if (!targetEmailInput && !container) return;
    isTargetSelectorInitialized = true;

    const currentTarget = getSelectedTargetEmail();
    updateTargetSelectorUI(currentTarget);

    const handleApply = () => {
      const val = targetEmailInput ? targetEmailInput.value.trim() : '';
      setSelectedTargetEmail(val || 'auto');
      if (typeof onApply === 'function') {
        onApply(val || 'auto');
      } else if (typeof window.fetchStats === 'function') {
        window.fetchStats();
      }
    };

    if (btnApplyTarget) btnApplyTarget.addEventListener('click', handleApply);
    if (targetEmailInput) {
      targetEmailInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleApply();
        }
      });
    }
  }

  /** @param {object} quota - Quota Gemini IDE; dữ liệu cũ phải trở thành N/A. */
  function renderIdeQuota(quota) {
    if (!quota) return;
    if (quota.source && window.normalizeGeminiIdeQuota) quota = window.normalizeGeminiIdeQuota(quota);

    const elTier = document.getElementById('ide-quota-tier');
    const elStatus = document.getElementById('ide-quota-status');
    const elTitle = document.getElementById('ide-quota-title');
    const elSub = document.getElementById('ide-quota-sub');
    const elPct5h = document.getElementById('ide-pct-5h');
    const elBar5h = document.getElementById('ide-bar-5h');
    const elTime5h = document.getElementById('ide-time-5h');
    const elPctWeek = document.getElementById('ide-pct-week');
    const elBarWeek = document.getElementById('ide-bar-week');
    const elTimeWeek = document.getElementById('ide-time-week');
    const elTotalPrompts = document.getElementById('ide-total-prompts');
    const elReqs5h = document.getElementById('ide-requests-5h');
    const elReqsWeek = document.getElementById('ide-requests-week');
    const elLastActivity = document.getElementById('ide-last-activity');
    for (const [ids, quotaWindow] of [
      [['ide-pct-5h', 'ide-bar-5h', 'ide-time-5h'], quota.rolling_5h],
      [['ide-pct-week', 'ide-bar-week', 'ide-time-week'], quota.rolling_week],
      [['ring-5h-val', 'ring-5h-circle', 'ring-5h-sub'], quota.claude_gpt?.five_hour],
      [['ring-week-val', 'ring-week-circle', 'ring-week-sub'], quota.claude_gpt?.weekly],
    ]) {
      for (const id of ids) {
        const element = document.getElementById(id);
        if (element) element.setAttribute('title', quotaResetTitle(quotaWindow));
      }
    }

    const isLiveLs = quota.source === 'live_language_server';
    const isLiveApi = quota.source === 'live_google_api';
    const isVault = quota.source === 'ide_quota_unavailable';
    const isWebPool = quota.source === 'web_pool_active' || quota.source === 'active_pool_account';
    const isRemainingMode = isLiveLs || isLiveApi || isVault || isWebPool || quota.source === 'custom_target';

    if (elTitle && quota.plan_name) {
      elTitle.innerText = `Antigravity IDE (${quota.plan_name})`;
    }
    if (elSub) {
      const emailText = quota.email ? `Tài khoản: ${quota.email}` : 'Antigravity Local Engine';
      let modeText = 'Cửa sổ trượt 5h & 7 ngày';
      if (isLiveLs) {
        const hostTag = quota.ide_host === 'antigravity_ide' ? 'Antigravity IDE'
          : quota.ide_host === 'vscode_extension' ? 'GG Anti (VS Code)'
          : quota.ide_host === 'app' ? 'Antigravity App' : 'IDE Live';
        modeText = `Language Server API (${hostTag})`;
      } else if (isLiveApi) {
        modeText = 'Google Cloud Code API (Live 100% Realtime)';
      } else if (isVault) {
        const activeNote = quota.ide_active_session && quota.ide_active_session.toLowerCase() !== (quota.email || '').toLowerCase()
          ? ` • [IDE đang mở: ${quota.ide_active_session}]`
          : '';
        modeText = quota.refresh_error === 'NATIVE_SWITCH_UNCONFIRMED'
          ? 'Chưa xác nhận chuyển tài khoản Native'
          : `Chưa có Quota Live${activeNote}`;
      } else if (isWebPool) {
        modeText = 'Tài Khoản Đang Dùng (Web Local)';
      } else if (quota.source === 'custom_target') {
        modeText = 'Tài Khoản Chỉ Định (Target)';
      }
      elSub.innerText = `${emailText} • ${modeText}`;
    }

    const elSourceTag = document.getElementById('ide-quota-source-tag');
    if (elSourceTag) {
      if (isLiveLs) {
        elSourceTag.innerText = 'LS LIVE';
        elSourceTag.className = 'acc-auth-tag mono';
      } else if (isLiveApi) {
        elSourceTag.innerText = 'LIVE 100%';
        elSourceTag.className = 'acc-auth-tag mono live-api-badge';
      } else if (isVault) {
        elSourceTag.innerText = 'N/A';
        elSourceTag.className = 'acc-auth-tag mono vault-badge';
      } else if (isWebPool) {
        elSourceTag.innerText = 'ĐANG DÙNG';
        elSourceTag.className = 'acc-auth-tag mono';
      } else {
        elSourceTag.innerText = 'TARGET';
        elSourceTag.className = 'acc-auth-tag mono';
      }
    }

    if (elTier) {
      const tierLabel = quota.tier === 'ultra' ? 'ULTRA' : (quota.tier === 'pro' ? 'PRO' : 'FREE');
      const tierClass = quota.tier === 'ultra' ? 'tier-badge-ultra' : (quota.tier === 'pro' ? 'tier-badge-pro' : 'tier-badge-free');
      elTier.innerText = tierLabel;
      elTier.className = `acc-tier-tag ${tierClass}`;
    }

    if (elStatus) {
      if (isLiveLs || isLiveApi) {
        elStatus.innerText = 'LIVE';
        elStatus.className = 'status-badge-active';
      } else if (isVault) {
        if (quota.refresh_error === 'NATIVE_SWITCH_UNCONFIRMED') {
          elStatus.innerText = 'CHƯA XÁC NHẬN';
          elStatus.className = 'status-badge-disabled';
        } else {
          elStatus.innerText = 'HẾT HẠN';
          elStatus.className = 'status-badge-expired';
        }
      } else {
        elStatus.innerText = quota.status === 'active' || !quota.status ? 'ACTIVE' : 'IDLE';
        elStatus.className = (quota.status === 'active' || !quota.status) ? 'status-badge-active' : 'status-badge-disabled';
      }
    }

    const getPercentClass = (pct) => {
      if (isRemainingMode) {
        if (pct <= 15) return 'quota-pct-danger';
        if (pct <= 30) return 'quota-pct-warn';
        return 'quota-pct-safe';
      }
      if (pct >= 90) return 'quota-pct-danger';
      if (pct >= 80) return 'quota-pct-warn';
      return 'quota-pct-safe';
    };

    const getFillClass = (pct) => {
      if (isRemainingMode) {
        if (pct <= 15) return 'quota-fill-danger';
        if (pct <= 30) return 'quota-fill-warn';
        return 'quota-fill-safe';
      }
      if (pct >= 90) return 'quota-fill-danger';
      if (pct >= 80) return 'quota-fill-warn';
      return 'quota-fill-safe';
    };

    if (quota.rolling_5h) {
      const hasMeasurement = Number.isFinite(quota.rolling_5h.percentage);
      const p5 = Math.min(100, Math.max(0, quota.rolling_5h.percentage || 0));
      if (elPct5h) {
        elPct5h.innerText = hasMeasurement ? `${p5}%` : 'N/A';
        elPct5h.className = `stat-num mono ${getPercentClass(p5)}`;
      }
      if (elBar5h) {
        elBar5h.style.width = `${p5}%`;
        elBar5h.className = `progress-fill ${getFillClass(p5)}`;
      }
      if (elTime5h) {
        const resetLabel = quota.rolling_5h.reset_text ? `Reset: ${quota.rolling_5h.reset_text}` : 'Đang cập nhật...';
        elTime5h.innerText = resetLabel;
      }
    }

    if (quota.rolling_week) {
      const hasMeasurement = Number.isFinite(quota.rolling_week.percentage);
      const pw = Math.min(100, Math.max(0, quota.rolling_week.percentage || 0));
      if (elPctWeek) {
        elPctWeek.innerText = hasMeasurement ? `${pw}%` : 'N/A';
        elPctWeek.className = `stat-num mono ${getPercentClass(pw)}`;
      }
      if (elBarWeek) {
        elBarWeek.style.width = `${pw}%`;
        elBarWeek.className = `progress-fill ${getFillClass(pw)}`;
      }
      if (elTimeWeek) {
        const resetLabel = quota.rolling_week.reset_text ? `Reset: ${quota.rolling_week.reset_text}` : 'Đang cập nhật...';
        elTimeWeek.innerText = resetLabel;
      }
    }

    // Claude & GPT 3P Vòng tròn SVG Quota
    const cGpt = quota.claude_gpt;
    const ring5hVal = document.getElementById('ring-5h-val');
    const ringWeekVal = document.getElementById('ring-week-val');
    const ring5hCircle = document.getElementById('ring-5h-circle');
    const ringWeekCircle = document.getElementById('ring-week-circle');
    const ring5hSub = document.getElementById('ring-5h-sub');
    const ringWeekSub = document.getElementById('ring-week-sub');

    if (cGpt) {
      const has5h = Number.isFinite(cGpt.five_hour?.percentage);
      const hasWeek = Number.isFinite(cGpt.weekly?.percentage);
      const c5hPct = has5h ? Math.min(100, Math.max(0, cGpt.five_hour.percentage)) : 0;
      const cWeekPct = hasWeek ? Math.min(100, Math.max(0, cGpt.weekly.percentage)) : 0;
      const CIRCUMFERENCE = 100.53; // 2 * PI * 16

      if (ring5hVal) ring5hVal.innerText = has5h ? `${c5hPct}%` : 'N/A';
      if (ring5hCircle) {
        const offset = CIRCUMFERENCE - (c5hPct / 100) * CIRCUMFERENCE;
        ring5hCircle.style.strokeDashoffset = offset;
        ring5hCircle.setAttribute('class', `ring-progress-circle ${getFillClass(c5hPct)}`);
      }
      if (ring5hSub && cGpt.five_hour?.reset_text) {
        ring5hSub.innerText = cGpt.five_hour.reset_text;
      }

      if (ringWeekVal) ringWeekVal.innerText = hasWeek ? `${cWeekPct}%` : 'N/A';
      if (ringWeekCircle) {
        const offset = CIRCUMFERENCE - (cWeekPct / 100) * CIRCUMFERENCE;
        ringWeekCircle.style.strokeDashoffset = offset;
        ringWeekCircle.setAttribute('class', `ring-progress-circle ${getFillClass(cWeekPct)}`);
      }
      if (ringWeekSub && cGpt.weekly?.reset_text) {
        ringWeekSub.innerText = cGpt.weekly.reset_text.replace(/^(Đặt lại vào|Resets on)\s*/i, '').trim();
      }
    }

    if (elTotalPrompts && quota.total_prompts !== undefined) {
      elTotalPrompts.innerText = quota.total_prompts;
    }
    if (elReqs5h && quota.rolling_5h?.requests !== undefined) {
      elReqs5h.innerText = quota.rolling_5h.requests;
    }
    if (elReqsWeek && quota.rolling_week?.requests !== undefined) {
      elReqsWeek.innerText = quota.rolling_week.requests;
    }
    if (elLastActivity && quota.last_activity) {
      elLastActivity.innerText = quota.last_activity;
    }
  }

  window.renderIdeQuota = renderIdeQuota;
  window.renderTargetChips = renderTargetChips;
  window.initTargetSelector = initTargetSelector;
  window.getSelectedTargetEmail = getSelectedTargetEmail;
  window.setSelectedTargetEmail = setSelectedTargetEmail;
})();
