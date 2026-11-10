/**
 * Gemini Live Quota Engine (Ghost Tab / SPA Scraper)
 * Tuân thủ nghiêm ngặt Quy tắc Khóa Cứng Session Index (/u/N)
 */

import { getActiveServerUrl, serverReadyPromise } from '../server-discovery.js';

let isScrapingQuota = false;

export async function syncGeminiQuota(userPrefixOverride, targetAccountId) {
  if (isScrapingQuota) return { success: false, reason: 'already_running' };
  await serverReadyPromise;
  const activeServerUrl = getActiveServerUrl();

  let prefix = (userPrefixOverride !== undefined && userPrefixOverride !== null)
    ? String(userPrefixOverride).trim()
    : '';

  // 1. Nếu chưa có prefix và có targetAccountId: truy vấn server để lấy user_prefix chính xác của tài khoản này
  if (!prefix && targetAccountId && activeServerUrl) {
    try {
      const accRes = await fetch(`${activeServerUrl}/api/accounts/${encodeURIComponent(targetAccountId)}`, { signal: AbortSignal.timeout(2000) });
      if (accRes.ok) {
        const accData = await accRes.json();
        const acc = accData.account || accData;
        if (acc && acc.user_prefix) {
          prefix = String(acc.user_prefix).trim();
        }
      }
    } catch { }
  }

  // 2. Nếu vẫn chưa có targetAccountId và chưa có prefix: kiểm tra tài khoản Đang Dùng (sticky) của Gemini trên server
  if (!prefix && !targetAccountId && activeServerUrl) {
    try {
      const accRes = await fetch(`${activeServerUrl}/api/accounts`, { signal: AbortSignal.timeout(2000) });
      if (accRes.ok) {
        const accData = await accRes.json();
        const accounts = Array.isArray(accData) ? accData : (accData.accounts || []);
        const stickyGemini = accounts.find(a => a.provider === 'gemini' && (a.is_sticky || a.is_active_sticky));
        if (stickyGemini && stickyGemini.user_prefix) {
          prefix = String(stickyGemini.user_prefix).trim();
          targetAccountId = stickyGemini.id;
        }
      }
    } catch { }
  }

  // 3. Chuẩn hóa định dạng /u/N
  if (prefix) {
    if (!prefix.startsWith('/')) prefix = '/' + prefix;
    if (prefix.endsWith('/')) prefix = prefix.slice(0, -1);
  }

  // 4. [QUY TẮC BẢO VỆ CHẶT CHẼ - STRICT SESSION PREFIX]
  if (!prefix || !/^\/u\/\d+$/.test(prefix)) {
    console.warn(`⚠️ [Agents AI] Không thể tải lại quota Gemini: tài khoản "${targetAccountId || 'unknown'}" chưa có user_prefix (/u/N) hợp lệ.`);
    return {
      success: false,
      reason: 'no_user_prefix',
      message: `Tài khoản "${targetAccountId || 'Gemini'}" chưa có session index (/u/N). Vui lòng mở đúng tab Google của tài khoản này trên Chrome và bấm "Đồng bộ" từ Tiện ích mở rộng!`
    };
  }

  isScrapingQuota = true;

  const targetUrl = `https://gemini.google.com${prefix}/usage`;
  const tabQueryUrl = `*://gemini.google.com${prefix}/usage*`;

  return new Promise((resolve) => {
    chrome.tabs.query({ url: tabQueryUrl }, (existingTabs) => {
      const existingTab = existingTabs && existingTabs[0];

      if (existingTab && existingTab.id) {
        // Có sẵn tab -> Reload để lấy dữ liệu mới nhất
        chrome.tabs.reload(existingTab.id, {}, () => {
          scrapeTabAndSync(existingTab.id, false, prefix, targetAccountId, resolve);
        });
      } else {
        // Mở Ghost Tab chạy ngầm đúng session (/u/X)
        chrome.tabs.create({ url: targetUrl, active: false }, (tab) => {
          if (!tab || !tab.id) {
            isScrapingQuota = false;
            return resolve({ success: false, reason: 'cannot_create_tab' });
          }
          scrapeTabAndSync(tab.id, true, prefix, targetAccountId, resolve);
        });
      }
    });
  });
}

function scrapeTabAndSync(tabId, shouldCloseAfter, prefix, targetAccountId, resolve) {
  let cleanedUp = false;

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    isScrapingQuota = false;
    if (shouldCloseAfter) {
      try {
        chrome.tabs.remove(tabId, () => {
          if (chrome.runtime.lastError) { /* ignore */ }
        });
      } catch { }
    }
  };

  const timeoutTimer = setTimeout(() => {
    cleanup();
    resolve({ success: false, reason: 'timeout' });
  }, 12000);

  const pollDom = () => {
    chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        return new Promise((res) => {
          const check = () => {
            const text = document.body ? document.body.innerText : '';
            const hasQuota = /(?:Đã sử dụng|Used)\s*(\d+)\s*%/i.test(text);
            const path = window.location.pathname || '';
            const m = path.match(/\/u\/\d+/);
            const detectedPrefix = m ? m[0] : '';
            return { text, hasQuota, detectedPrefix };
          };

          const instant = check();
          if (instant.hasQuota) {
            return res(instant);
          }

          let attempts = 0;
          const interval = setInterval(() => {
            attempts++;
            const current = check();
            if (current.hasQuota || attempts >= 15) {
              clearInterval(interval);
              res(current);
            }
          }, 350);
        });
      }
    }, async (results) => {
      clearTimeout(timeoutTimer);
      cleanup();

      const res = results?.[0]?.result;
      const text = res?.text || '';
      const realPrefix = res?.detectedPrefix || prefix;

      if (res?.detectedPrefix && res.detectedPrefix !== prefix) {
        return resolve({
          success: false,
          reason: 'MISMATCH_ACCOUNT',
          message: `Trang Gemini đã chuyển từ profile "${prefix}" sang "${res.detectedPrefix}"; từ chối ghi Quota vào tài khoản mục tiêu.`
        });
      }

      if (!text) {
        return resolve({ success: false, reason: 'empty_dom' });
      }

      const pctRegex = /(?:Đã sử dụng|Used)\s*(\d+)\s*%/gi;
      const pctMatches = [];
      let match;
      while ((match = pctRegex.exec(text)) !== null) {
        pctMatches.push(parseInt(match[1], 10));
      }

      const resetDailyRegex = /(?:Đặt lại lúc|Resets at)\s*([0-9]{1,2}:[0-9]{2}(?:\s*[AP]M)?)/i;
      const resetDailyMatch = resetDailyRegex.exec(text);
      const currentResetText = resetDailyMatch ? `Đặt lại lúc ${resetDailyMatch[1].trim()}` : null;

      const resetWeeklyRegex = /(?:Đặt lại vào|Resets on)\s*([0-9]{1,2}\s+thg\s+[0-9]{1,2}(?:\s+lúc\s+[0-9]{1,2}:[0-9]{2})?|[A-Za-z]+\s+[0-9]{1,2}(?:\s+at\s+[0-9]{1,2}:[0-9]{2})?)/i;
      const resetWeeklyMatch = resetWeeklyRegex.exec(text);
      const weeklyResetText = resetWeeklyMatch ? `Đặt lại vào ${resetWeeklyMatch[1].trim()}` : null;

      const currentPct = pctMatches[0] !== undefined ? pctMatches[0] : null;
      const weeklyPct = pctMatches[1] !== undefined ? pctMatches[1] : null;

      if (currentPct !== null || currentResetText) {
        const quotaPayload = {
          has_5h: currentPct !== null,
          has_weekly: weeklyPct !== null,
          current_pct: currentPct,
          current_reset_text: currentResetText,
          weekly_pct: weeklyPct,
          weekly_reset_text: weeklyResetText,
          timestamp: Date.now(),
        };

        try {
          const activeServerUrl = getActiveServerUrl();
          const syncResponse = await fetch(`${activeServerUrl}/api/sync-quota`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              provider: 'gemini',
              account_id: targetAccountId || undefined,
              quota: quotaPayload,
              user_prefix: realPrefix,
            }),
            signal: AbortSignal.timeout(3000),
          });

          const syncDetail = await syncResponse.json().catch(() => ({}));
          if (!syncResponse.ok) {
            return resolve({
              success: false,
              reason: syncDetail.reason || 'SYNC_QUOTA_REJECTED',
              message: syncDetail.error || syncDetail.message || `Local Server từ chối Quota Gemini (HTTP ${syncResponse.status}).`
            });
          }

          console.log(`🎉 [Agents AI] Ghost Tab đã cào Quota thành công: [${currentPct}%]`, quotaPayload, 'Prefix:', realPrefix);
          resolve({ success: true, quota: quotaPayload });
        } catch (err) {
          resolve({ success: false, error: err.message });
        }
      } else {
        console.warn('⚠️ [Agents AI] Không tìm thấy mẫu hạn mức trong DOM Google');
        resolve({ success: false, reason: 'no_match' });
      }
    });
  };

  chrome.tabs.get(tabId, (tab) => {
    if (tab && tab.status === 'complete') {
      pollDom();
    } else {
      const listener = (id, info) => {
        if (id === tabId && info.status === 'complete') {
          chrome.tabs.onUpdated.removeListener(listener);
          pollDom();
        }
      };
      chrome.tabs.onUpdated.addListener(listener);
    }
  });
}
