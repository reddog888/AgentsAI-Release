/**
 * Agents AI Local — Account Pool, Quota & Interactive Cards Logic
 */
(() => {
  'use strict';

  // Cooldown / Anti-spam tracking for account badge clicks (accountId -> timestamp)
  const accountActionCooldowns = new Map();
  const BADGE_COOLDOWN_MS = 600;

  // Quản lý chế độ hiển thị / cơ chế sử dụng của tài khoản: 'web' hoặc 'ide'
  const accountModeMap = new Map();
  const getAccountMode = (accId) => accountModeMap.get(accId) || localStorage.getItem(`acc_mode_${accId}`) || 'web';
  const setAccountMode = (accId, mode) => {
    accountModeMap.set(accId, mode);
    try {
      localStorage.setItem(`acc_mode_${accId}`, mode);
    } catch { }
  };
  window.getAccountMode = getAccountMode;
  window.setAccountMode = setAccountMode;

  let cachedAccounts = [];
  window.cachedAccounts = cachedAccounts;

  async function fetchAccounts() {
    const poolGemini = document.getElementById('pool-gemini');
    const poolClaude = document.getElementById('pool-claude');
    const poolOpenai = document.getElementById('pool-openai');

    try {
      const res = await fetch('/api/accounts');
      if (!res.ok) throw new Error('API accounts không khả dụng');
      const data = await res.json();
      const accounts = Array.isArray(data) ? data : (data.accounts || []);
      cachedAccounts = accounts;
      window.cachedAccounts = accounts;

      renderAccounts(accounts);
    } catch (err) {
      console.warn('Lỗi tải danh sách tài khoản:', err);
      const errHtml = '<div class="loading-box">Không thể tải dữ liệu tài khoản từ Bridge Server.</div>';
      if (poolGemini) poolGemini.innerHTML = errHtml;
      if (poolClaude) poolClaude.innerHTML = errHtml;
      if (poolOpenai) poolOpenai.innerHTML = errHtml;
    }
  }

  function renderAccounts(accounts) {
    const poolGemini = document.getElementById('pool-gemini');
    const poolClaude = document.getElementById('pool-claude');
    const poolOpenai = document.getElementById('pool-openai');
    const valAccountsCount = document.getElementById('val-accounts-count');
    const valCooldownCount = document.getElementById('val-cooldown-count');
    const statActiveBadge = document.getElementById('stat-active-badge');

    if (poolGemini) poolGemini.innerHTML = '';
    if (poolClaude) poolClaude.innerHTML = '';
    if (poolOpenai) poolOpenai.innerHTML = '';

    let activeCount = 0;
    let cooldownCount = 0;

    accounts.forEach(acc => {
      const status = (acc.status || '').toLowerCase();
      const isCooldown = status === 'cooldown' || acc.isCooldown;
      const isSticky = acc.is_sticky === true || acc.is_active_sticky === true;

      if (isCooldown) cooldownCount++;
      else if (status === 'active') activeCount++;

      let badgeClass = 'status-badge-active';
      let badgeLabel = 'ACTIVE';
      let hoverAction = 'SỬ DỤNG';
      let actionType = 'switch';

      if (acc.status === 'disabled') {
        badgeClass = 'status-badge-disabled';
        badgeLabel = 'TẠM DỪNG';
        hoverAction = 'KÍCH HOẠT';
        actionType = 'toggle';
      } else if (acc.status === 'expired') {
        badgeClass = 'status-badge-expired';
        badgeLabel = 'HẾT HẠN COOKIE';
        hoverAction = 'ĐỒNG BỘ LẠI';
        actionType = 'reset-cooldown';
      } else if (isSticky) {
        badgeClass = 'status-badge-sticky';
        badgeLabel = 'ĐANG DÙNG';
        hoverAction = 'HỦY GHIM';
        actionType = 'toggle-sticky';
      } else if (isCooldown) {
        badgeClass = 'status-badge-cooldown';
        badgeLabel = 'COOLDOWN';
        hoverAction = 'PHỤC HỒI';
        actionType = 'reset-cooldown';
      }

      const provider = (acc.provider || 'gemini').toLowerCase();
      const isGemini = provider === 'gemini';
      const isCookie = acc.auth_type === 'cli_token' || acc.auth_type === 'cookie';
      const currentMode = getAccountMode(acc.id); // 'web' | 'ide'

      // Mode Badge: Nút tương tác chuyển đổi Web <-> IDE khi hover
      let modeBadgeHtml = '';
      if (isGemini) {
        const isIdeMode = currentMode === 'ide';
        const modeBadgeClass = isIdeMode ? 'mode-badge-ide' : 'mode-badge-web';
        const modeDefaultText = isIdeMode ? 'IDE' : 'WEB';
        const modeHoverText = isIdeMode ? 'WEB' : 'IDE';
        const modeTitle = `Đang ở chế độ ${isIdeMode ? 'IDE' : 'Web'}. Click để chuyển sang ${isIdeMode ? 'Web' : 'IDE'}`;

        modeBadgeHtml = `
          <span class="interactive-mode-badge ${modeBadgeClass}" title="${modeTitle}" data-acc-id="${escapeHtml(acc.id)}">
            <span class="default-text">${modeDefaultText}</span>
            <span class="hover-text">${modeHoverText}</span>
          </span>
        `;
      } else {
        const authBadge = isCookie ? 'Web' : 'API';
        modeBadgeHtml = `<span class="acc-auth-tag mono">${authBadge}</span>`;
      }

      // Quota Data: Lấy chính xác Quota theo chế độ (Web vs IDE)
      const isIdeMode = isGemini && currentMode === 'ide';
      let detectedTier = 'free';
      let tierBadgeClass = 'tier-badge-free';
      let tierBadgeLabel = 'FREE';

      let pct5h = 0;
      let pctWeek = 0;
      let reset5hText = '';
      let resetWeekText = '';
      let target5hTimestamp = null;
      let emailSubText = acc.user_prefix ? ` • <span style="color:var(--text-accent);font-weight:600">${escapeHtml(acc.user_prefix)}</span>` : '';

      if (isIdeMode) {
        if (acc.ide_quota) {
          const ideQ = acc.ide_quota;
          detectedTier = (ideQ.tier || 'pro').toLowerCase();
          tierBadgeClass = detectedTier === 'ultra' ? 'tier-badge-ultra' : (detectedTier === 'pro' ? 'tier-badge-pro' : 'tier-badge-free');
          tierBadgeLabel = detectedTier === 'ultra' ? 'ULTRA' : (detectedTier === 'pro' ? 'PRO' : 'FREE');

          pct5h = Math.min(100, Math.max(0, ideQ.rolling_5h?.percentage ?? 100));
          pctWeek = Math.min(100, Math.max(0, ideQ.rolling_week?.percentage ?? 100));
          reset5hText = ideQ.rolling_5h?.reset_text || '5h';
          resetWeekText = ideQ.rolling_week?.reset_text || 'Tuần';
          target5hTimestamp = ideQ.rolling_5h?.reset_time || null;

          if (ideQ.email) {
            emailSubText = ` • <span style="color:#38bdf8;font-weight:600">${escapeHtml(ideQ.email)}</span>`;
          }
        } else {
          // Tài khoản chưa có token trong Token Vault
          detectedTier = 'free';
          tierBadgeClass = 'tier-badge-free';
          tierBadgeLabel = 'CHƯA LƯU';
          pct5h = 0;
          pctWeek = 0;
          reset5hText = 'Chưa có Token';
          resetWeekText = 'Chưa có Token';
          emailSubText = ` • <span style="color:#94a3b8;font-size:0.68rem;">(Chưa lưu Token Vault)</span>`;
        }
      } else {
        // Chế độ Web Quota mặc định
        const quota = acc.quota || {
          tier: 'pro',
          rolling_5h: { requests: 0, tokens: 0, percentage: 0, cap_requests: 200, cap_tokens: 200000 },
          rolling_week: { requests: 0, tokens: 0, percentage: 0, cap_requests: 2500, cap_tokens: 2500000 },
        };
        detectedTier = (acc.detected_tier || quota.tier || 'free').toLowerCase();

        if (provider === 'claude') {
          if (detectedTier.includes('20') || detectedTier === 'ultra' || detectedTier === 'team') {
            tierBadgeClass = 'tier-badge-ultra';
            tierBadgeLabel = 'x20';
          } else if (detectedTier.includes('5') || detectedTier === 'pro') {
            tierBadgeClass = 'tier-badge-pro';
            tierBadgeLabel = 'x5';
          } else {
            tierBadgeClass = 'tier-badge-free';
            tierBadgeLabel = 'FREE';
          }
        } else if (provider === 'openai' || provider === 'gpt') {
          if (detectedTier.includes('20') || detectedTier === 'ultra' || detectedTier === 'team') {
            tierBadgeClass = 'tier-badge-ultra';
            tierBadgeLabel = 'x20';
          } else if (detectedTier.includes('5') || detectedTier === 'pro') {
            tierBadgeClass = 'tier-badge-pro';
            tierBadgeLabel = 'x5';
          } else {
            tierBadgeClass = 'tier-badge-free';
            tierBadgeLabel = 'FREE';
          }
        } else {
          // Gemini
          if (detectedTier === 'pro' || detectedTier.includes('5')) {
            tierBadgeClass = 'tier-badge-pro';
            tierBadgeLabel = 'PRO';
          } else if (detectedTier === 'ultra' || detectedTier.includes('20')) {
            tierBadgeClass = 'tier-badge-ultra';
            tierBadgeLabel = 'ULTRA';
          } else if (detectedTier === 'enterprise') {
            tierBadgeClass = 'tier-badge-enterprise';
            tierBadgeLabel = 'WORKSPACE';
          } else {
            tierBadgeClass = 'tier-badge-free';
            tierBadgeLabel = 'FREE';
          }
        }

        pct5h = Math.min(100, Math.max(0, quota.rolling_5h?.percentage || 0));
        pctWeek = Math.min(100, Math.max(0, quota.rolling_week?.percentage || 0));
        reset5hText = quota.rolling_5h?.reset_text || '';
        resetWeekText = quota.rolling_week?.reset_text || '';
        const isLive = quota.source === 'live';
        target5hTimestamp = isLive && reset5hText ? parseLiveResetTime(reset5hText) : null;
      }

      const getTierClass = (p) => {
        if (acc.status === 'cooldown' || acc.status === 'expired') return { fill: 'quota-fill-cooldown', pct: 'quota-pct-cooldown', tier: 'is-cooldown' };
        if (isIdeMode) {
          // IDE mode: % còn lại (100% là đầy/an toàn, <=15% là critical)
          if (p <= 15) return { fill: 'quota-fill-critical', pct: 'quota-pct-critical', tier: 'is-critical' };
          if (p <= 30) return { fill: 'quota-fill-warning', pct: 'quota-pct-warning', tier: 'is-warning' };
          return { fill: 'quota-fill-safe', pct: 'quota-pct-safe', tier: 'is-safe' };
        }
        // Web mode: % đã dùng (0% là an toàn, >=85% là warning, >=92% là critical)
        const critThreshold = (detectedTier === 'pro' || detectedTier === 'ultra') ? 92 : 85;
        const warnThreshold = (detectedTier === 'pro' || detectedTier === 'ultra') ? 75 : 65;
        if (p >= critThreshold) return { fill: 'quota-fill-critical', pct: 'quota-pct-critical', tier: 'is-critical' };
        if (p >= warnThreshold) return { fill: 'quota-fill-warning', pct: 'quota-pct-warning', tier: 'is-warning' };
        return { fill: 'quota-fill-safe', pct: 'quota-pct-safe', tier: 'is-safe' };
      };

      const tier5h = getTierClass(pct5h);
      const tierWeek = getTierClass(pctWeek);

      // Ultra-Minimal Dual Quota: 1 hàng 2 cột (Cột 1: 5h / Cột 2: Tuần)
      let time5hHtml = `<span class="quota-minimal-time" title="Hạn mức 5 giờ">5h</span>`;
      if (isCooldown && acc.cooldown_until) {
        time5hHtml = `<span class="quota-minimal-time quota-countdown-live" data-target="${acc.cooldown_until}">5h (tính...)</span>`;
      } else if (target5hTimestamp) {
        time5hHtml = `<span class="quota-minimal-time quota-countdown-live" data-target="${target5hTimestamp}" title="${escapeHtml(reset5hText)}">5h</span>`;
      } else if (reset5hText && reset5hText !== '5h') {
        time5hHtml = `<span class="quota-minimal-time" title="${escapeHtml(reset5hText)}">5h</span>`;
      }

      let timeWeekHtml = `<span class="quota-minimal-time time-week" title="Hạn mức tuần">Tuần</span>`;
      if (resetWeekText && resetWeekText !== 'Tuần') {
        timeWeekHtml = `<span class="quota-minimal-time time-week" title="${escapeHtml(resetWeekText)}">Tuần</span>`;
      }

      let cooldownStrip = '';
      if (isCooldown && acc.cooldown_until) {
        const remMs = Math.max(0, acc.cooldown_until - Date.now());
        const m = Math.floor(remMs / 60000);
        const s = Math.floor((remMs % 60000) / 1000);
        cooldownStrip = `<div class="quota-cooldown-strip"><span>⏳</span> Cooldown: hồi phục sau ${m}m ${s}s</div>`;
      }

      const pct5hDisplay = (isIdeMode && !acc.ide_quota) ? 'N/A' : `${pct5h}%`;
      const pctWeekDisplay = (isIdeMode && !acc.ide_quota) ? 'N/A' : `${pctWeek}%`;
      const bar5hWidth = (isIdeMode && !acc.ide_quota) ? 0 : pct5h;
      const barWeekWidth = (isIdeMode && !acc.ide_quota) ? 0 : pctWeek;

      // 2 Vòng tròn SVG nhỏ cho Claude & GPT 3P Quota (khi ở chế độ IDE có dữ liệu)
      let claudeCirclesHtml = '';
      if (isIdeMode && acc.ide_quota?.claude_gpt) {
        const cGpt = acc.ide_quota.claude_gpt;
        const c5hPct = Math.min(100, Math.max(0, cGpt.five_hour?.percentage ?? 100));
        const cWeekPct = Math.min(100, Math.max(0, cGpt.weekly?.percentage ?? 100));
        const c5hReset = cGpt.five_hour?.reset_text || '5h';
        const cWeekReset = cGpt.weekly?.reset_text ? cGpt.weekly.reset_text.replace(/^(Đặt lại vào|Resets on)\s*/i, '').trim() : 'Tuần';
        const tierC5h = getTierClass(c5hPct);
        const tierCWeek = getTierClass(cWeekPct);
        const offset5h = (87.964 * (1 - c5hPct / 100)).toFixed(2);
        const offsetWeek = (87.964 * (1 - cWeekPct / 100)).toFixed(2);

        claudeCirclesHtml = `
          <div class="quota-claude-divider" title="Nhóm Claude & GPT 3P Models"></div>
          <div class="quota-claude-group" title="Claude & GPT 3P Models (Sonnet • Opus • GPT)">
            <div class="quota-ring-item ${tierC5h.tier}" title="Claude & GPT (5h): ${c5hPct}% (${escapeHtml(c5hReset)})">
              <div class="quota-ring-visual">
                <svg class="quota-ring-svg" viewBox="0 0 36 36" aria-hidden="true">
                  <circle class="quota-ring-bg" cx="18" cy="18" r="14"></circle>
                  <circle class="quota-ring-stroke stroke-5h" cx="18" cy="18" r="14" style="stroke-dashoffset: ${offset5h};"></circle>
                </svg>
                <span class="quota-ring-val mono">${c5hPct}%</span>
              </div>
              <span class="quota-ring-sub">5h</span>
            </div>
            <div class="quota-ring-item ${tierCWeek.tier}" title="Claude & GPT (Tuần): ${cWeekPct}% (${escapeHtml(cWeekReset)})">
              <div class="quota-ring-visual">
                <svg class="quota-ring-svg" viewBox="0 0 36 36" aria-hidden="true">
                  <circle class="quota-ring-bg" cx="18" cy="18" r="14"></circle>
                  <circle class="quota-ring-stroke stroke-week" cx="18" cy="18" r="14" style="stroke-dashoffset: ${offsetWeek};"></circle>
                </svg>
                <span class="quota-ring-val mono">${cWeekPct}%</span>
              </div>
              <span class="quota-ring-sub">Tuần</span>
            </div>
          </div>
        `;
      }

      const card = document.createElement('div');
      card.className = `acc-card ${isSticky ? 'is-sticky-active' : ''}`;
      card.innerHTML = `
        <div class="acc-card-top">
          <div class="acc-info">
            <div class="acc-title" title="${escapeHtml(acc.label || acc.id)}">${escapeHtml(acc.label || acc.id)}</div>
            <div class="acc-id mono">ID: ${escapeHtml(acc.id)}${emailSubText}</div>
          </div>
          <div class="acc-badges">
            <span class="acc-tier-tag ${tierBadgeClass}">${tierBadgeLabel}</span>
            ${modeBadgeHtml}
            <span class="interactive-status-badge ${badgeClass}" title="Click để ${hoverAction}">
              <span class="default-text">${badgeLabel}</span>
              <span class="hover-text">${hoverAction}</span>
            </span>
          </div>
        </div>

        <div class="quota-row-combined">
          <div class="quota-minimal-grid" title="Gemini Models (3.8 Flash • Pro)">
            <!-- Cột 1: Rolling 5h -->
            <div class="quota-col">
              <div class="quota-minimal-header">
                ${time5hHtml}
                <span class="quota-minimal-percent mono ${tier5h.pct}">${pct5hDisplay}</span>
              </div>
              <div class="quota-minimal-track">
                <div class="quota-minimal-bar ${tier5h.fill}" style="width: ${bar5hWidth}%"></div>
              </div>
            </div>

            <!-- Divider -->
            <div class="quota-col-divider"></div>

            <!-- Cột 2: Rolling Week -->
            <div class="quota-col">
              <div class="quota-minimal-header">
                ${timeWeekHtml}
                <span class="quota-minimal-percent mono ${tierWeek.pct}">${pctWeekDisplay}</span>
              </div>
              <div class="quota-minimal-track">
                <div class="quota-minimal-bar ${tierWeek.fill}" style="width: ${barWeekWidth}%"></div>
              </div>
            </div>
          </div>
          ${claudeCirclesHtml}
        </div>
        ${cooldownStrip}

        <div class="acc-meta">
          <span class="acc-priority">Ưu tiên: <strong>Ưu tiên ${escapeHtml(acc.priority || 1)}</strong></span>
          <div class="acc-actions">
            <button class="btn-acc-action btn-reload btn-reload-card" type="button" title="Tải lại tài khoản này (${isIdeMode ? 'Lập trình LT' : 'Web'})" data-acc-id="${escapeHtml(acc.id)}">
              <svg class="icon-reload-card" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"></path>
              </svg>
              <span>Tải lại</span>
            </button>
            <button class="btn-acc-action btn-reset-session" type="button" title="Làm mới cuộc trò chuyện trên Web (Xóa Session cũ, bắt đầu Chat mới)" data-acc-id="${escapeHtml(acc.id)}">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
              </svg>
              <span>Reset Chat</span>
            </button>
            <button class="btn-acc-action btn-edit" type="button" title="Chỉnh sửa thông tin tài khoản">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 20h9"></path>
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
              </svg>
              <span>Sửa</span>
            </button>
            <button class="btn-acc-action btn-delete" type="button" title="Xóa tài khoản khỏi hệ thống">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
              </svg>
              <span>Xóa</span>
            </button>
          </div>
        </div>
      `;

      // Mode Badge Interactive Click (Chuyển đổi Web <-> IDE mượt mà)
      const modeBadge = card.querySelector('.interactive-mode-badge');
      if (modeBadge) {
        const lastModeAction = accountActionCooldowns.get(`mode_${acc.id}`) || 0;
        const remainingModeCooldown = BADGE_COOLDOWN_MS - (Date.now() - lastModeAction);

        if (remainingModeCooldown > 0) {
          modeBadge.classList.add('cooling-down');
          setTimeout(() => {
            modeBadge.classList.remove('cooling-down');
          }, remainingModeCooldown);
        }

        modeBadge.addEventListener('click', async (e) => {
          e.stopPropagation();
          const now = Date.now();
          const lastClickTime = accountActionCooldowns.get(`mode_${acc.id}`) || 0;

          if (now - lastClickTime < BADGE_COOLDOWN_MS || modeBadge.classList.contains('loading')) {
            return;
          }

          accountActionCooldowns.set(`mode_${acc.id}`, now);
          modeBadge.classList.add('loading');

          const defaultTextElem = modeBadge.querySelector('.default-text');
          const originalText = defaultTextElem ? defaultTextElem.innerText : '';
          if (defaultTextElem) {
            defaultTextElem.innerText = '...';
          }

          try {
            const nextMode = currentMode === 'web' ? 'ide' : 'web';
            setAccountMode(acc.id, nextMode);

            // Debounce animation mượt mà
            await new Promise((resolve) => setTimeout(resolve, 150));

            // Re-render ngay lập tức để cập nhật UI & Quota tương ứng
            renderAccounts(cachedAccounts);
          } catch (err) {
            console.error('Lỗi khi chuyển chế độ tài khoản:', err);
            if (defaultTextElem) defaultTextElem.innerText = originalText;
          } finally {
            modeBadge.classList.remove('loading');
            modeBadge.classList.add('cooling-down');
            setTimeout(() => {
              modeBadge.classList.remove('cooling-down');
            }, 200);
          }
        });
      }

      // Status Badge Interactive Click
      const statusBadge = card.querySelector('.interactive-status-badge');
      if (statusBadge) {
        const lastAction = accountActionCooldowns.get(acc.id) || 0;
        const remainingCooldown = BADGE_COOLDOWN_MS - (Date.now() - lastAction);

        if (remainingCooldown > 0) {
          statusBadge.classList.add('cooling-down');
          setTimeout(() => {
            statusBadge.classList.remove('cooling-down');
          }, remainingCooldown);
        }

        statusBadge.addEventListener('click', async (e) => {
          e.stopPropagation();

          const now = Date.now();
          const lastClickTime = accountActionCooldowns.get(acc.id) || 0;

          if (now - lastClickTime < BADGE_COOLDOWN_MS || statusBadge.classList.contains('loading')) {
            return;
          }

          accountActionCooldowns.set(acc.id, now);
          statusBadge.classList.add('loading');

          const defaultTextElem = statusBadge.querySelector('.default-text');
          const originalText = defaultTextElem ? defaultTextElem.innerText : '';
          if (defaultTextElem) {
            defaultTextElem.innerText = 'Đang xử lý...';
          }

          try {
            const endpoint = `/api/accounts/${encodeURIComponent(acc.id)}/${actionType}`;

            const [res] = await Promise.all([
              fetch(endpoint, { method: 'POST' }),
              new Promise((resolve) => setTimeout(resolve, BADGE_COOLDOWN_MS))
            ]);

            if (res.ok) {
              const fetchStats = window.fetchStats || window.dashboardFetchStats;
              await Promise.all([fetchAccounts(), typeof fetchStats === 'function' ? fetchStats() : Promise.resolve()]);
            } else {
              const data = await res.json().catch(() => ({}));
              alert(data.error || 'Thao tác không thành công.');
              if (defaultTextElem) defaultTextElem.innerText = originalText;
            }
          } catch (err) {
            alert(`Lỗi kết nối: ${err.message}`);
            if (defaultTextElem) defaultTextElem.innerText = originalText;
          } finally {
            statusBadge.classList.remove('loading');
            statusBadge.classList.add('cooling-down');
            setTimeout(() => {
              statusBadge.classList.remove('cooling-down');
            }, 200);
          }
        });
      }

      // Nút Sửa: Mở Modal ở chế độ Edit
      const btnEdit = card.querySelector('.btn-edit');
      if (btnEdit) {
        btnEdit.addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof window.openAccountModal === 'function') {
            window.openAccountModal('edit', acc);
          }
        });
      }

      // Nút Xóa: Xác nhận và gọi API DELETE
      const btnDelete = card.querySelector('.btn-delete');
      if (btnDelete) {
        btnDelete.addEventListener('click', async (e) => {
          e.stopPropagation();
          const accName = acc.label || acc.id;
          if (!confirm(`Bạn có chắc chắn muốn xóa tài khoản "${accName}" (ID: ${acc.id}) khỏi hệ thống?`)) {
            return;
          }
          try {
            btnDelete.disabled = true;
            btnDelete.innerHTML = 'Đang xóa...';
            const res = await fetch(`/api/accounts/${encodeURIComponent(acc.id)}`, {
              method: 'DELETE'
            });
            if (res.ok) {
              const fetchStats = window.fetchStats || window.dashboardFetchStats;
              await Promise.all([fetchAccounts(), typeof fetchStats === 'function' ? fetchStats() : Promise.resolve()]);
            } else {
              const data = await res.json().catch(() => ({}));
              alert(data.error || 'Không thể xóa tài khoản. Vui lòng thử lại.');
              btnDelete.disabled = false;
              btnDelete.innerHTML = `
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                </svg>
                <span>Xóa</span>`;
            }
          } catch (err) {
            alert(`Lỗi kết nối khi xóa tài khoản: ${err.message}`);
            btnDelete.disabled = false;
            btnDelete.innerHTML = `
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
              </svg>
              <span>Xóa</span>`;
          }
        });
      }

      // Nút Reset Chat / Session: Làm mới hội thoại mà không cần xóa tài khoản
      const btnResetSession = card.querySelector('.btn-reset-session');
      if (btnResetSession) {
        btnResetSession.addEventListener('click', async (e) => {
          e.stopPropagation();
          const accName = acc.label || acc.id;
          btnResetSession.disabled = true;
          btnResetSession.innerHTML = '<span>Đang reset...</span>';
          try {
            const res = await fetch(`/api/accounts/${encodeURIComponent(acc.id)}/reset-session`, {
              method: 'POST'
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.success) {
              btnResetSession.innerHTML = '<span>✅ Đã reset</span>';
              setTimeout(() => {
                btnResetSession.disabled = false;
                btnResetSession.innerHTML = `
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                  </svg>
                  <span>Reset Chat</span>`;
              }, 1500);
            } else {
              alert(data.error || 'Không thể reset session. Vui lòng thử lại.');
              btnResetSession.disabled = false;
              btnResetSession.innerHTML = `
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                </svg>
                <span>Reset Chat</span>`;
            }
          } catch (err) {
            alert(`Lỗi kết nối: ${err.message}`);
            btnResetSession.disabled = false;
            btnResetSession.innerHTML = `
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
              </svg>
              <span>Reset Chat</span>`;
          }
        });
      }

      // Nút Tải Lại riêng từng tài khoản: Tự động phân luồng Web vs IDE
      const btnReload = card.querySelector('.btn-reload-card');
      if (btnReload) {
        btnReload.addEventListener('click', async (e) => {
          e.stopPropagation();
          if (btnReload.classList.contains('is-spinning') || btnReload.disabled) return;
          btnReload.classList.add('is-spinning');
          btnReload.disabled = true;

          try {
            if (isIdeMode) {
              // Chế độ IDE / Lập trình (LT) -> Tuyệt đối không mở Tab Web, gọi API backend cập nhật snapshot
              const targetEmail = acc.ide_quota?.email || acc.email || acc.id;
              await fetch(`/api/dashboard/ide-quota?force=1&target_email=${encodeURIComponent(targetEmail)}`).catch(() => {});
              const fetchStats = window.fetchStats || window.dashboardFetchStats;
              await Promise.all([
                fetchAccounts(),
                typeof fetchStats === 'function' ? fetchStats(true) : Promise.resolve(),
              ]);
            } else if (isCookie) {
              // Chế độ Web -> Chỉ trigger extension mở/sync đúng Tab Web của tài khoản này
              let syncDone = false;
              const onSyncDone = () => { syncDone = true; };
              window.addEventListener('AGENTS_AI_SYNC_COMPLETED', onSyncDone, { once: true });

              window.dispatchEvent(new CustomEvent('AGENTS_AI_FORCE_SYNC', {
                detail: {
                  provider,
                  userPrefix: acc.user_prefix || '',
                  accountId: acc.id,
                }
              }));

              // Đợi tối đa 1.5s; nếu extension đã sync xong thì sync-bridge.js đã fetch, tránh gọi đúp
              await new Promise(r => setTimeout(r, 1500));
              if (!syncDone) {
                // Fallback nếu tiện ích Extension chưa kịp phản hồi
                window.removeEventListener('AGENTS_AI_SYNC_COMPLETED', onSyncDone);
                const fetchStats = window.fetchStats || window.dashboardFetchStats;
                await Promise.all([
                  fetchAccounts(),
                  typeof fetchStats === 'function' ? fetchStats(true) : Promise.resolve(),
                ]);
              }
            } else {
              // Tài khoản API/CLI -> Fetch stats nội bộ
              const fetchStats = window.fetchStats || window.dashboardFetchStats;
              await Promise.all([
                fetchAccounts(),
                typeof fetchStats === 'function' ? fetchStats(true) : Promise.resolve(),
              ]);
            }
          } catch (err) {
            console.warn('Lỗi khi tải lại tài khoản:', err);
          } finally {
            setTimeout(() => {
              btnReload.classList.remove('is-spinning');
              btnReload.disabled = false;
            }, 300);
          }
        });
      }

      if (provider === 'gemini' && poolGemini) poolGemini.appendChild(card);
      else if (provider === 'claude' && poolClaude) poolClaude.appendChild(card);
      else if ((provider === 'openai' || provider === 'gpt') && poolOpenai) poolOpenai.appendChild(card);
    });

    if (typeof updateAllCountdowns === 'function') {
      updateAllCountdowns();
    }

    if (valAccountsCount) valAccountsCount.innerText = activeCount;
    if (statActiveBadge) statActiveBadge.innerText = `${activeCount} Sẵn Sàng`;
    if (valCooldownCount) valCooldownCount.innerText = `${cooldownCount} tài khoản cooldown`;

    if (poolGemini && !poolGemini.children.length) poolGemini.innerHTML = '<div class="loading-box">Chưa có tài khoản Gemini nào trong pool.</div>';
    if (poolClaude && !poolClaude.children.length) poolClaude.innerHTML = '<div class="loading-box">Chưa có tài khoản Claude nào trong pool.</div>';
    if (poolOpenai && !poolOpenai.children.length) poolOpenai.innerHTML = '<div class="loading-box">Chưa có tài khoản OpenAI nào trong pool.</div>';
  }

  window.fetchAccounts = fetchAccounts;
  window.renderAccounts = renderAccounts;
  window.dashboardFetchAccounts = fetchAccounts;
})();
