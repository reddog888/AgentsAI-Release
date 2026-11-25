/**
 * Agents AI Local — Gateway Catalog
 * Single Source of Truth cho danh mục các API Gateway trên Frontend Dashboard.
 */
(() => {
  'use strict';

  const gwDef = (id, name, provider, domains, currency, normalizer, supportsGroupBilling = false) => ({
    id, name, provider, domains, badgeClass: `badge-${id}`, sourceBadgeClass: `is-${id}`, currency, protocol: normalizer, normalizer,
    ...(supportsGroupBilling ? { supportsGroupBilling: true } : {})
  });

  const GATEWAYS = {
    mwapi: gwDef('mwapi', 'Mwapi Gateway', 'claude', ['api.mwapi.dev'], 'USD', 'mwapi'),
    xpiki: gwDef('xpiki', 'Xpiki Gateway', 'all', ['api.xpiki.com'], 'CREDITS', 'xpiki'),
    linksapi: gwDef('linksapi', 'LinksAPI Gateway', 'all', ['linksapi.cn', 'api.linksapi.cn'], 'USD', 'newapi', true),
    boxying: gwDef('boxying', 'Boxying Gateway', 'all', ['www.boxying.com', 'boxying.com', 'api.boxying.com'], 'USD', 'newapi', true),
    uuapi: gwDef('uuapi', 'UU API Gateway', 'all', ['uuapi.io', 'api.uuapi.io', 'www.uuapi.io'], 'USD', 'mwapi', true),
    yetoken: gwDef('yetoken', 'YeToken Gateway', 'all', ['yetoken.vip', 'api.yetoken.vip', 'www.yetoken.vip'], 'CNY', 'newapi', true)
  };

  const DOMAIN_MAP = {};
  for (const gw of Object.values(GATEWAYS)) {
    for (const d of gw.domains) DOMAIN_MAP[d.toLowerCase()] = gw;
  }

  const RE_STRICT_PRIVATE = /^(?:127\.|10\.|192\.168\.)/;
  const OFFICIAL_DIRECT_HOSTS = new Set(['api.anthropic.com', 'api.openai.com', 'generativelanguage.googleapis.com']);

  function parseStrictHttpsUrl(baseUrl) {
    if (!baseUrl) return null;
    try {
      const u = new URL(String(baseUrl));
      return (u.protocol === 'https:' && !u.port && !u.username && !u.password) ? u : null;
    } catch {
      return null;
    }
  }

  function resolveGateway(baseUrl, provider = '') {
    const u = parseStrictHttpsUrl(baseUrl);
    if (!u) return null;
    const gw = DOMAIN_MAP[u.hostname.toLowerCase()];
    if (!gw) return null;
    const prov = String(provider || '').toLowerCase();
    return (gw.provider !== 'all' && prov && gw.provider !== prov) ? null : gw.id;
  }

  function currencySymbol(currency) {
    const c = String(currency || 'USD').toUpperCase();
    return (c === 'CNY' || c === 'RMB' || c === '¥') ? '¥' : (c === 'CREDITS' ? 'Credits' : '$');
  }

  function formatMoney(value, currency = 'USD', opts = {}) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      return `${String(currency || 'USD').toUpperCase()} chưa rõ`;
    }
    const sym = currencySymbol(currency);
    if (sym === 'Credits') return `${value.toLocaleString('vi-VN')} Credits`;
    const options = typeof opts === 'number' ? { decimals: opts, prefix: true, fixed: true } : (opts || {});
    const isSmall = value > 0 && value < 0.1;
    const maxDec = Number.isInteger(options.decimals) ? options.decimals : (isSmall && String(currency).toUpperCase() === 'CNY' ? 4 : 2);
    const minDec = Number.isInteger(options.minDecimals) ? options.minDecimals : (options.fixed ? maxDec : 0);
    const numStr = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: minDec,
      maximumFractionDigits: maxDec,
      useGrouping: false
    }).format(value);
    return options.prefix ? `${sym}${numStr}` : `${numStr}${sym}`;
  }

  function isCustomHttpsProxyHost(baseUrl) {
    const u = parseStrictHttpsUrl(baseUrl);
    if (!u) return false;
    const h = u.hostname.toLowerCase();
    return Boolean(h) && h !== 'localhost' && !h.endsWith('.local') && !h.endsWith('.internal')
      && !RE_STRICT_PRIVATE.test(h) && !OFFICIAL_DIRECT_HOSTS.has(h) && !DOMAIN_MAP[h];
  }

  window.GATEWAY_CATALOG = {
    gateways: GATEWAYS,
    getGateway: id => GATEWAYS[id] || null,
    resolveGateway,
    isCustomHttpsProxyHost,
    OFFICIAL_DIRECT_HOSTS,
    currencySymbol,
    formatMoney
  };
})();
