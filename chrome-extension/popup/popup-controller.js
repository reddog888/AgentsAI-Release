/**
 * Agents AI Popup — Controller & Event Handlers
 */

import { detectCurrentTab, extractAuthInfo, extractGeminiCursorFromTab } from './tab-detector.js';
import { getDOMElements, setNotice, renderTabInfo } from './popup-ui.js';

function normalizeCredentialForBinding(value, provider = '') {
  const raw = String(value || '').trim();
  const pairs = raw.split(';').map(part => part.trim()).filter(Boolean);
  const cookieMap = new Map(pairs.map(part => {
    const separator = part.indexOf('=');
    return separator > 0 ? [part.slice(0, separator), part.slice(separator + 1)] : [part, ''];
  }));
  const stableCookieName = provider === 'gemini'
    ? '__Secure-1PSID'
    : (provider === 'claude' ? 'sessionKey' : '');
  if (stableCookieName && cookieMap.has(stableCookieName)) {
    return `${stableCookieName}=${cookieMap.get(stableCookieName)}`;
  }
  if (!raw.includes(';')) return raw;
  return pairs.sort().join(';');
}

async function credentialFingerprint(value, provider = '') {
  const normalized = normalizeCredentialForBinding(value, provider);
  if (!normalized) return '';
  const bytes = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

const SYNC_STORAGE_KEYS = {
  openai: {
    id: 'lastSyncedOpenAiAccountId',
    email: 'lastSyncedOpenAiEmail',
    fp: 'lastSyncedOpenAiCredentialFingerprint',
    staleMsg: 'Phiên ChatGPT hiện tại chưa được đồng bộ hoặc đã đổi tài khoản. Hãy bấm Đồng Bộ ChatGPT trước.',
    quotaFailMsg: 'Đồng bộ Quota GPT thất bại',
  },
  claude: {
    id: 'lastSyncedClaudeAccountId',
    email: 'lastSyncedClaudeEmail',
    fp: 'lastSyncedClaudeCredentialFingerprint',
    staleMsg: 'Phiên Claude hiện tại chưa được đồng bộ hoặc đã đổi tài khoản. Hãy bấm Đồng Bộ Claude trước.',
    quotaFailMsg: 'Đồng bộ Claude thất bại',
  },
  gemini: {
    id: 'lastSyncedGeminiAccountId',
    email: 'lastSyncedGeminiEmail',
    fp: 'lastSyncedGeminiCredentialFingerprint',
    staleMsg: 'Phiên Gemini hiện tại chưa được đồng bộ hoặc đã đổi profile. Hãy bấm Đồng Bộ Gemini trước.',
    quotaFailMsg: 'Đồng bộ Quota Gemini thất bại',
  },
};

export async function initPopup() {
  const elements = getDOMElements();
  const { toggle, mainBtn, btnLabel, noticeBox, serverSub, copyBtn, copyBtnLabel, bindSessionBtn, bindSessionLabel, accountPickerWrap, targetAccountSelect } = elements;

  let lastExtractedCookies = '';

  // 1. Quét Tab và trạng thái ban đầu
  const tabState = await detectCurrentTab();
  const { tab, host, cfg, detectedUserPrefix, detectedConversationId, serverUrl, autoSync } = tabState;

  if (serverSub) {
    serverSub.textContent = serverUrl.replace(/^https?:\/\//, '');
  }
  if (toggle) {
    toggle.checked = autoSync;
  }

  // 2. Render giao diện tab
  renderTabInfo(elements, host, cfg, detectedUserPrefix, detectedConversationId);

  // 3. Tự động kiểm tra nhanh và hiện nút sao chép nếu có cookie
  if (cfg && copyBtn) {
    try {
      const authInfo = await extractAuthInfo(cfg, tab?.id);
      if (authInfo && authInfo.cookies) {
        lastExtractedCookies = authInfo.cookies;
        copyBtn.style.display = 'block';
      }
    } catch (e) { }
  }

  // 4. Lắng nghe toggle switch
  if (toggle) {
    toggle.addEventListener('change', () => {
      chrome.storage.local.set({ autoSync: toggle.checked });
      setNotice(noticeBox, toggle.checked ? 'Đã bật tự động sync ngầm.' : 'Đã tắt tự động sync ngầm.');
    });
  }

  // 5. Đồng bộ thủ công 1-Click (Khóa 3s chống spam click)
  let isLocked = false;
  if (mainBtn) {
    mainBtn.addEventListener('click', async () => {
      if (!cfg || isLocked) return;
      isLocked = true;
      mainBtn.disabled = true;
      mainBtn.classList.add('loading', 'cooldown');

      const originText = `Đồng Bộ ${cfg.name}`;
      btnLabel.textContent = 'Đang xử lý...';
      setNotice(noticeBox, `Đang kết nối và trích xuất thông tin ${cfg.name}...`);

      const unlock = () =>
        setTimeout(() => {
          isLocked = false;
          mainBtn.disabled = false;
          mainBtn.classList.remove('loading', 'cooldown');
          btnLabel.textContent = originText;
        }, 3000);

      try {
        const authInfo = await extractAuthInfo(cfg, tab?.id);

        // Điều kiện rào chắn: bắt buộc có cookie hoặc token phiên hợp lệ
        if (!authInfo || !authInfo.cookies) {
          setNotice(noticeBox, `Chưa có phiên đăng nhập trên ${cfg.name}. Vui lòng đăng nhập trước!`, 'warning');
          btnLabel.textContent = 'Chưa Đăng Nhập';
          return;
        }

        lastExtractedCookies = authInfo.cookies;
        if (copyBtn) copyBtn.style.display = 'block';

        const previousIdentity = await chrome.storage.local.get([
          'lastSyncedClaudeAccountId', 'lastSyncedClaudeCredentialFingerprint',
          'lastSyncedGeminiAccountId',
          'lastSyncedGeminiUserPrefix', 'lastSyncedGeminiCredentialFingerprint',
        ]).catch(() => ({}));
        const currentCredentialFingerprint = await credentialFingerprint(authInfo.cookies, cfg.id);

        const payload = {
          provider: cfg.id,
          cookies: authInfo.cookies,
          user_prefix: detectedUserPrefix,
        };

        if (accountPickerWrap && accountPickerWrap.style.display !== 'none' && targetAccountSelect?.value) {
          payload.account_id = targetAccountSelect.value;
        } else if (cfg.id === 'claude' && previousIdentity.lastSyncedClaudeAccountId &&
            previousIdentity.lastSyncedClaudeCredentialFingerprint === currentCredentialFingerprint) {
          payload.account_id = previousIdentity.lastSyncedClaudeAccountId;
        } else if (cfg.id === 'gemini' &&
            previousIdentity.lastSyncedGeminiAccountId &&
            previousIdentity.lastSyncedGeminiCredentialFingerprint === currentCredentialFingerprint &&
            (previousIdentity.lastSyncedGeminiUserPrefix || '') === (detectedUserPrefix || '')) {
          payload.account_id = previousIdentity.lastSyncedGeminiAccountId;
        }

        if (authInfo.email) payload.email = authInfo.email;
        if (authInfo.detectedTier) payload.detected_tier = authInfo.detectedTier;
        if (authInfo.planName) payload.plan_name = authInfo.planName;

        const res = await fetch(`${serverUrl}/api/sync-cookies`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        if (res.ok && data.success) {
          if (accountPickerWrap) accountPickerWrap.style.display = 'none';
          const syncedCredentialFingerprint = currentCredentialFingerprint;
          btnLabel.textContent = '✓ Thành công';
          setNotice(noticeBox, '✓ Đồng bộ thành công!', 'success');

          // Lưu vết tài khoản vừa đồng bộ để bảo vệ danh tính 100% khi Bind Session
          const keys = SYNC_STORAGE_KEYS[cfg.id];
          if (keys) {
            await chrome.storage.local.set({
              [keys.id]: data.account_id || '',
              [keys.email]: authInfo?.email || '',
              [keys.fp]: syncedCredentialFingerprint,
              ...(cfg.id === 'gemini' ? { lastSyncedGeminiUserPrefix: detectedUserPrefix || '' } : {}),
            });
          }

          // Kích hoạt quét hạn mức Live Quota ngầm (không hiển thị % trên popup để tinh gọn)
          const onQuotaSyncResponse = (response, providerId) => {
            if (response && response.success) {
              btnLabel.textContent = '✓ Thành công';
              const okMsg = providerId === 'claude'
                ? (response.message || 'Đồng bộ session Claude thành công!')
                : 'Đồng bộ thành công!';
              setNotice(noticeBox, `✓ ${okMsg}`, 'success');
            } else if (providerId === 'openai' && response && response.reason === 'MISMATCH_ACCOUNT') {
              btnLabel.textContent = 'Lệch tài khoản';
              setNotice(noticeBox, response.message || '✗ Lệch tài khoản Chrome và Dashboard', 'warning');
            } else {
              btnLabel.textContent = '✗ Thất bại';
              const fallbackFail = SYNC_STORAGE_KEYS[providerId]?.quotaFailMsg || 'Đồng bộ thất bại';
              setNotice(noticeBox, `✗ ${response?.message || response?.error || response?.reason || fallbackFail}`, 'error');
            }
          };

          if (cfg.id === 'openai' && tab && tab.id) {
            // Ghi nhớ Tab ChatGPT hiện tại và đồng bộ Live Quota ngầm
            chrome.runtime.sendMessage({
              action: 'BIND_GPT_TAB',
              tabId: tab.id,
              windowId: tab.windowId,
              url: tab.url,
            });
          }
          if (cfg.id === 'gemini' || (cfg.id === 'openai' && tab && tab.id) || cfg.id === 'claude') {
            chrome.runtime.sendMessage(
              {
                action: 'FORCE_SYNC_QUOTA',
                provider: cfg.id,
                accountId: data.account_id || '',
                ...(cfg.id === 'gemini' ? { userPrefix: detectedUserPrefix } : {}),
              },
              (response) => onQuotaSyncResponse(response, cfg.id)
            );
          }
        } else {
          if (data.reason === 'IDENTITY_REQUIRED' || data.reason === 'IDENTITY_AMBIGUOUS') {
            let populated = false;
            try {
              const accRes = await fetch(`${serverUrl}/api/accounts`, { signal: AbortSignal.timeout(3000) });
              if (accRes.ok) {
                const json = await accRes.json().catch(() => null);
                const list = Array.isArray(json) ? json : (Array.isArray(json?.accounts) ? json.accounts : []);
                const webAccounts = list.filter(a => a && a.provider === cfg.id && a.auth_type !== 'api_key');
                if (webAccounts.length && accountPickerWrap && targetAccountSelect) {
                  targetAccountSelect.replaceChildren();
                  for (const acc of webAccounts) {
                    const opt = document.createElement('option');
                    opt.value = acc.id;
                    const parts = [acc.label || acc.id];
                    if (acc.user_prefix) parts.push(`[${acc.user_prefix}]`);
                    if (acc.email) parts.push(`(${acc.email})`);
                    opt.textContent = parts.join(' ');
                    targetAccountSelect.appendChild(opt);
                  }
                  accountPickerWrap.style.display = 'flex';
                  populated = true;
                }
              }
            } catch { }
            if (populated) {
              btnLabel.textContent = 'Chọn Tài Khoản';
              setNotice(noticeBox, 'Vui lòng chọn đúng tài khoản đích ở danh sách trên rồi bấm Đồng Bộ lại.', 'warning');
              return;
            }
          }
          const errMsg = data.error || data.message || 'Đồng bộ thất bại';
          setNotice(noticeBox, `✗ ${errMsg}`, 'error');
          btnLabel.textContent = data.reason === 'MISMATCH_ACCOUNT' ? 'Lệch tài khoản' : '✗ Thất bại';
        }
      } catch (err) {
        setNotice(noticeBox, `✗ Lỗi kết nối: ${err.message}`, 'error');
        btnLabel.textContent = '✗ Thất bại';
      } finally {
        unlock();
      }
    });
  }

  // 5.5. Nút Ghim & Sử Dụng Phiên Chat Này (Chuyển đổi phiên Web GPT / Claude / Gemini nhanh)
  let isBindSessionLocked = false;
  if (bindSessionBtn && detectedConversationId) {
    bindSessionBtn.addEventListener('click', async () => {
      if (isBindSessionLocked) return;
      isBindSessionLocked = true;
      bindSessionBtn.disabled = true;
      if (bindSessionLabel) bindSessionLabel.textContent = 'Đang chuyển phiên...';
      setNotice(noticeBox, `Đang kết nối phiên chat [${detectedConversationId.slice(0, 8)}...] vào Agents AI...`);

      try {
        const [authInfo, store] = await Promise.all([
          extractAuthInfo(cfg, tab?.id).catch(() => null),
          chrome.storage.local.get([
            'lastSyncedOpenAiAccountId', 'lastSyncedOpenAiEmail', 'lastSyncedOpenAiCredentialFingerprint',
            'lastSyncedClaudeAccountId', 'lastSyncedClaudeEmail', 'lastSyncedClaudeCredentialFingerprint',
            'lastSyncedGeminiAccountId', 'lastSyncedGeminiEmail', 'lastSyncedGeminiUserPrefix',
            'lastSyncedGeminiCredentialFingerprint'
          ]).catch(() => ({})),
        ]);

        const providerId = cfg?.id || 'openai';
        let targetAccountId = '';
        let targetEmail = authInfo?.email || '';
        const currentCredentialFingerprint = await credentialFingerprint(authInfo?.cookies || '', providerId);

        const keys = SYNC_STORAGE_KEYS[providerId];
        if (keys) {
          const prefixOk = providerId !== 'gemini' || (detectedUserPrefix
            ? store?.lastSyncedGeminiUserPrefix === detectedUserPrefix
            : store?.lastSyncedGeminiUserPrefix === '');
          if (!currentCredentialFingerprint || currentCredentialFingerprint !== store?.[keys.fp] || !prefixOk) {
            throw new Error(keys.staleMsg);
          }
          targetAccountId = store?.[keys.id] || '';
          targetEmail ||= store?.[keys.email] || '';
        }

        if (!targetAccountId && !targetEmail) {
          throw new Error(`Chưa xác định được tài khoản ${cfg?.name || providerId}. Hãy bấm Đồng Bộ trước.`);
        }

        const reqId = `bind_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const payload = {
          provider: providerId,
          conversation_id: detectedConversationId,
          email: targetEmail,
          account_id: targetAccountId,
          user_prefix: detectedUserPrefix || '',
          credential_fingerprint: currentCredentialFingerprint,
          url: tab?.url || '',
          request_id: reqId,
        };
        if (providerId === 'gemini') {
          const cursor = await extractGeminiCursorFromTab(tab?.id, detectedConversationId);
          if (cursor) {
            payload.response_id = cursor.responseId;
            payload.choice_id = cursor.choiceId;
          }
        }

        const res = await fetch(`${serverUrl}/api/bridge/bind-session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(5000),
        });

        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
          if (bindSessionLabel) bindSessionLabel.textContent = '✓ Đã Chọn Phiên Này!';
          const scopeMessage = data.binding_state === 'pending_next_dispatch'
            ? 'Phiên sẽ được gắn nguyên tử vào lượt model-router kế tiếp.'
            : 'Phiên IDE hiện tại đã được cập nhật.';
          setNotice(noticeBox, `✓ Đã kết nối phiên chat ${cfg?.name || providerId} [${detectedConversationId.slice(0, 8)}...]! ${scopeMessage}`, 'success');
        } else {
          if (bindSessionLabel) bindSessionLabel.textContent = 'Thất Bại';
          setNotice(noticeBox, `✗ Không thể ghim phiên: ${data.error || 'Lỗi máy chủ'}`, 'error');
        }
      } catch (err) {
        if (bindSessionLabel) bindSessionLabel.textContent = 'Lỗi Kết Nối';
        setNotice(noticeBox, `✗ Lỗi kết nối: ${err.message}`, 'error');
      } finally {
        setTimeout(() => {
          isBindSessionLocked = false;
          bindSessionBtn.disabled = false;
          if (bindSessionLabel) {
            bindSessionLabel.textContent = `📌 Dùng Phiên Này [${detectedConversationId.slice(0, 8)}...]`;
          }
        }, 3000);
      }
    });
  }

  // 6. Nút Sao Chép Cookies 1-Click (Khóa 2s chống spam & chống giật lag)
  let isCopyLocked = false;
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      if (isCopyLocked) return;
      isCopyLocked = true;
      copyBtn.disabled = true;

      try {
        if (!lastExtractedCookies && cfg) {
          const authInfo = await extractAuthInfo(cfg, tab?.id);
          if (authInfo && authInfo.cookies) {
            lastExtractedCookies = authInfo.cookies;
          }
        }

        if (lastExtractedCookies) {
          await navigator.clipboard.writeText(lastExtractedCookies);
          if (copyBtnLabel) copyBtnLabel.textContent = '✓ Đã Sao Chép!';
          const isJwt = lastExtractedCookies.startsWith('eyJ');
          setNotice(
            noticeBox,
            isJwt
              ? '✓ Đã copy Access Token ChatGPT (JWT) vào Clipboard! Dán ngay vào Dashboard.'
              : '✓ Đã copy chuỗi Cookie vào bộ nhớ tạm! Dán ngay vào Dashboard.',
            'success'
          );
        } else {
          setNotice(noticeBox, 'Chưa tìm thấy cookies nào để sao chép. Hãy đăng nhập trước!', 'warning');
        }
      } catch (err) {
        setNotice(noticeBox, 'Không thể truy cập Clipboard: ' + err.message, 'error');
      } finally {
        setTimeout(() => {
          isCopyLocked = false;
          copyBtn.disabled = false;
          if (copyBtnLabel) copyBtnLabel.textContent = '📋 Sao Chép Cookies (1-Click)';
        }, 2000);
      }
    });
  }
}
