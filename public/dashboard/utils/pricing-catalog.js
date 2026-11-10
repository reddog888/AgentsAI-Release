/**
 * Agents AI Local — Models & Pricing Catalog (Single Source of Truth)
 * Quản lý tập trung danh mục mô hình AI (Claude, Gemini, GPT), các gói hạn mức và thông tin liên hệ.
 * Tái sử dụng đồng bộ trên toàn hệ thống: Dashboard View, Modal, /pricing và /reddog.
 */
(() => {
  'use strict';

  const PRICING_CATALOG = {
    // 1. Danh mục Mô hình AI (Không kèm số phiên bản để đảm bảo trường tồn khi update)
    models: {
      claude: ['Fable', 'Opus', 'Sonnet', 'Haiku'],
      gemini: ['Flash', 'Pro'],
      gpt: ['GPT'],

      // Helpers định dạng chuỗi
      get claudeList() {
        return this.claude.join(', ');
      },
      get claudeAnd() {
        const arr = [...this.claude];
        const last = arr.pop();
        return arr.length ? `${arr.join(', ')} & ${last}` : last;
      },
      get claudeBullets() {
        return this.claude.join(' • ');
      },
      get tokenSubtitle() {
        return `Gemini (${this.gemini.join(', ')}) · ${this.gpt.join(', ')} · Claude (${this.claude.join(', ')})`;
      },
      get tokenBullets() {
        return `${this.gemini.join('/')} • ${this.gpt.join('/')} • ${this.claude.join('/')}`;
      }
    },

    // 2. Bảng Giá Nạp Quy Chuẩn (Single Source of Truth)
    tiersDollar: [
      { key: 'd1', tag: 'Khởi đầu', amount: '50', unit: '$', val: '50$', vnd: '25.000₫' },
      { key: 'd2', tag: 'Cơ bản', amount: '100', unit: '$', val: '100$', vnd: '45.000₫' },
      { key: 'd3', tag: 'Phổ biến', amount: '150', unit: '$', val: '150$', vnd: '65.000₫', popular: true },
      { key: 'd4', tag: 'Nâng cao', amount: '200', unit: '$', val: '200$', vnd: '80.000₫', wide: true },
      { key: 'd5', tag: 'Tiết kiệm nhất', amount: '500', unit: '$', val: '500$', vnd: '180.000₫', highlight: true, wide: true },
    ],

    tiersToken: [
      { key: 't1', tag: 'Khởi đầu', amount: '2,5', unit: 'M', val: '2,5M', vnd: '20.000₫' },
      { key: 't2', tag: 'Cơ bản', amount: '5', unit: 'M', val: '5M', vnd: '35.000₫' },
      { key: 't3', tag: 'Phổ biến', amount: '10', unit: 'M', val: '10M', vnd: '65.000₫', popular: true },
      { key: 't4', tag: 'Nâng cao', amount: '15', unit: 'M', val: '15M', vnd: '90.000₫', wide: true },
      { key: 't5', tag: 'Tiết kiệm nhất', amount: '25', unit: 'M', val: '25M', vnd: '140.000₫', highlight: true, wide: true },
    ],

    // 3. Kênh Liên Hệ & Kích Hoạt
    contact: {
      facebookUrl: 'https://www.facebook.com/people/Voxen/61592573281090/',
      facebookName: 'Voxen',
      hotline: '09xx.xxx.xxx',
      activationNote: 'Kích hoạt theo ID'
    },

    /**
     * Single-pass O(N) hydration cho toàn bộ phần tử có [data-catalog]
     * @param {HTMLElement|Document|DocumentFragment} root
     */
    hydrate(root = document) {
      if (!root || !root.querySelectorAll) return;

      const bindings = {
        'claude-list': this.models.claudeList,
        'claude-and': this.models.claudeAnd,
        'claude-bullets': this.models.claudeBullets,
        'token-subtitle': this.models.tokenSubtitle,
        'token-bullets': this.models.tokenBullets,
        'contact-fb-link': this.contact.facebookUrl,
        'contact-fb-name': this.contact.facebookName,
        'contact-hotline': this.contact.hotline,
        'contact-activation': this.contact.activationNote,
        'dollar-start-vnd': this.tiersDollar[0]?.vnd || '25.000₫',
        'token-start-vnd': this.tiersToken[0]?.vnd || '20.000₫'
      };

      for (const tier of [...this.tiersDollar, ...this.tiersToken]) {
        bindings[`tier-${tier.key}-tag`] = tier.tag;
        bindings[`tier-${tier.key}-vnd`] = tier.vnd;
      }

      const nodes = root.querySelectorAll('[data-catalog]');
      for (const el of nodes) {
        const key = el.getAttribute('data-catalog');
        const val = bindings[key];
        if (!val) continue;
        if (el.tagName === 'A' && key.startsWith('contact-fb-link')) {
          el.href = val;
        } else {
          el.textContent = val;
        }
      }
    }
  };

  // Expose toàn cục cho Vanilla JS
  window.PRICING_CATALOG = PRICING_CATALOG;
  window.PricingCatalog = PRICING_CATALOG;

  // Auto hydrate khi DOM sẵn sàng
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => PRICING_CATALOG.hydrate());
    } else {
      PRICING_CATALOG.hydrate();
    }
  }
})();

