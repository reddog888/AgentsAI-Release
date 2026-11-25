/**
 * Agents AI Local — Quota & Tier Pure Calculation Utilities
 * Các hàm thuần (pure functions) tính toán View-Model, Tier Badges và Ngưỡng Cảnh Báo.
 */
(() => {
  'use strict';

  const TIER_MAP = {
    ultra: { cls: 'tier-badge-ultra', label: 'ULTRA' },
    team: { cls: 'tier-badge-ultra', label: 'TEAM' },
    enterprise: { cls: 'tier-badge-enterprise', label: 'WORKSPACE' },
    pro: { cls: 'tier-badge-pro', label: 'PRO' },
    plus: { cls: 'tier-badge-plus', label: 'PLUS' },
    k12: { cls: 'tier-badge-k12', label: 'K12' },
    payg: { cls: 'tier-badge-k12', label: 'PAYG' },
    go: { cls: 'tier-badge-go', label: 'GO' },
    free: { cls: 'tier-badge-free', label: 'FREE' }
  };

  const FREE_TIER = { cls: 'tier-badge-free', label: 'FREE' };

  function resolveTierBadge(provider, tier) {
    const t = String(tier || '').toLowerCase().trim();
    if (TIER_MAP[t]) return TIER_MAP[t];

    if (t.includes('payg')) return TIER_MAP.payg;
    if (t.includes('20') || t.includes('ultra') || t.includes('team')) return TIER_MAP.ultra;
    if (t.includes('pro') || t.includes('5')) return TIER_MAP.pro;
    if (t.includes('plus')) return TIER_MAP.plus;
    if (t.includes('k12') || t.includes('edu')) return TIER_MAP.k12;
    if (t.includes('go')) return TIER_MAP.go;
    if (t.includes('enterprise') || t.includes('workspace')) return TIER_MAP.enterprise;

    return FREE_TIER;
  }

  /**
   * Tính toán class màu sắc hiển thị thanh Quota và phần trăm
   * KHÓA CỨNG ĐỊNH NGHĨA:
   * - Với IDE Mode & OpenAI (GPT): pct là % CÒN LẠI (Remaining %).
   * - Với Gemini & Claude Web: pct là % ĐÃ DÙNG (Used %).
   * 
   * @param {Object} params
   * @param {number} params.pct - Phần trăm Quota (0..100)
   * @param {boolean} [params.isIdeMode] - Chế độ IDE
   * @param {string} [params.status] - Trạng thái account ('active' | 'cooldown' | 'expired')
   * @param {string} [params.tier] - Hạng gói ('free' | 'pro' | 'k12'...)
   * @param {string} [params.provider] - Provider ('openai' | 'gemini' | 'claude')
   * @returns {{ fill: string, pct: string, tier: string }}
   */
  function getTierClass({ pct, isIdeMode, status, tier, provider, isRemaining = false }) {
    if (status === 'cooldown' || status === 'expired') {
      return { fill: 'quota-fill-cooldown', pct: 'quota-pct-cooldown', tier: 'is-cooldown' };
    }

    const cleanProv = String(provider || '').toLowerCase();
    const isRemainingFormat = Boolean(isRemaining || isIdeMode || cleanProv === 'openai');
    if (!Number.isFinite(pct)) return { fill: 'quota-fill-safe', pct: 'quota-pct-safe', tier: 'is-safe' };

    if (isRemainingFormat) {
      // Format % CÒN LẠI (Remaining %): Càng nhỏ càng nguy cấp
      if (pct <= 10) return { fill: 'quota-fill-critical', pct: 'quota-pct-critical', tier: 'is-critical' };
      if (pct <= 25) return { fill: 'quota-fill-warning', pct: 'quota-pct-warning', tier: 'is-warning' };
      return { fill: 'quota-fill-safe', pct: 'quota-pct-safe', tier: 'is-safe' };
    }

    // Format % ĐÃ DÙNG (Used %): Càng lớn càng nguy cấp (Gemini / Claude Web)
    const t = String(tier || '').toLowerCase();
    const isPaid = t !== 'free' && t !== '';
    if (pct >= (isPaid ? 92 : 85)) return { fill: 'quota-fill-critical', pct: 'quota-pct-critical', tier: 'is-critical' };
    if (pct >= (isPaid ? 75 : 65)) return { fill: 'quota-fill-warning', pct: 'quota-pct-warning', tier: 'is-warning' };
    return { fill: 'quota-fill-safe', pct: 'quota-pct-safe', tier: 'is-safe' };
  }

  function isApiAccountMode(acc) {
    return Boolean(acc && (acc.execution_mode ? acc.execution_mode === 'api' : acc.auth_type === 'api_key'));
  }

  window.resolveTierBadge = resolveTierBadge;
  window.isApiAccountMode = isApiAccountMode;
  /** Convert at the display boundary only; never mutate stored provider telemetry.
   * IDE/OpenAI meters are remaining; legacy Gemini/Claude Web meters are used.
   * Explicit semantics wins, allowing future providers to send remaining directly. */
  window.getRemainingQuotaPct = (pct, { provider, isIdeMode, quota } = {}) => {
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) return null;
    const semantics = quota?.percentage_semantics;
    const remaining = semantics === 'remaining' || (semantics !== 'used' && (isIdeMode || provider === 'openai'));
    return Math.round((remaining ? pct : 100 - pct) * 10) / 10;
  };
  window.getTierClass = getTierClass;
})();
