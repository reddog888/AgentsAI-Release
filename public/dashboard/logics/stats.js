/**
 * Agents AI Local — Stats & Brain Sync Logic
 */
(() => {
  'use strict';

  let valTotalTokens, valTokensSummary, statReqsBadge, brainItems;
  let targetEmailInput = null;
  let targetChips = [];
  let btnApplyTarget = null;
  let isTargetSelectorInitialized = false;

  function initElements() {
    valTotalTokens = document.getElementById('val-total-tokens') || document.getElementById('val-total-requests');
    valTokensSummary = document.getElementById('val-tokens-summary');
    statReqsBadge = document.getElementById('stat-reqs-badge');
    brainItems = document.getElementById('brain-items');
  }

  let cachedVaultAccounts = [];

  function getSelectedTargetEmail() {
    return localStorage.getItem('antigravity_ide_target') || 'auto';
  }

  function setSelectedTargetEmail(email) {
    const val = (email || '').trim();
    localStorage.setItem('antigravity_ide_target', val || 'auto');
    updateTargetSelectorUI(val || 'auto');
  }

  function renderTargetChips(vaultAccounts = null) {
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
      const dotClass = acc.is_live_active ? 'chip-dot live' : 'chip-dot vault';
      const tagHtml = acc.is_live_active 
        ? `<span class="chip-tag live">IDE LIVE</span>`
        : `<span class="chip-tag vault">VAULT</span>`;
      const tip = acc.is_live_active 
        ? `${acc.email} (Đang Active trên Antigravity IDE)`
        : `${acc.email} (Đã lưu phiên trong Token Vault)`;

      html += `
        <button type="button" class="target-chip ${isActive ? 'active' : ''}" data-email="${escapeHtml(acc.email)}" title="${escapeHtml(tip)}">
          <span class="${dotClass}"></span> ${escapeHtml(acc.email)} ${tagHtml}
        </button>
      `;
    });

    // Nếu người dùng nhập một email bất kỳ chưa có trong vault, tạo chip tùy chọn
    if (currentTarget && currentTarget !== 'auto' && !renderedEmails.has(currentTarget.toLowerCase())) {
      html += `
        <button type="button" class="target-chip active" data-email="${escapeHtml(currentTarget)}" title="Mục tiêu tùy chọn: ${escapeHtml(currentTarget)}">
          <span class="chip-dot vault"></span> ${escapeHtml(currentTarget)} <span class="chip-tag vault">CHỌN</span>
        </button>
      `;
    }

    container.innerHTML = html;

    // Gắn sự kiện click cho từng chip
    targetChips = Array.from(container.querySelectorAll('.target-chip'));
    targetChips.forEach(chip => {
      chip.addEventListener('click', () => {
        const email = chip.getAttribute('data-email') || 'auto';
        setSelectedTargetEmail(email);
        fetchStats(true);
      });
    });
  }

  function updateTargetSelectorUI(target) {
    if (!targetEmailInput) {
      targetEmailInput = document.getElementById('ide-target-email-input');
      btnApplyTarget = document.getElementById('btn-apply-ide-target');
    }

    if (targetEmailInput) {
      targetEmailInput.value = (target === 'auto') ? '' : target;
    }

    renderTargetChips();
  }

  function initTargetSelector() {
    if (isTargetSelectorInitialized) return;
    targetEmailInput = document.getElementById('ide-target-email-input');
    btnApplyTarget = document.getElementById('btn-apply-ide-target');

    const container = document.getElementById('ide-target-chips');
    if (!targetEmailInput && !container) return;
    isTargetSelectorInitialized = true;

    const currentTarget = getSelectedTargetEmail();
    updateTargetSelectorUI(currentTarget);

    if (btnApplyTarget) {
      btnApplyTarget.addEventListener('click', () => {
        const val = targetEmailInput ? targetEmailInput.value.trim() : '';
        setSelectedTargetEmail(val || 'auto');
        fetchStats(true);
      });
    }

    if (targetEmailInput) {
      targetEmailInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const val = targetEmailInput.value.trim();
          setSelectedTargetEmail(val || 'auto');
          fetchStats(true);
        }
      });
    }
  }

  function renderIdeQuota(quota) {
    if (!quota) return;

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

    const isLiveLs = quota.source === 'live_language_server';
    const isLiveApi = quota.source === 'live_google_api';
    const isVault = quota.source === 'ide_vault';
    const isWebPool = quota.source === 'web_pool_active' || quota.source === 'active_pool_account';
    const isRemainingMode = isLiveLs || isLiveApi || isVault || isWebPool || quota.source === 'custom_target';

    // Cập nhật Title & Sub
    if (elTitle && quota.plan_name) {
      elTitle.innerText = `Antigravity IDE (${quota.plan_name})`;
    }
    if (elSub) {
      const emailText = quota.email ? `Tài khoản: ${quota.email}` : 'Antigravity Local Engine';
      let modeText = 'Cửa sổ trượt 5h & 7 ngày';
      if (isLiveLs) {
        modeText = 'Language Server API (IDE Live)';
      } else if (isLiveApi) {
        modeText = 'Google Cloud Code API (Live 100% Realtime)';
      } else if (isVault) {
        const activeNote = quota.ide_active_session && quota.ide_active_session.toLowerCase() !== (quota.email || '').toLowerCase()
          ? ` • [IDE đang mở: ${quota.ide_active_session}]`
          : '';
        modeText = `Token Vault (Snapshot)${activeNote}`;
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
        elSourceTag.innerText = 'VAULT';
        elSourceTag.className = 'acc-auth-tag mono vault-badge';
      } else if (isWebPool) {
        elSourceTag.innerText = 'ĐANG DÙNG';
        elSourceTag.className = 'acc-auth-tag mono';
      } else {
        elSourceTag.innerText = 'TARGET';
        elSourceTag.className = 'acc-auth-tag mono';
      }
    }

    // Cập nhật Tier Badge
    if (elTier) {
      const tierLabel = quota.tier === 'ultra' ? 'ULTRA' : (quota.tier === 'pro' ? 'PRO' : 'FREE');
      const tierClass = quota.tier === 'ultra' ? 'tier-badge-ultra' : (quota.tier === 'pro' ? 'tier-badge-pro' : 'tier-badge-free');
      elTier.innerText = tierLabel;
      elTier.className = `acc-tier-tag ${tierClass}`;
    }

    // Cập nhật Status
    if (elStatus) {
      if (isLiveLs || isLiveApi) {
        elStatus.innerText = 'LIVE';
        elStatus.className = 'status-badge-active';
      } else if (isVault) {
        elStatus.innerText = 'VAULT';
        elStatus.className = 'status-badge-vault';
      } else {
        elStatus.innerText = quota.status === 'active' || !quota.status ? 'ACTIVE' : 'IDLE';
        elStatus.className = (quota.status === 'active' || !quota.status) ? 'status-badge-active' : 'status-badge-disabled';
      }
    }

    // Helper xác định class màu sắc mức độ phần trăm
    // Chế độ Remaining: Còn nhiều là Safe (Xanh lá), còn ít là Warning/Danger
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

    // Chuẩn hóa dữ liệu tương thích cả rolling_5h và five_hour
    const q5h = quota.rolling_5h || quota.five_hour || {};
    const qWeek = quota.rolling_week || quota.weekly || {};

    const p5h = Math.min(100, Math.max(0, q5h.percentage ?? q5h.percent ?? 0));
    const pWeek = Math.min(100, Math.max(0, qWeek.percentage ?? qWeek.percent ?? 0));

    // 5h Quota Bar (Gemini Models)
    if (elPct5h) {
      elPct5h.innerText = `${p5h}%`;
      elPct5h.title = isRemainingMode ? `Dung lượng còn lại: ${p5h}% (Gemini Flash & Pro)` : `Đã dùng: ${p5h}%`;
      elPct5h.className = `quota-minimal-percent mono ${getPercentClass(p5h)}`;
    }
    if (elBar5h) {
      elBar5h.style.width = `${p5h}%`;
      elBar5h.className = `quota-minimal-bar ${getFillClass(p5h)}`;
    }
    if (elTime5h) {
      const resetTime = q5h.reset_time || q5h.reset_at;
      const resetText = q5h.reset_text || '';
      if (resetTime) {
        elTime5h.setAttribute('data-target', resetTime);
        elTime5h.classList.add('quota-countdown-live');
        if (typeof window.formatResetCountdown === 'function') {
          elTime5h.innerText = window.formatResetCountdown(resetTime);
        } else if (resetText) {
          elTime5h.innerText = resetText;
        } else {
          elTime5h.innerText = '5h';
        }
      } else if (resetText) {
        elTime5h.removeAttribute('data-target');
        elTime5h.classList.remove('quota-countdown-live');
        elTime5h.innerText = resetText;
      } else {
        elTime5h.removeAttribute('data-target');
        elTime5h.classList.remove('quota-countdown-live');
        elTime5h.innerText = '5h';
      }
    }

    // Weekly Quota Bar (Gemini Models)
    if (elPctWeek) {
      elPctWeek.innerText = `${pWeek}%`;
      elPctWeek.title = isRemainingMode ? `Dung lượng còn lại: ${pWeek}% (Gemini Models)` : `Đã dùng: ${pWeek}%`;
      elPctWeek.className = `quota-minimal-percent mono ${getPercentClass(pWeek)}`;
    }
    if (elBarWeek) {
      elBarWeek.style.width = `${pWeek}%`;
      elBarWeek.className = `quota-minimal-bar ${getFillClass(pWeek)}`;
    }
    if (elTimeWeek) {
      const resetTimeWeek = qWeek.reset_time || qWeek.reset_at;
      const resetTextWeek = qWeek.reset_text || '';
      if (resetTimeWeek) {
        elTimeWeek.setAttribute('data-target', resetTimeWeek);
        elTimeWeek.classList.add('quota-countdown-live');
        if (typeof window.formatResetCountdown === 'function') {
          elTimeWeek.innerText = window.formatResetCountdown(resetTimeWeek);
        } else if (resetTextWeek) {
          const cleanWeek = resetTextWeek.replace(/^(Đặt lại vào|Resets on)\s*/i, '').trim();
          elTimeWeek.innerText = cleanWeek || 'Tuần';
        } else {
          elTimeWeek.innerText = 'Tuần';
        }
      } else if (resetTextWeek) {
        elTimeWeek.removeAttribute('data-target');
        elTimeWeek.classList.remove('quota-countdown-live');
        const cleanWeek = resetTextWeek.replace(/^(Đặt lại vào|Resets on)\s*/i, '').trim();
        elTimeWeek.innerText = cleanWeek || 'Tuần';
      } else {
        elTimeWeek.removeAttribute('data-target');
        elTimeWeek.classList.remove('quota-countdown-live');
        elTimeWeek.innerText = 'Tuần';
      }
    }

    // Details & counters
    const elMetaSummary = document.getElementById('ide-meta-summary');
    const elClaudeQuota = document.getElementById('ide-claude-quota');
    if (quota.claude_gpt) {
      const c5h = quota.claude_gpt.five_hour?.percentage ?? 100;
      const cWeek = quota.claude_gpt.weekly?.percentage ?? 84;
      if (elClaudeQuota) {
        elClaudeQuota.innerText = `${c5h}% (5h) • ${cWeek}% (Tuần)`;
      }
      if (elMetaSummary) {
        elMetaSummary.innerHTML = `Claude & GPT: <strong style="color: var(--color-safe);">${c5h}%</strong> (5h) • <strong style="color: var(--color-safe);">${cWeek}%</strong> (Tuần) • Gemini: <strong>${p5h}%</strong> (5h) / <strong>${pWeek}%</strong> (Tuần)`;
        elMetaSummary.title = `Nhóm Claude & GPT: Claude 3.5 Sonnet, Claude Opus, GPT-OSS\n• 5 giờ: Còn ${c5h}%\n• Tuần: Còn ${cWeek}%\n(Hạn mức độc lập giữa nhóm Gemini và nhóm Claude & GPT)`;
      }
    } else if (elTotalPrompts) {
      elTotalPrompts.innerText = `${(quota.total_prompts || 0).toLocaleString()} prompts`;
    }

    if (elReqs5h) {
      const req5hVal = q5h.requests ?? 0;
      elReqs5h.innerText = req5hVal.toLocaleString();
    }
    if (elReqsWeek) {
      const reqWeekVal = qWeek.requests ?? 0;
      elReqsWeek.innerText = reqWeekVal.toLocaleString();
    }
    if (elLastActivity) {
      if (isRemainingMode) {
        elLastActivity.innerText = 'Đồng bộ trực tiếp';
      } else {
        const lastAct = quota.last_activity_at || quota.last_activity;
        if (lastAct) {
          const d = new Date(lastAct);
          elLastActivity.innerText = `Hoạt động: ${d.toLocaleTimeString('vi-VN')} ${d.toLocaleDateString('vi-VN')}`;
        } else {
          elLastActivity.innerText = 'Sẵn sàng';
        }
      }
    }
  }

  async function fetchStats(force = false) {
    initElements();
    initTargetSelector();
    try {
      const target = getSelectedTargetEmail();
      const params = new URLSearchParams();
      if (force) params.set('force', 'true');
      if (target && target !== 'auto') params.set('target_email', target);

      const qs = params.toString() ? `?${params.toString()}` : '';
      const url = `/api/dashboard/stats${qs}`;
      const res = await fetch(url);
      if (!res.ok) return;
      const data = await res.json();

      const totalReqs = data.totalRequests ?? data.total_requests ?? 0;
      const tokensIn = data.totalInputTokens ?? data.total_tokens_in ?? 0;
      const tokensOut = data.totalOutputTokens ?? data.total_tokens_out ?? 0;
      const totalTokens = data.total_tokens ?? (tokensIn + tokensOut);

      if (valTotalTokens) valTotalTokens.innerText = totalTokens.toLocaleString();
      if (statReqsBadge) statReqsBadge.innerText = `${totalReqs.toLocaleString()} reqs`;
      if (valTokensSummary) valTokensSummary.innerText = `${tokensIn.toLocaleString()} in / ${tokensOut.toLocaleString()} out`;

      if (data.ide_vault_accounts) {
        renderTargetChips(data.ide_vault_accounts);
      }
      if (data.ide_quota) {
        renderIdeQuota(data.ide_quota);
      }
    } catch (err) {
      console.warn('Lỗi đồng bộ stats:', err);
    }
  }

  async function fetchBrainData() {
    initElements();
    initTargetSelector();
    try {
      const target = getSelectedTargetEmail();
      const params = new URLSearchParams();
      if (target && target !== 'auto') params.set('target_email', target);
      const qs = params.toString() ? `?${params.toString()}` : '';

      const res = await fetch(`/api/dashboard/brain${qs}`);
      if (!res.ok) return;
      const data = await res.json();
      const convs = data.conversations || [];

      if (data.ide_vault_accounts) {
        renderTargetChips(data.ide_vault_accounts);
      }
      if (data.ide_quota) {
        renderIdeQuota(data.ide_quota);
      }

      if (!brainItems) return;

      if (convs.length === 0) {
        brainItems.innerHTML = '<div class="loading-box">Chưa phát hiện phiên đàm thoại nào trong Brain.</div>';
        return;
      }

      brainItems.innerHTML = convs.map(c => {
        const id = typeof c === 'string' ? c : (c.id || '');
        const title = typeof c === 'string' ? `Phiên #${c.slice(0, 8)}` : (c.title || `Phiên #${id.slice(0, 8)}`);
        const timeStr = c.updatedAt ? new Date(c.updatedAt).toLocaleString('vi-VN') : 'Sẵn sàng';

        return `
          <div class="brain-item" style="display: flex; justify-content: space-between; align-items: center; gap: 1rem;">
            <div style="display: flex; flex-direction: column; gap: 0.25rem; min-width: 0;">
              <span style="font-weight: 600; font-size: 0.88rem; color: var(--text-main); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${escapeHtml(title)}">
                ${escapeHtml(title)}
              </span>
              <span class="mono text-muted" style="font-size: 0.7rem;">ID: ${escapeHtml(id.slice(0, 8))}...</span>
            </div>
            <span class="text-muted" style="font-size: 0.75rem; white-space: nowrap; flex-shrink: 0;">${timeStr}</span>
          </div>
        `;
      }).join('');
    } catch (err) {
      if (brainItems) brainItems.innerHTML = '<div class="loading-box">Không thể đọc thư mục Brain Antigravity.</div>';
    }
  }

  window.fetchStats = fetchStats;
  window.fetchBrainData = fetchBrainData;
  window.dashboardFetchStats = fetchStats;
  window.renderIdeQuota = renderIdeQuota;
  window.renderTargetChips = renderTargetChips;
})();

