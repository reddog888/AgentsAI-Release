/**
 * Agents AI Chrome Extension — Background Service Worker (Modular Orchestrator)
 * Đạt chuẩn Tri-Layer Modularity, siêu nhẹ (<50 dòng), điều phối các module con
 */

import { SPECS, ALARM_NAME } from './bg/config.js';
import { isAutoSyncEnabled } from './bg/server-discovery.js';
import { syncProviderCookies } from './bg/cookie-extractor.js';
import { pollBridgeLoop, startBridgeWorker } from './bg/bridge-worker.js';
import { setupMessageRouter } from './bg/message-router.js';

// =========================================================================
// 1. REACTIVE SYNC (Lắng nghe Cookie thay đổi)
// =========================================================================
chrome.cookies.onChanged.addListener(({ removed, cookie }) => {
  if (!isAutoSyncEnabled() || removed) return;

  const domain = cookie.domain || '';
  const name = cookie.name || '';
  let provider = null;

  if (domain.includes('google.com') && name === SPECS.gemini.trigger) provider = 'gemini';
  else if ((domain.includes('chatgpt.com') || domain.includes('openai.com')) && name.includes(SPECS.openai.trigger)) provider = 'openai';
  else if (domain.includes('claude.ai') && name === SPECS.claude.trigger) provider = 'claude';

  if (provider) {
    syncProviderCookies(provider, false);
  }
});

// =========================================================================
// 2. PROACTIVE SYNC & ALARMS (Khởi động & Chu kỳ định kỳ)
// =========================================================================
chrome.runtime.onStartup.addListener(() => {
  ['gemini', 'openai', 'claude'].forEach((p) => syncProviderCookies(p, true));
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: 15 });
  chrome.alarms.create('bridgeKeepAlive', { periodInMinutes: 0.5 });
  ['gemini', 'openai', 'claude'].forEach((p) => syncProviderCookies(p, true));
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    ['gemini', 'openai', 'claude'].forEach((p) => syncProviderCookies(p, false));
  } else if (alarm.name === 'bridgeKeepAlive') {
    pollBridgeLoop();
  }
});

// =========================================================================
// 3. MESSAGE ROUTING & BRIDGE WORKER
// =========================================================================
setupMessageRouter();
startBridgeWorker();
