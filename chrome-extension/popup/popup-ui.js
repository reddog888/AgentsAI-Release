/**
 * Agents AI Popup — UI Renderer & DOM Bindings
 */

export function getDOMElements() {
  const $ = (id) => document.getElementById(id);
  return {
    toggle: $('autoSyncToggle'),
    mainBtn: $('mainActionBtn'),
    btnLabel: $('btnLabel'),
    noticeBox: $('noticeBox'),
    serverSub: $('serverSub'),
    bindSessionBtn: $('bindSessionBtn'),
    bindSessionLabel: $('bindSessionLabel'),
    copyBtn: $('copyCookiesBtn'),
    copyBtnLabel: $('copyBtnLabel'),
    accountPickerWrap: $('accountPickerWrap'),
    targetAccountSelect: $('targetAccountSelect'),
    tabName: $('tabName'),
    tabDomain: $('tabDomain'),
    tabBadge: $('tabBadge'),
    tabBadgeText: $('tabBadgeText'),
  };
}

export function setNotice(noticeBox, text, type = '') {
  if (!noticeBox) return;
  noticeBox.textContent = text;
  noticeBox.className = `notice-box ${type}`.trim();
}

export function renderTabInfo(elements, host, cfg, detectedUserPrefix, detectedConversationId) {
  const { tabName, tabDomain, tabBadge, tabBadgeText, mainBtn, btnLabel, copyBtn, bindSessionBtn, bindSessionLabel, accountPickerWrap, noticeBox } = elements;

  if (cfg) {
    const accLabel = detectedUserPrefix ? ` [${detectedUserPrefix}]` : '';
    tabName.textContent = cfg.name + accLabel;
    tabDomain.textContent = host;
    tabBadge.className = 'tab-status ready';
    tabBadgeText.textContent = 'Hỗ trợ';
    mainBtn.disabled = false;
    btnLabel.textContent = `Đồng Bộ ${cfg.name}${accLabel}`;

    if (detectedConversationId && bindSessionBtn) {
      bindSessionBtn.style.display = 'block';
      if (bindSessionLabel) {
        bindSessionLabel.textContent = `📌 Dùng Phiên Này [${detectedConversationId.slice(0, 8)}...]`;
      }
      setNotice(noticeBox, `Đang mở phiên chat ${cfg.name} [${detectedConversationId.slice(0, 8)}...]. Bấm "Dùng Phiên Này" để kết nối với IDE.`);
    } else {
      if (bindSessionBtn) bindSessionBtn.style.display = 'none';
      setNotice(noticeBox, `Đang mở ${cfg.name}${accLabel ? ` (Phiên ${detectedUserPrefix})` : ''}. Bấm nút để đồng bộ cookie vào Agents AI.`);
    }
  } else {
    tabName.textContent = 'Không Hỗ Trợ AI';
    tabDomain.textContent = host || 'Trang nội bộ';
    tabBadge.className = 'tab-status unsupported';
    tabBadgeText.textContent = 'Bỏ qua';
    mainBtn.disabled = true;
    btnLabel.textContent = 'Web Này Không Hỗ Trợ';
    if (copyBtn) copyBtn.style.display = 'none';
    if (bindSessionBtn) bindSessionBtn.style.display = 'none';
    if (accountPickerWrap) accountPickerWrap.style.display = 'none';
    setNotice(noticeBox, 'Trang này không phải Gemini, ChatGPT hoặc Claude. Không thể đồng bộ.', 'warning');
  }
}
