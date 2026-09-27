function formatTokenCount(num) {
  if (!num || num <= 0) return '0';
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'k';
  return num.toString();
}

function parseLiveResetTime(timeStr) {
  if (!timeStr) return null;
  const match = timeStr.match(/(\d{1,2}):(\d{2})(?:\s*([AP]M))?/i);
  if (!match) return null;

  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const ampm = match[3] ? match[3].toUpperCase() : null;

  if (ampm === 'PM' && hours < 12) hours += 12;
  if (ampm === 'AM' && hours === 12) hours = 0;

  const now = new Date();
  const resetDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0);

  if (resetDate.getTime() <= now.getTime()) {
    resetDate.setDate(resetDate.getDate() + 1);
  }
  return resetDate.getTime();
}

function formatResetCountdown(targetTime) {
  if (!targetTime) return '';
  const now = Date.now();
  const target = typeof targetTime === 'string' ? new Date(targetTime).getTime() : Number(targetTime);
  if (!target || isNaN(target)) return '';

  const diff = target - now;
  if (diff <= 0) return 'Đã reset';

  const days = Math.floor(diff / (24 * 3600000));
  const hours = Math.floor((diff % (24 * 3600000)) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);

  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

function updateAllCountdowns() {
  const elements = document.querySelectorAll('.quota-countdown-live');
  if (!elements.length) return;

  const now = Date.now();
  elements.forEach((el) => {
    const rawTarget = el.dataset.target;
    if (!rawTarget) return;

    let target = /^\d{12,14}$/.test(rawTarget) ? parseInt(rawTarget, 10) : new Date(rawTarget).getTime();
    if (!target || isNaN(target)) return;

    const diff = target - now;
    if (diff <= 0) {
      if (el.textContent !== 'Đã reset') {
        el.textContent = 'Đã reset';
        el.classList.add('is-ready');
      }
      return;
    }

    const days = Math.floor(diff / (24 * 3600000));
    const h = Math.floor((diff % (24 * 3600000)) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);

    let newText = '';
    if (days > 0) {
      newText = `còn ${days}d ${h}h`;
    } else if (h > 0) {
      newText = `còn ${h}h ${m}m`;
    } else {
      newText = `còn ${m}m ${s}s`;
    }

    if (el.textContent !== newText) {
      el.textContent = newText;
    }
  });
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
  }[m]));
}

// Gắn các hàm tiện ích lên window
window.formatResetCountdown = formatResetCountdown;
window.parseLiveResetTime = parseLiveResetTime;
window.formatTokenCount = formatTokenCount;
window.escapeHtml = escapeHtml;

// Khởi chạy timer đếm ngược tự động
setInterval(updateAllCountdowns, 1000);

