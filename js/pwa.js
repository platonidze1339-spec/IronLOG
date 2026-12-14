// =========================================================================
// PWA: ИКОНКА iOS, SERVICE WORKER И ОФЛАЙН-СТАТУС
// =========================================================================

function generateAppleTouchIcon() {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 180;
    canvas.height = 180;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0c0d10';
    ctx.fillRect(0, 0, 180, 180);

    const grad = ctx.createRadialGradient(90, 90, 12, 90, 90, 84);
    grad.addColorStop(0, 'rgba(184, 255, 59, 0.28)');
    grad.addColorStop(1, 'rgba(184, 255, 59, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 180, 180);

    const x = 32, y = 32, w = 116, h = 116, r = 28;
    ctx.fillStyle = '#b8ff3b';
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0c0d10';
    ctx.beginPath();
    ctx.moveTo(98, 48);
    ctx.lineTo(62, 96);
    ctx.lineTo(88, 96);
    ctx.lineTo(82, 132);
    ctx.lineTo(118, 84);
    ctx.lineTo(92, 84);
    ctx.closePath();
    ctx.fill();

    const link = document.getElementById('appleTouchIcon');
    if (link) link.href = canvas.toDataURL('image/png');
  } catch (_) {}
}

function updateOnlineStatus() {
  const badge = document.getElementById('offlineBadge');
  if (badge) badge.classList.toggle('hidden', navigator.onLine);
}

function initPWA() {
  generateAppleTouchIcon();
  updateOnlineStatus();
  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
  }
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }
}
