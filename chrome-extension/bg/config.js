/**
 * Cấu hình & Biến tĩnh cho Background Service Worker
 */

export const CANDIDATES = ['http://127.0.0.1:8787', 'http://localhost:8787'];
export const COOLDOWN_MS = 300000; // 5 phút
export const ALARM_NAME = 'cookieSync';

export const SPECS = {
    gemini: {
        domain: 'google.com',
        trigger: '__Secure-1PSIDTS',
        filter: ['__Secure-1PSID', '__Secure-1PSIDTS', '__Secure-1PSIDCC', 'SID', 'HSID', 'SSID', 'APISID', 'SAPISID']
    },
    openai: {
        domain: 'chatgpt.com',
        trigger: 'session-token'
    },
    claude: {
        domain: 'claude.ai',
        trigger: 'sessionKey'
    }
};

export const OPENAI_QUOTA_ENDPOINTS = [
    'https://chatgpt.com/backend-api/wham/usage',
    'https://chatgpt.com/backend-api/settings/usage',
    'https://chatgpt.com/backend-api/accounts/check_limits',
    'https://chatgpt.com/backend-api/user_limits',
    'https://chatgpt.com/api/usage',
];

