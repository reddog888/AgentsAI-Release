/**
 * Agents AI — Popup Controller (Voxen Streamlined & Ultra-Light)
 * Tinh gọn tối đa: Zero redundancy, nạp 1 lần qua Promise.all, 3s lockout debounce.
 */

const PROVIDERS = {
  'gemini.google.com': {
    id: 'gemini',
    name: 'Google Gemini',
    domain: 'google.com',
    filter: ['__Secure-1PSID', '__Secure-1PSIDTS', '__Secure-1PSIDCC', 'SID', 'HSID', 'SSID', 'APISID', 'SAPISID'],
    hasAuth: (list) => list.some(c => c.name === '__Secure-1PSID')
  },
  'chatgpt.com': { id: 'openai', name: 'OpenAI ChatGPT', domain: 'chatgpt.com' },
  'chat.openai.com': { id: 'openai', name: 'OpenAI ChatGPT', domain: 'openai.com' },
  'claude.ai': { id: 'claude', name: 'Anthropic Claude', domain: 'claude.ai' }
};

document.addEventListener('DOMContentLoaded', async () => {
  const $ = (id) => document.getElementById(id);
  const [toggle, mainBtn, btnLabel, noticeBox, serverSub, copyBtn, copyBtnLabel] = [
    $('autoSyncToggle'), $('mainActionBtn'), $('btnLabel'), $('noticeBox'), $('serverSub'), $('copyCookiesBtn'), $('copyBtnLabel')
  ];
  let lastExtractedCookies = '';

  const setNotice = (text, type = '') => {
    noticeBox.textContent = text;
    noticeBox.className = `notice-box ${type}`.trim();
  };

  // 1. Đọc đồng thời Tab và Storage ($O(1)$ - Không chạy lại vòng lặp probe)
  const [[tab], store] = await Promise.all([
    chrome.tabs.query({ active: true, currentWindow: true }),
    chrome.storage.local.get(['autoSync', 'serverUrl', 'discoveredServerUrl'])
  ]);

  const serverUrl = (store.serverUrl || store.discoveredServerUrl || 'http://127.0.0.1:8787').replace(/\/+$/, '');
  serverSub.textContent = serverUrl.replace(/^https?:\/\//, '');
  toggle.checked = store.autoSync !== false;

  // 2. Nhận diện Provider theo hostname & Session Index (/u/X/)
  const host = tab?.url ? new URL(tab.url).hostname.toLowerCase() : '';
  const cfg = PROVIDERS[host];

  let detectedUserPrefix = '';
  if (tab?.url && host.includes('google.com')) {
    const match = tab.url.match(/\/u\/\d+/);
    if (match) detectedUserPrefix = match[0];
  }

  /**
   * Helper trích xuất thông tin phiên xác thực cho Provider
   */
  async function extractAuthInfo(providerCfg) {
    if (!providerCfg) return null;
    const cookies = await chrome.cookies.getAll({ domain: providerCfg.domain });
    let matched = providerCfg.filter ? cookies.filter(c => providerCfg.filter.includes(c.name)) : cookies;

    // Riêng OpenAI: Lấy thêm cookies domain openai.com nếu thiếu
    if (providerCfg.id === 'openai') {
      try {
        const extraCookies = await chrome.cookies.getAll({ domain: 'openai.com' });
        const map = new Map();
        for (const c of [...cookies, ...extraCookies]) map.set(c.name, c);
        matched = Array.from(map.values());
      } catch (e) {}
    }

    if (!matched.length && (!providerCfg.hasAuth || !providerCfg.hasAuth(matched))) {
      return null;
    }

    // Ghép Cookie Chunking NextAuth (.0 + .1) nếu có
    const chunk0 = matched.find(c => c.name === '__Secure-next-auth.session-token.0');
    const chunk1 = matched.find(c => c.name === '__Secure-next-auth.session-token.1');
    let cookieString = matched.map(c => `${c.name}=${c.value}`).join('; ');

    if (chunk0 && chunk1 && !matched.some(c => c.name === '__Secure-next-auth.session-token')) {
      const mergedToken = `${chunk0.value}${chunk1.value}`;
      cookieString = `__Secure-next-auth.session-token=${mergedToken}; ${cookieString}`;
    }

    let accessToken = '';
    let email = '';
    let planName = '';
    let detectedTier = '';

    // Riêng OpenAI ChatGPT Web: Tự động trích xuất Access Token JWT & Plan info từ /api/auth/session
    if (providerCfg.id === 'openai') {
      try {
        const sessionRes = await fetch('https://chatgpt.com/api/auth/session', {
          signal: AbortSignal.timeout(3000),
          credentials: 'include'
        });
        if (sessionRes.ok) {
          const sessionData = await sessionRes.json();
          if (sessionData && sessionData.accessToken) {
            accessToken = sessionData.accessToken;
            email = sessionData.user?.email || '';
            planName = sessionData.account?.planType ? `ChatGPT ${sessionData.account.planType.toUpperCase()}` : 'ChatGPT Free';
            detectedTier = ['plus', 'pro', 'team', 'enterprise'].includes(sessionData.account?.planType?.toLowerCase()) ? 'pro' : 'free';
          }
        }
      } catch (e) {
        // Fallback dùng cookie string nếu endpoint session bị block
      }
    }

    return {
      cookies: accessToken || cookieString,
      rawCookies: cookieString,
      accessToken,
      email,
      planName,
      detectedTier,
    };
  }

  if (cfg) {
    const accLabel = detectedUserPrefix ? ` [${detectedUserPrefix}]` : '';
    $('tabName').textContent = cfg.name + accLabel;
    $('tabDomain').textContent = host;
    $('tabBadge').className = 'tab-status ready';
    $('tabBadgeText').textContent = 'Hỗ trợ';
    mainBtn.disabled = false;
    btnLabel.textContent = `Đồng Bộ ${cfg.name}${accLabel}`;
    setNotice(`Đang mở ${cfg.name}${accLabel ? ` (Phiên ${detectedUserPrefix})` : ''}. Bấm nút để đồng bộ cookie vào Agents AI.`);

    // Tự động kiểm tra nhanh và hiện nút sao chép nếu có cookie
    try {
      const authInfo = await extractAuthInfo(cfg);
      if (authInfo && authInfo.cookies) {
        lastExtractedCookies = authInfo.cookies;
        copyBtn.style.display = 'block';
      }
    } catch (e) {}
  } else {
    $('tabName').textContent = 'Không Hỗ Trợ AI';
    $('tabDomain').textContent = host || 'Trang nội bộ';
    $('tabBadge').className = 'tab-status unsupported';
    $('tabBadgeText').textContent = 'Bỏ qua';
    mainBtn.disabled = true;
    btnLabel.textContent = 'Web Này Không Hỗ Trợ';
    copyBtn.style.display = 'none';
    setNotice('Trang này không phải Gemini, ChatGPT hoặc Claude. Không thể đồng bộ.', 'warning');
  }

  // 3. Toggle switch
  toggle.addEventListener('change', () => {
    chrome.storage.local.set({ autoSync: toggle.checked });
    setNotice(toggle.checked ? 'Đã bật tự động sync ngầm.' : 'Đã tắt tự động sync ngầm.');
  });

  // 4. Đồng bộ thủ công 1-Click (Khóa 3s chống spam click)
  let isLocked = false;

  mainBtn.addEventListener('click', async () => {
    if (!cfg || isLocked) return;
    isLocked = true;
    mainBtn.disabled = true;
    mainBtn.classList.add('loading', 'cooldown');

    const originText = `Đồng Bộ ${cfg.name}`;
    btnLabel.textContent = 'Đang xử lý...';
    setNotice(`Đang kết nối và trích xuất thông tin ${cfg.name}...`);

    const unlock = () => setTimeout(() => {
      isLocked = false;
      mainBtn.disabled = false;
      mainBtn.classList.remove('loading', 'cooldown');
      btnLabel.textContent = originText;
    }, 3000);

    try {
      const authInfo = await extractAuthInfo(cfg);

      // Điều kiện rào chắn: bắt buộc có cookie hoặc token phiên hợp lệ
      if (!authInfo || !authInfo.cookies) {
        setNotice(`Chưa có phiên đăng nhập trên ${cfg.name}. Vui lòng đăng nhập trước!`, 'warning');
        btnLabel.textContent = 'Chưa Đăng Nhập';
        return;
      }

      lastExtractedCookies = authInfo.cookies;
      if (copyBtn) copyBtn.style.display = 'block';

      const payload = {
        provider: cfg.id,
        cookies: authInfo.cookies,
        user_prefix: detectedUserPrefix,
      };

      if (authInfo.email) payload.email = authInfo.email;
      if (authInfo.planName) payload.plan_name = authInfo.planName;
      if (authInfo.detectedTier) payload.detected_tier = authInfo.detectedTier;

      const res = await fetch(`${serverUrl}/api/sync-cookies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        const extraLabel = authInfo.email ? ` [${authInfo.email}]` : (detectedUserPrefix ? ` (${detectedUserPrefix})` : '');
        btnLabel.textContent = 'Đã Đồng Bộ Thành Công!';
        setNotice(`✓ Đã đồng bộ ${cfg.name}${extraLabel} thành công vào Agents AI!`, 'success');

        // Kích hoạt quét hạn mức Live Quota từ đúng URL /u/X/usage qua Ghost Tab (chỉ cho Gemini)
        if (cfg.id === 'gemini') {
          chrome.runtime.sendMessage(
            { action: 'FORCE_SYNC_QUOTA', provider: 'gemini', userPrefix: detectedUserPrefix },
            (response) => {
              if (response && response.success && response.quota) {
                const q = response.quota;
                const tierTag = (response.detected_tier || q.detected_tier || 'PRO').toUpperCase();
                const planTitle = response.plan_name || q.plan_name || 'Gemini';
                setNotice(`✓ Đã đồng bộ [${planTitle}] (${q.current_pct}% • ${q.current_reset_text || 'Live'})!`, 'success');
                btnLabel.textContent = `${tierTag}: ${q.current_pct}%`;
              } else if (response && response.success) {
                setNotice('✓ Đã đồng bộ Cookie và cập nhật Hạn mức thành công!', 'success');
              }
            }
          );
        }
      } else {
        setNotice(`Máy chủ từ chối: ${data.error || 'Lỗi'}`, 'error');
        btnLabel.textContent = 'Lỗi Đồng Bộ';
      }
    } catch (err) {
      setNotice(`Không thể kết nối đến máy chủ: ${err.message}`, 'error');
      btnLabel.textContent = 'Lỗi Kết Nối';
    } finally {
      unlock();
    }
  });

  // 5. Nút Sao Chép Cookies 1-Click (Khóa 2s chống spam & chống giật lag)
  let isCopyLocked = false;
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      if (isCopyLocked) return;
      isCopyLocked = true;
      copyBtn.disabled = true;

      try {
        if (!lastExtractedCookies && cfg) {
          const authInfo = await extractAuthInfo(cfg);
          if (authInfo && authInfo.cookies) {
            lastExtractedCookies = authInfo.cookies;
          }
        }

        if (lastExtractedCookies) {
          await navigator.clipboard.writeText(lastExtractedCookies);
          if (copyBtnLabel) copyBtnLabel.textContent = '✓ Đã Sao Chép!';
          const isJwt = lastExtractedCookies.startsWith('eyJ');
          setNotice(
            isJwt
              ? '✓ Đã copy Access Token ChatGPT (JWT) vào Clipboard! Dán ngay vào Dashboard.'
              : '✓ Đã copy chuỗi Cookie vào bộ nhớ tạm! Dán ngay vào Dashboard.',
            'success'
          );
        } else {
          setNotice('Chưa tìm thấy cookies nào để sao chép. Hãy đăng nhập trước!', 'warning');
        }
      } catch (err) {
        setNotice('Không thể truy cập Clipboard: ' + err.message, 'error');
      } finally {
        setTimeout(() => {
          isCopyLocked = false;
          copyBtn.disabled = false;
          if (copyBtnLabel) copyBtnLabel.textContent = '📋 Sao Chép Cookies (1-Click)';
        }, 2000);
      }
    });
  }
});
