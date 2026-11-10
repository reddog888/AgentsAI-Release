/**
 * Agents AI Local — Test Console Controller
 * Quản lý gửi yêu cầu kiểm thử model và sao chép kết quả JSON phản hồi.
 * Tích hợp tự động truyền Canonical Model ID & Reasoning Effort đã cấu hình.
 */
(() => {
  'use strict';

  function initTestConsole(root = document) {
    if (!root) root = document;
    const btnRunConsole = root.querySelector ? root.querySelector('#btn-run-console') : document.getElementById('btn-run-console');
    const btnRunText = root.querySelector ? root.querySelector('#btn-run-text') : document.getElementById('btn-run-text');
    const selectProvider = root.querySelector ? root.querySelector('#select-provider') : document.getElementById('select-provider');
    const inputPrompt = root.querySelector ? root.querySelector('#input-prompt') : document.getElementById('input-prompt');
    const consoleOutputText = root.querySelector ? root.querySelector('#console-output-text') : document.getElementById('console-output-text');
    const outputStatusBadge = root.querySelector ? root.querySelector('#output-status-badge') : document.getElementById('output-status-badge');
    const outputLatencyTag = root.querySelector ? root.querySelector('#output-latency-tag') : document.getElementById('output-latency-tag');
    const btnCopyOutput = root.querySelector ? root.querySelector('#btn-copy-output') : document.getElementById('btn-copy-output');
    const copyLabel = root.querySelector ? root.querySelector('#copy-label') : document.getElementById('copy-label');

    if (btnRunConsole && !btnRunConsole.__initialized) {
      btnRunConsole.__initialized = true;
      btnRunConsole.addEventListener('click', async () => {
        const provider = selectProvider ? selectProvider.value : 'gemini';
        const prompt = inputPrompt ? inputPrompt.value.trim() : '';

        if (!prompt) {
          if (inputPrompt) inputPrompt.focus();
          return;
        }

        // Đọc cấu hình Model & Reasoning đang kích hoạt cho Provider
        const activeCfg = (typeof window.loadActiveConfig === 'function')
          ? window.loadActiveConfig(provider)
          : { modelId: 'auto', reasoningStep: 3 };

        const model = activeCfg?.modelId || 'auto';
        const reasoningStep = activeCfg?.reasoningStep || 3;

        btnRunConsole.classList.add('loading');
        btnRunConsole.disabled = true;
        if (btnRunText) btnRunText.innerText = 'Đang xử lý...';
        if (outputStatusBadge) {
          outputStatusBadge.innerText = 'FETCHING';
          outputStatusBadge.style.color = 'var(--accent-orange)';
        }
        if (outputLatencyTag) outputLatencyTag.innerText = '...';
        if (consoleOutputText) consoleOutputText.innerText = `// Gửi prompt tới ${provider.toUpperCase()} [${model}] (Reasoning: ${reasoningStep}), chờ phản hồi...`;

        const startTime = performance.now();

        try {
          const res = await fetch('/api/test-call', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              provider,
              prompt,
              model,
              reasoningStep
            })
          });

          const elapsed = Math.round(performance.now() - startTime);
          if (outputLatencyTag) outputLatencyTag.innerText = `${elapsed} ms`;

          const result = await res.json();

          if (outputStatusBadge) {
            if (res.ok && !result.error) {
              outputStatusBadge.innerText = '200 OK';
              outputStatusBadge.style.color = 'var(--accent-green)';
            } else {
              outputStatusBadge.innerText = `ERR ${res.status || 'FAILED'}`;
              outputStatusBadge.style.color = 'var(--accent-red)';
            }
          }

          if (consoleOutputText) consoleOutputText.innerText = JSON.stringify(result, null, 2);
        } catch (err) {
          const elapsed = Math.round(performance.now() - startTime);
          if (outputLatencyTag) outputLatencyTag.innerText = `${elapsed} ms`;
          if (outputStatusBadge) {
            outputStatusBadge.innerText = 'NETWORK ERROR';
            outputStatusBadge.style.color = 'var(--accent-red)';
          }
          if (consoleOutputText) consoleOutputText.innerText = `// Lỗi kết nối Bridge API:\n${err.message}`;
        } finally {
          btnRunConsole.classList.remove('loading');
          btnRunConsole.disabled = false;
          if (btnRunText) btnRunText.innerText = 'Gửi Yêu Cầu Test';
          if (typeof window.fetchAccounts === 'function') {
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
