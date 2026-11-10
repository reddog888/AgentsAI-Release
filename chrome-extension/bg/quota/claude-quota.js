/**
 * Claude Quota Engine & Session Sync
 * Đồng bộ phiên làm việc và cookies cho Claude Pool
 */

import { syncProviderCookies } from '../cookie-extractor.js';
import { serverReadyPromise } from '../server-discovery.js';

export async function syncClaudeQuota(targetAccountId) {
  await serverReadyPromise;

  try {
    // 1. Đồng bộ cookies mới nhất của Claude
    const syncResult = await syncProviderCookies('claude', true, { accountId: targetAccountId });
    if (!syncResult?.success) return syncResult || { success: false, reason: 'COOKIE_SYNC_FAILED' };

    // Claude Web chưa công bố endpoint phần trăm quota ổn định. Dashboard dùng
    // rolling usage do backend tính; tuyệt đối không giả danh đây là Live Quota.
    return {
      success: true,
      quota_source: 'server_calculated',
      message: 'Đã đồng bộ session Claude; quota hiển thị là rolling usage của Local Server.'
    };
  } catch (err) {
    return {
      success: false,
      error: err.message
    };
  }
}
