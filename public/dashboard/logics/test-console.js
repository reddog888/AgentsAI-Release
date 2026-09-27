/**
 * Agents AI Local — Test Console & Model Tester Logic
 */
(() => {
  'use strict';

  function initTestConsole() {
    const btnRunConsole = document.getElementById('btn-run-console');
    const btnRunText = document.getElementById('btn-run-text');
    const selectProvider = document.getElementById('select-provider');
    const inputPrompt = document.getElementById('input-prompt');
    const consoleOutputText = document.getElementById('console-output-text');
    const outputStatusBadge = document.getElementById('output-status-badge');
    const outputLatencyTag = document.getElementById('output-latency-tag');
    const btnCopyOutput = document.getElementById('btn-copy-output');
    const copyLabel = document.getElementById('copy-label');

    if (btnRunConsole) {
      btnRunConsole.addEventListener('click', async () => {
        const provider = selectProvider ? selectProvider.value : 'gemini';
        const prompt = inputPrompt ? inputPrompt.value.trim() : '';

        if (!prompt) {
          if (inputPrompt) inputPrompt.focus();
          return;
        }

        btnRunConsole.classList.add('loading');
        btnRunConsole.disabled = true;
        if (btnRunText) btnRunText.innerText = 'Đang xử lý...';
        if (outputStatusBadge) {
          outputStatusBadge.innerText = 'FETCHING';
          outputStatusBadge.style.color = 'var(--accent-orange)';
        }
        if (outputLatencyTag) outputLatencyTag.innerText = '...';
        if (consoleOutputText) consoleOutputText.innerText = '// Gửi prompt tới Bridge Gateway, chờ điều phối failover...';

        const startTime = performance.now();

        try {
          const res = await fetch('/api/test-call', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provider, prompt })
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

    if (btnCopyOutput && consoleOutputText) {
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
  document.addEventListener('DOMContentLoaded', initTestConsole);
})();
