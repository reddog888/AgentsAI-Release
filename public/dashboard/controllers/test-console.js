/**
 * Agents AI Local — Test Console Controller
 * Quản lý gửi yêu cầu kiểm thử model (theo Acc ghim hoặc chế độ "Khác" API Key bất kỳ trên RAM)
 * và sao chép kết quả JSON phản hồi.
 */
(() => {
  'use strict';

  const MAX_CUSTOM_MODELS = 5;

  function splitModelList(raw) {
    const out = [];
    const seen = new Set();
    for (const part of String(raw || '').split(/[\s,;]+/)) {
      const clean = part.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
    }
    return out;
  }

  function extractOriginSafe(rawUrl) {
    try {
      return new URL(String(rawUrl || '').trim()).origin.toLowerCase();
    } catch {
      /* invalid or incomplete URL while user is still typing */
      return '';
    }
  }

  function formatCompactNumber(val, decimals = 2) {
    if (typeof val !== 'number' || !Number.isFinite(val)) return '--';
    return val.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: decimals });
  }

  function formatUsageSummary(usage) {
    if (!usage || typeof usage !== 'object') return '';
    const parts = [];
    if (usage.input_tokens != null) parts.push(`in ${usage.input_tokens}`);
    if (usage.output_tokens != null) parts.push(`out ${usage.output_tokens}`);
    const cached = usage.cached_tokens || usage.cache_read_tokens || 0;
    if (cached > 0) parts.push(`cache ${cached}`);
    return parts.join(' / ');
  }

  function initTestConsole(root = document) {
    if (!root) root = document;
    const q = (sel, id) => (root.querySelector ? root.querySelector(sel) : document.getElementById(id));

    const form = q('#form-test-console', 'form-test-console');
    const btnRunConsole = q('#btn-run-console', 'btn-run-console');
    const btnRunText = q('#btn-run-text', 'btn-run-text');
    const btnInspectKey = q('#btn-inspect-key', 'btn-inspect-key');
    const btnInspectText = q('#btn-inspect-text', 'btn-inspect-text');
    const selectProvider = q('#select-provider', 'select-provider');
    const customPanel = q('#custom-test-panel', 'custom-test-panel');
    const inputCustomUrl = q('#input-custom-url', 'input-custom-url');
    const selectCustomProtocol = q('#select-custom-protocol', 'select-custom-protocol');
    const inputCustomKey = q('#input-custom-key', 'input-custom-key');
    const btnToggleKey = q('#btn-toggle-custom-key', 'btn-toggle-custom-key');
    const inputCustomModel = q('#input-custom-model', 'input-custom-model');
    const btnClearModel = q('#btn-clear-custom-model', 'btn-clear-custom-model');
    const modelCounter = q('#custom-model-counter', 'custom-model-counter');
    const quotaStrip = q('#custom-quota-strip', 'custom-quota-strip');
    const detectedModelsBar = q('#custom-detected-models', 'custom-detected-models');
    const inputPrompt = q('#input-prompt', 'input-prompt');
    const resultCards = q('#console-result-cards', 'console-result-cards');
    const consoleOutputText = q('#console-output-text', 'console-output-text');
    const outputStatusBadge = q('#output-status-badge', 'output-status-badge');
    const outputLatencyTag = q('#output-latency-tag', 'output-latency-tag');
    const btnCopyOutput = q('#btn-copy-output', 'btn-copy-output');
    const copyLabel = q('#copy-label', 'copy-label');

    let discoveredModels = [];

    const setStatusBadge = (text, color) => {
      if (!outputStatusBadge) return;
      outputStatusBadge.innerText = text;
      outputStatusBadge.style.color = color;
    };

    const syncActivePresetChips = () => {
      if (!customPanel || !inputCustomUrl) return;
      const activeOrigin = extractOriginSafe(inputCustomUrl.value);
      for (const chip of customPanel.querySelectorAll?.('[data-preset-url]') || []) {
        const presetOrigin = extractOriginSafe(chip.dataset?.presetUrl);
        chip.classList?.toggle('is-active', Boolean(activeOrigin && presetOrigin && activeOrigin === presetOrigin));
      }
    };

    const syncModelInputMeta = () => {
      const models = splitModelList(inputCustomModel ? inputCustomModel.value : '');
      const count = models.length;
      if (modelCounter) {
        modelCounter.textContent = `${count}/${MAX_CUSTOM_MODELS}`;
        modelCounter.classList?.toggle('is-limit', count === MAX_CUSTOM_MODELS);
        modelCounter.classList?.toggle('is-over', count > MAX_CUSTOM_MODELS);
      }
      if (btnClearModel) {
        const hasValue = Boolean(inputCustomModel && inputCustomModel.value.trim());
        btnClearModel.style.display = hasValue ? 'inline-flex' : 'none';
      }
      if (detectedModelsBar) {
        const selected = new Set(models.map(m => m.toLowerCase()));
        for (const chip of detectedModelsBar.querySelectorAll?.('[data-detected-model]') || []) {
          const val = String(chip.dataset?.detectedModel || '').toLowerCase();
          chip.classList?.toggle('is-selected', selected.has(val));
        }
      }
    };

    const clearQuotaStrip = () => {
      if (!quotaStrip) return;
      quotaStrip.style.display = 'none';
      quotaStrip.replaceChildren?.();
    };

    const renderQuotaStrip = (quotaInfo, modelsEndpointStatus, modelsEndpointError) => {
      if (!quotaStrip) return;
      if (!quotaInfo && !modelsEndpointError) {
        clearQuotaStrip();
        return;
      }
      const frag = document.createDocumentFragment();
      const addPill = (text, tone = '') => {
        const pill = document.createElement('span');
        pill.className = `quota-stat-pill mono${tone ? ` ${tone}` : ''}`;
        pill.textContent = text;
        frag.appendChild(pill);
      };

      if (quotaInfo?.gateway_type === 'mwapi_compatible') {
        if (quotaInfo.quota_exhausted === true) {
          addPill('HẾT QUOTA', 'is-danger');
        } else if (typeof quotaInfo.remaining_usd === 'number') {
          addPill(`Còn lại: $${formatCompactNumber(quotaInfo.remaining_usd)}`, 'is-ok');
        }
        if (typeof quotaInfo.used_usd === 'number') {
          addPill(`Đã dùng: $${formatCompactNumber(quotaInfo.used_usd)}`);
        }
        if (typeof quotaInfo.limit_usd === 'number') {
          addPill(`Giới hạn: $${formatCompactNumber(quotaInfo.limit_usd)}`);
        }
        if (typeof quotaInfo.total_requests === 'number') {
          addPill(`Requests: ${formatCompactNumber(quotaInfo.total_requests, 0)}`);
        }
      } else if (quotaInfo?.gateway_type === 'newapi_compatible') {
        if (quotaInfo.group) addPill(`Nhóm: ${quotaInfo.group}`);
        if (quotaInfo.unlimited_quota) {
          addPill('Còn lại: Không giới hạn', 'is-ok');
        } else if (typeof quotaInfo.remain_unit === 'number') {
          addPill(`Còn lại: ${formatCompactNumber(quotaInfo.remain_unit, 4)}`, quotaInfo.remain_unit > 0 ? 'is-ok' : 'is-danger');
        }
        if (typeof quotaInfo.used_unit === 'number') {
          addPill(`Đã dùng: ${formatCompactNumber(quotaInfo.used_unit, 4)}`);
        }
      }

      if (modelsEndpointError && modelsEndpointStatus) {
        addPill(`/v1/models: HTTP ${modelsEndpointStatus}`, 'is-warn');
      }

      quotaStrip.replaceChildren?.(frag);
      quotaStrip.style.display = 'flex';
    };

    const clearResultCards = () => {
      if (!resultCards) return;
      resultCards.style.display = 'none';
      resultCards.replaceChildren?.();
    };

    const renderResultCards = (payloadResult) => {
      if (!resultCards) return;
      const list = Array.isArray(payloadResult?.results) ? payloadResult.results : [];
      if (payloadResult?.mode !== 'custom_stateless' || list.length === 0) {
        clearResultCards();
        return;
      }
      const frag = document.createDocumentFragment();
      for (const item of list) {
        const row = document.createElement('div');
        row.className = 'result-card-row';

        const head = document.createElement('div');
        head.className = 'result-card-head';

        const title = document.createElement('div');
        title.className = 'result-card-title mono';

        const statusPill = document.createElement('span');
        statusPill.className = `result-status-pill mono ${item.ok ? 'is-ok' : 'is-err'}`;
        statusPill.textContent = item.ok ? 'OK' : `ERR ${item.http_status || 'NET'}`;
        title.appendChild(statusPill);

        const modelSpan = document.createElement('span');
        const observedSuffix = item.model_observed && item.model_observed !== item.model_requested
          ? ` -> ${item.model_observed}`
          : '';
        modelSpan.textContent = `${item.model_requested || 'unknown'}${observedSuffix}`;
        title.appendChild(modelSpan);

        const meta = document.createElement('div');
        meta.className = 'result-card-meta mono';
        const metaParts = [];
        if (item.protocol) {
          metaParts.push(item.auto_fallback_from ? `${item.protocol} (từ ${item.auto_fallback_from})` : item.protocol);
        }
        if (typeof item.latency_ms === 'number') metaParts.push(`${item.latency_ms} ms`);
        const usageText = formatUsageSummary(item.usage);
        if (usageText) metaParts.push(usageText);
        meta.textContent = metaParts.join(' | ');

        head.appendChild(title);
        head.appendChild(meta);
        row.appendChild(head);

        const body = document.createElement('div');
        body.className = `result-card-body${item.ok ? '' : ' is-err'}`;
        body.textContent = item.ok ? (item.text || '') : (item.error || 'Yêu cầu thất bại.');
        row.appendChild(body);

        frag.appendChild(row);
      }
      resultCards.replaceChildren?.(frag);
      resultCards.style.display = 'flex';
    };

    const renderDetectedModels = (models) => {
      discoveredModels = Array.isArray(models) ? models : [];
      if (!detectedModelsBar) return;
      if (!discoveredModels.length) {
        detectedModelsBar.style.display = 'none';
        detectedModelsBar.replaceChildren();
        return;
      }
      const frag = document.createDocumentFragment();
      const label = document.createElement('span');
      label.className = 'detected-models-label';
      label.textContent = `Model phát hiện (${discoveredModels.length}):`;
      frag.appendChild(label);

      if (discoveredModels.length > 1) {
        const pickAll = document.createElement('button');
        pickAll.type = 'button';
        pickAll.className = 'btn-preset-chip';
        pickAll.dataset.action = 'select-top-models';
        pickAll.textContent = `Chọn nhanh ${Math.min(MAX_CUSTOM_MODELS, discoveredModels.length)}`;
        frag.appendChild(pickAll);
      }

      const displayLimit = 24;
      for (const modelId of discoveredModels.slice(0, displayLimit)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-model-chip mono';
        btn.dataset.detectedModel = modelId;
        btn.textContent = modelId;
        frag.appendChild(btn);
      }
      if (discoveredModels.length > displayLimit) {
        const more = document.createElement('span');
        more.className = 'detected-models-more mono';
        more.textContent = `+${discoveredModels.length - displayLimit} khác (xem JSON)`;
        frag.appendChild(more);
      }

      detectedModelsBar.replaceChildren(frag);
      detectedModelsBar.style.display = 'flex';
      syncModelInputMeta();
    };

    const syncCustomModeVisibility = () => {
      const isCustom = selectProvider?.value === 'custom';
      if (customPanel) customPanel.style.display = isCustom ? 'flex' : 'none';
      if (btnInspectKey) btnInspectKey.style.display = isCustom ? 'inline-flex' : 'none';
      if (!isCustom) {
        clearResultCards();
      } else {
        syncActivePresetChips();
        syncModelInputMeta();
      }
    };

    if (form && !form.__initialized) {
      form.__initialized = true;
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (btnRunConsole && !btnRunConsole.disabled) {
          btnRunConsole.click?.();
        }
      });
    }

    if (selectProvider && !selectProvider.__initialized) {
      selectProvider.__initialized = true;
      selectProvider.addEventListener('change', syncCustomModeVisibility);
    }
    syncCustomModeVisibility();

    if (inputCustomUrl && !inputCustomUrl.__initialized) {
      inputCustomUrl.__initialized = true;
      inputCustomUrl.addEventListener('input', syncActivePresetChips);
    }

    if (inputCustomModel && !inputCustomModel.__initialized) {
      inputCustomModel.__initialized = true;
      inputCustomModel.addEventListener('input', syncModelInputMeta);
    }

    if (btnToggleKey && inputCustomKey && !btnToggleKey.__initialized) {
      btnToggleKey.__initialized = true;
      btnToggleKey.addEventListener('click', () => {
        const isHidden = inputCustomKey.type !== 'text';
        inputCustomKey.type = isHidden ? 'text' : 'password';
        btnToggleKey.textContent = isHidden ? 'Ẩn' : 'Hiện';
      });
    }

    if (btnClearModel && inputCustomModel && !btnClearModel.__initialized) {
      btnClearModel.__initialized = true;
      btnClearModel.addEventListener('click', () => {
        inputCustomModel.value = '';
        syncModelInputMeta();
        inputCustomModel.focus?.();
      });
    }

    if (customPanel && !customPanel.__initialized) {
      customPanel.__initialized = true;
      customPanel.addEventListener('click', (e) => {
        const presetBtn = e.target.closest?.('[data-preset-url]');
        if (presetBtn && inputCustomUrl) {
          inputCustomUrl.value = presetBtn.dataset.presetUrl || '';
          syncActivePresetChips();
          if (inputCustomKey && !inputCustomKey.value.trim()) inputCustomKey.focus();
          return;
        }
        const actionBtn = e.target.closest?.('[data-action="select-top-models"]');
        if (actionBtn && inputCustomModel && discoveredModels.length) {
          inputCustomModel.value = discoveredModels.slice(0, MAX_CUSTOM_MODELS).join(' ');
          syncModelInputMeta();
          return;
        }
        const modelBtn = e.target.closest?.('[data-detected-model]');
        if (modelBtn && inputCustomModel) {
          const targetId = String(modelBtn.dataset.detectedModel || '').trim();
          if (!targetId) return;
          const current = splitModelList(inputCustomModel.value);
          const idx = current.findIndex(m => m.toLowerCase() === targetId.toLowerCase());
          if (idx >= 0) {
            current.splice(idx, 1);
          } else if (current.length < MAX_CUSTOM_MODELS) {
            current.push(targetId);
          } else {
            setStatusBadge(`MAX ${MAX_CUSTOM_MODELS}`, 'var(--accent-orange)');
            return;
          }
          inputCustomModel.value = current.join(' ');
          syncModelInputMeta();
        }
      });
    }

    if (btnInspectKey && !btnInspectKey.__initialized) {
      btnInspectKey.__initialized = true;
      btnInspectKey.addEventListener('click', async () => {
        const baseUrl = inputCustomUrl ? inputCustomUrl.value.trim() : '';
        const apiKey = inputCustomKey ? inputCustomKey.value.trim() : '';
        if (!baseUrl) {
          setStatusBadge('MISSING URL', 'var(--accent-red)');
          if (consoleOutputText) consoleOutputText.innerText = '// Vui lòng nhập Endpoint / Base URL (ví dụ https://api.mwapi.dev).';
          inputCustomUrl?.focus();
          return;
        }
        if (!apiKey) {
          setStatusBadge('MISSING KEY', 'var(--accent-red)');
          if (consoleOutputText) consoleOutputText.innerText = '// Vui lòng dán API Key cần kiểm tra.';
          inputCustomKey?.focus();
          return;
        }

        btnInspectKey.classList.add('loading');
        btnInspectKey.disabled = true;
        if (btnRunConsole) btnRunConsole.disabled = true;
        if (btnInspectText) btnInspectText.innerText = 'Đang dò...';
        clearQuotaStrip();
        clearResultCards();
        setStatusBadge('INSPECTING', 'var(--accent-orange)');
        if (outputLatencyTag) outputLatencyTag.innerText = '...';
        if (consoleOutputText) consoleOutputText.innerText = `// Đang dò /v1/models & hạn mức tại ${baseUrl}...`;

        const startTime = performance.now();
        try {
          const res = await fetch('/api/test-call/inspect', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ baseUrl, apiKey }),
          });
          const elapsed = Math.round(performance.now() - startTime);
          if (outputLatencyTag) outputLatencyTag.innerText = `${elapsed} ms`;
          const result = await res.json();

          if (res.status === 404 && String(result?.message || '').includes('/api/test-call/inspect')) {
            setStatusBadge('RESTART SERVER', 'var(--accent-orange)');
            if (consoleOutputText) {
              consoleOutputText.innerText = `// Tiến trình Fastify trên cổng :8787 đang chạy bản cũ chưa nạp route mới.\n// Vui lòng bấm Ctrl+C trong terminal đang chạy server và khởi động lại bằng: node src/server.js\n\n${JSON.stringify(result, null, 2)}`;
            }
          } else if (res.ok && result.success !== false && !result.error) {
            if (result.quota_info?.quota_exhausted === true) {
              setStatusBadge('QUOTA 0 (EXHAUSTED)', 'var(--accent-orange)');
            } else {
              setStatusBadge('200 OK', 'var(--accent-green)');
            }
            renderQuotaStrip(result.quota_info, result.models_endpoint_status, result.models_endpoint_error);
            const found = Array.isArray(result.token_allowed_models) && result.token_allowed_models.length
              ? result.token_allowed_models
              : (Array.isArray(result.models) ? result.models : []);
            renderDetectedModels(found);
            if (inputCustomModel && !inputCustomModel.value.trim() && found.length > 0 && found.length <= MAX_CUSTOM_MODELS) {
              inputCustomModel.value = found.join(' ');
              syncModelInputMeta();
            }
            if (consoleOutputText) consoleOutputText.innerText = JSON.stringify(result, null, 2);
          } else {
            setStatusBadge(`ERR ${res.status || 'FAILED'}`, 'var(--accent-red)');
            if (consoleOutputText) consoleOutputText.innerText = JSON.stringify(result, null, 2);
          }
        } catch (err) {
          const elapsed = Math.round(performance.now() - startTime);
          if (outputLatencyTag) outputLatencyTag.innerText = `${elapsed} ms`;
          setStatusBadge('NETWORK ERROR', 'var(--accent-red)');
          if (consoleOutputText) consoleOutputText.innerText = `// Lỗi kết nối Bridge API:\n${err.message}`;
        } finally {
          btnInspectKey.classList.remove('loading');
          btnInspectKey.disabled = false;
          if (btnRunConsole) btnRunConsole.disabled = false;
          if (btnInspectText) btnInspectText.innerText = 'Dò Models & Hạn Mức Key';
        }
      });
    }

    if (btnRunConsole && !btnRunConsole.__initialized) {
      btnRunConsole.__initialized = true;
      btnRunConsole.addEventListener('click', async () => {
        const provider = selectProvider ? selectProvider.value : 'gemini';
        const prompt = inputPrompt ? inputPrompt.value.trim() : '';

        if (!prompt) {
          inputPrompt?.focus();
          return;
        }

        let payload;
        let statusLine;
        if (provider === 'custom') {
          const baseUrl = inputCustomUrl ? inputCustomUrl.value.trim() : '';
          const apiKey = inputCustomKey ? inputCustomKey.value.trim() : '';
          const modelRaw = inputCustomModel ? inputCustomModel.value.trim() : '';
          const protocol = selectCustomProtocol ? selectCustomProtocol.value : 'auto';
          if (!baseUrl) {
            setStatusBadge('MISSING URL', 'var(--accent-red)');
            if (consoleOutputText) consoleOutputText.innerText = '// Vui lòng nhập Endpoint / Base URL.';
            inputCustomUrl?.focus();
            return;
          }
          if (!apiKey) {
            setStatusBadge('MISSING KEY', 'var(--accent-red)');
            if (consoleOutputText) consoleOutputText.innerText = '// Vui lòng nhập API Key kiểm thử.';
            inputCustomKey?.focus();
            return;
          }
          if (!modelRaw) {
            setStatusBadge('MISSING MODEL', 'var(--accent-red)');
            if (consoleOutputText) consoleOutputText.innerText = '// Vui lòng nhập ít nhất 1 mã model (VD: kimi-k3 amazon-ergo grok-4.7).';
            inputCustomModel?.focus();
            return;
          }
          payload = { provider: 'custom', baseUrl, apiKey, protocol, model: modelRaw, prompt };
          statusLine = `// Gửi test trực tiếp (Stateless) tới ${baseUrl} [${modelRaw}] (${protocol})...`;
        } else {
          const activeCfg = (typeof window.loadActiveConfig === 'function')
            ? window.loadActiveConfig(provider)
            : { modelId: 'auto', reasoningStep: 3 };
          const model = activeCfg?.modelId || 'auto';
          const reasoningStep = activeCfg?.reasoningStep || 3;
          payload = { provider, prompt, model, reasoningStep };
          statusLine = `// Gửi prompt tới ${provider.toUpperCase()} [${model}] (Reasoning: ${reasoningStep}), chờ phản hồi...`;
        }

        btnRunConsole.classList.add('loading');
        btnRunConsole.disabled = true;
        if (btnInspectKey) btnInspectKey.disabled = true;
        if (btnRunText) btnRunText.innerText = 'Đang xử lý...';
        clearResultCards();
        setStatusBadge('FETCHING', 'var(--accent-orange)');
        if (outputLatencyTag) outputLatencyTag.innerText = '...';
        if (consoleOutputText) consoleOutputText.innerText = statusLine;

        const startTime = performance.now();

        try {
          const res = await fetch('/api/test-call', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });

          const elapsed = Math.round(performance.now() - startTime);
          if (outputLatencyTag) outputLatencyTag.innerText = `${elapsed} ms`;

          const result = await res.json();

          if (provider === 'custom' && res.status === 400 && result?.error === 'Unsupported provider') {
            setStatusBadge('RESTART SERVER', 'var(--accent-orange)');
            if (consoleOutputText) {
              consoleOutputText.innerText = `// Tiến trình Fastify trên cổng :8787 đang chạy bản cũ chưa nạp chế độ "Khác".\n// Vui lòng bấm Ctrl+C trong terminal đang chạy server và khởi động lại bằng: node src/server.js\n\n${JSON.stringify(result, null, 2)}`;
            }
          } else {
            if (res.ok && result.success === true && !result.error) {
              setStatusBadge('200 OK', 'var(--accent-green)');
            } else if (res.ok && result.partial === true) {
              const p = result.summary?.passed ?? 0;
              const t = result.summary?.total ?? 0;
              setStatusBadge(`PARTIAL ${p}/${t}`, 'var(--accent-orange)');
            } else {
              setStatusBadge(`ERR ${res.status || 'FAILED'}`, 'var(--accent-red)');
            }
            renderResultCards(result);
            if (consoleOutputText) consoleOutputText.innerText = JSON.stringify(result, null, 2);
          }
        } catch (err) {
          const elapsed = Math.round(performance.now() - startTime);
          if (outputLatencyTag) outputLatencyTag.innerText = `${elapsed} ms`;
          setStatusBadge('NETWORK ERROR', 'var(--accent-red)');
          if (consoleOutputText) consoleOutputText.innerText = `// Lỗi kết nối Bridge API:\n${err.message}`;
        } finally {
          btnRunConsole.classList.remove('loading');
          btnRunConsole.disabled = false;
          if (btnInspectKey) btnInspectKey.disabled = false;
          if (btnRunText) btnRunText.innerText = 'Gửi Yêu Cầu Test';
          if (provider !== 'custom' && typeof window.fetchAccounts === 'function') {
            window.fetchAccounts();
          }
        }
      });
    }

    if (btnCopyOutput && consoleOutputText && !btnCopyOutput.__initialized) {
      btnCopyOutput.__initialized = true;
      btnCopyOutput.addEventListener('click', async () => {
        const text = consoleOutputText.innerText;
        if (!text || text.startsWith('// Kết quả')) return;

        try {
          await navigator.clipboard.writeText(text);
          if (copyLabel) copyLabel.innerText = 'Đã chép!';
          setTimeout(() => {
            if (copyLabel) copyLabel.innerText = 'Copy JSON';
          }, 1800);
        } catch (err) {
          console.warn('Không thể sao chép văn bản:', err);
        }
      });
    }
  }

  window.initTestConsole = initTestConsole;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTestConsole);
  } else {
    initTestConsole();
  }
})();
