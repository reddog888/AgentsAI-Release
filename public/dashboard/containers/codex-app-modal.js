(() => {
  'use strict';
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const action = (label, name, id) => {
    const button = element('button', label, 'btn btn-secondary');
    button.type = 'button'; button.dataset.action = name;
    if (id) button.dataset.id = id;
    return button;
  };

  /** Text-only renderer. Names/paths from native metadata are untrusted data. */
  window.renderCodexAppSessions = data => {
    const select = document.getElementById('codex-app-project');
    const selected = select.value;
    const options = document.createDocumentFragment();
    const all = element('option', 'Tất cả project'); all.value = ''; options.append(all);
    for (const project of data.projects) {
      const option = element('option', project.name + ' — ' + project.workspace_root);
      option.value = project.workspace_root; options.append(option);
    }
    select.replaceChildren(options); select.value = selected;
    const list = document.createDocumentFragment();
    let lastWorkspace = null;
    for (const row of data.entries) {
      if (lastWorkspace !== row.workspace_root) {
        list.append(element('h4', row.workspace_root, 'codex-app-project-title'));
        lastWorkspace = row.workspace_root;
      }
      const item = element('article', undefined, 'codex-app-row');
      item.append(element('strong', row.name));
      item.append(element('p', row.archived ? 'Tại lần cập nhật: Đã lưu trữ'
        : 'Tại lần cập nhật: Chưa xác minh trạng thái Desktop'));
      item.append(element('code', row.id));
      if (row.updated_at) item.append(element('p', 'Cập nhật chat: ' + new Date(row.updated_at).toLocaleString('vi-VN')));
      const buttons = element('div', undefined, 'codex-app-row-actions');
      buttons.append(action('Sao chép ID', 'codex-app-copy', row.id));
      const binding = data.bindings.find(value => value.workspace_root === row.workspace_root);
      const active = binding?.thread_id === row.id;
      const use = action(active ? 'Đang dùng — cần xác minh' : 'Dùng phiên', 'codex-app-use', row.id);
      use.disabled = !row.can_use || !data.connection.available || row.archived;
      use.title = use.disabled ? 'Chưa xác minh được kênh gửi/nhận tới phiên Desktop.' : 'Chọn đúng phiên này cho project';
      buttons.append(use); item.append(buttons); list.append(item);
    }
    if (!data.entries.length) list.append(element('p', data.initialized ? 'Không có phiên phù hợp trong snapshot.' : 'Chưa tải danh mục.'));
    document.getElementById('codex-app-list').replaceChildren(list);
    document.getElementById('codex-app-page').textContent = `Trang ${data.page}/${data.page_count} · ${data.total} phiên`;
    document.querySelector('[data-action="codex-app-prev"]').disabled = data.page <= 1;
    document.querySelector('[data-action="codex-app-next"]').disabled = data.page >= data.page_count;
    document.getElementById('codex-app-observed').textContent = data.observed_at
      ? 'Snapshot: ' + new Date(data.observed_at).toLocaleString('vi-VN') + (data.stale ? ' · Dữ liệu cũ' : '') : 'Chưa có snapshot danh mục.';
  };
})();
