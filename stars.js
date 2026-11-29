(() => {
  'use strict';

  const canvas = document.getElementById('starfield');
  if (!canvas || typeof canvas.getContext !== 'function') return;
  let context;
  try {
    context = canvas.getContext('2d', { alpha: true });
  } catch {
    return;
  }
  if (!context) return;

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = { x: 0, y: 0, active: false };
  const repelRadius = 155;
  let width = 1;
  let height = 1;
  let stars = [];
  let frame = null;
  let resizeTimer = null;
  let previousTime = 0;
  let animationTime = 0;

  const createStar = () => ({
    nx: Math.random(),
    ny: Math.random(),
    driftX: (Math.random() - 0.5) * 5,
    driftY: -1.5 - Math.random() * 3.5,
    radius: 0.45 + Math.random() * 0.85,
    opacity: 0.15 + Math.random() * 0.28,
    phase: Math.random() * Math.PI * 2,
    twinkleRate: 0.3 + Math.random() * 0.5,
    warm: Math.random() > 0.82,
    offsetX: 0,
    offsetY: 0,
    velocityX: 0,
    velocityY: 0,
  });

  const resetOffsets = () => {
    for (const star of stars) {
      star.offsetX = 0;
      star.offsetY = 0;
      star.velocityX = 0;
      star.velocityY = 0;
    }
  };

  const resize = () => {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = width <= 760 ? 60 : Math.min(140, Math.max(100, Math.round(width * height / 12000)));
    stars = Array.from({ length: count }, (_, index) => stars[index] || createStar());
    resetOffsets();
    pointer.active = false;
  };

  const paint = (delta, animate) => {
    context.clearRect(0, 0, width, height);
    for (const star of stars) {
      if (animate) {
        // Drift is measured in CSS pixels, independent of the display density.
        star.nx = (star.nx + star.driftX * delta / width + 1) % 1;
        star.ny = (star.ny + star.driftY * delta / height + 1) % 1;
        let forceX = -12 * star.offsetX;
        let forceY = -12 * star.offsetY;
        if (pointer.active) {
          const dx = star.nx * width + star.offsetX - pointer.x;
          const dy = star.ny * height + star.offsetY - pointer.y;
          const distance = Math.hypot(dx, dy);
          if (distance < repelRadius) {
            const falloff = 1 - distance / repelRadius;
            const force = 1050 * falloff * falloff;
            // At the exact center, a fixed angle prevents an undefined direction.
            const directionX = distance > 0.1 ? dx / distance : Math.cos(star.phase);
            const directionY = distance > 0.1 ? dy / distance : Math.sin(star.phase);
            forceX += directionX * force;
            forceY += directionY * force;
          }
        }
        const damping = Math.exp(-5 * delta);
        star.velocityX = (star.velocityX + forceX * delta) * damping;
        star.velocityY = (star.velocityY + forceY * delta) * damping;
        star.offsetX += star.velocityX * delta;
        star.offsetY += star.velocityY * delta;
      }

      const twinkle = animate ? 0.82 + Math.sin(animationTime * star.twinkleRate + star.phase) * 0.18 : 1;
      context.globalAlpha = star.opacity * twinkle;
      context.fillStyle = star.warm ? '#dec79e' : '#eee9dc';
      context.beginPath();
      context.arc(star.nx * width + star.offsetX, star.ny * height + star.offsetY, star.radius, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  };

  const stop = () => {
    if (frame !== null) window.cancelAnimationFrame(frame);
    frame = null;
    previousTime = 0;
  };

  const tick = (now) => {
    frame = null;
    if (document.hidden || motion.matches) return;
    const delta = previousTime ? Math.min(0.033, Math.max(0, (now - previousTime) / 1000)) : 0;
    previousTime = now;
    animationTime += delta;
    paint(delta, true);
    frame = window.requestAnimationFrame(tick);
  };

  const synchronize = () => {
    stop();
    if (document.hidden) return;
    if (motion.matches) {
      pointer.active = false;
      resetOffsets();
      paint(0, false);
    } else {
      frame = window.requestAnimationFrame(tick);
    }
  };

  const scheduleResize = () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      resize();
      synchronize();
    }, 150);
  };

  window.addEventListener('pointermove', (event) => {
    if (motion.matches || document.hidden || !['mouse', 'pen'].includes(event.pointerType)) return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.active = true;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { pointer.active = false; });
  window.addEventListener('blur', () => { pointer.active = false; });
  window.addEventListener('resize', scheduleResize, { passive: true });
  window.addEventListener('orientationchange', scheduleResize, { passive: true });
  document.addEventListener('visibilitychange', () => {
    pointer.active = false;
    synchronize();
  });
  motion.addEventListener('change', synchronize);

  canvas.setAttribute('aria-hidden', 'true');
  resize();
  synchronize();
})();
