(() => {
  'use strict';

  const art = document.querySelector('.flower-art');
  const scene = document.querySelector('.flower-scene');
  const canvas = document.getElementById('flower-pollen');
  const button = document.querySelector('.flower-bloom');
  const hint = document.getElementById('flower-hint');
  if (!art || !scene || !button || !hint) return;
  let context;
  try { context = canvas?.getContext('2d', { alpha: true }); } catch { /* Pointer sculpting works without the pollen layer. */ }

  const state = { x: 0, y: 0, hover: 0, windX: 0, windY: 0, unravel: 0, pulses: [] };
  const pointer = { x: 0, y: 0, active: false, lastX: 0, lastY: 0, lastTime: 0 };
  const motes = [];
  let status = { ready: art.classList.contains('is-ready'), paused: document.querySelector('.flower-toggle')?.getAttribute('aria-pressed') === 'true', reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches, active: !document.hidden, mobile: window.matchMedia('(max-width: 760px)').matches };
  let width = 1;
  let height = 1;
  let held = false;
  let holdAge = 0;
  let automaticBloom = 0;
  let lastTrail = 0;
  let lastHint = '';

  const enabled = () => status.ready && status.active && !status.paused && !status.reduced;
  const publish = () => scene.dispatchEvent(new CustomEvent('flower:interaction', { detail: state }));
  const setHint = () => {
    const text = !status.ready ? 'A little room to grow.' : status.reduced ? 'A moment of stillness.' : status.paused ? 'Motion paused.' : held ? 'Release to bring it back.' : automaticBloom > 0 ? 'Every point finds its way home.' : status.mobile ? 'Tap Unravel. Watch it return.' : 'Move to sculpt. Hold to unravel.';
    if (text !== lastHint || hint.textContent !== text) { hint.textContent = text; lastHint = text; }
  };
  const resize = () => {
    const rect = scene.getBoundingClientRect();
    width = Math.max(1, rect.width); height = Math.max(1, rect.height);
    if (!canvas || !context) return;
    const ratio = Math.min(window.devicePixelRatio || 1, status.mobile ? 1.5 : 1.75);
    const w = Math.round(width * ratio), h = Math.round(height * ratio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      motes.length = 0;
    }
  };
  const getPoint = event => {
    const rect = scene.getBoundingClientRect();
    if (!rect.width || !rect.height || event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return null;
    return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
  };
  const isControl = event => Boolean(event.target?.closest?.('a,button,input,textarea,select,[contenteditable="true"]'));
  const spawn = (x, y, count = 2, burst = false) => {
    if (!context) return;
    for (let i = 0; i < count; i++) {
      if (motes.length >= 96) motes.shift();
      const angle = Math.random() * Math.PI * 2;
      const speed = burst ? 35 + Math.random() * 90 : 4 + Math.random() * 18;
      const life = burst ? 1.1 + Math.random() * 1.1 : 1.7 + Math.random() * 2;
      motes.push({ x, y, vx: Math.cos(angle) * speed + state.windX * 25, vy: Math.sin(angle) * speed - 12 + state.windY * 25, life, maxLife: life, radius: .55 + Math.random() * 1.1, warm: Math.random() > .28 });
    }
  };
  const burst = (x, y) => {
    if (!enabled()) return;
    if (state.pulses.length >= 4) state.pulses.shift();
    state.pulses.push({ x: x * 2 - 1, y: 1 - y * 2, age: 0, strength: 1 });
    spawn(x * width, y * height, 22, true);
  };
  const release = () => {
    held = false; holdAge = 0;
    art.classList.remove('is-unraveling');
    setHint();
  };
  const reset = () => {
    release(); automaticBloom = 0;
    state.hover = 0; state.unravel = 0; state.windX = 0; state.windY = 0;
    pointer.active = false; pointer.lastTime = 0;
    state.pulses.length = 0; motes.length = 0;
    art.dataset.bloomPhase = 'bloom';
    context?.clearRect(0, 0, width, height);
    publish();
  };

  const paint = delta => {
    if (!context) return;
    const ctx = context;
    ctx.clearRect(0, 0, width, height);
    if (status.reduced) return;
    if (motes.length < 28) {
      const phase = Math.random() * Math.PI * 2;
      spawn(width * (.5 + Math.cos(phase) * .18), height * (.45 + Math.sin(phase) * .21), 1);
    }
    const px = (state.x + 1) * .5 * width, py = (state.y + 1) * .5 * height;
    for (let i = motes.length - 1; i >= 0; i--) {
      const mote = motes[i]; mote.life -= delta;
      if (mote.life <= 0) { motes.splice(i, 1); continue; }
      const dx = mote.x - px, dy = mote.y - py, distance = Math.max(16, Math.hypot(dx, dy));
      const influence = Math.max(0, 1 - distance / 160) * state.hover;
      mote.vx += (-dy / distance * 90 + state.windX * 38) * influence * delta;
      mote.vy += ((dx / distance * 90 + state.windY * 38) * influence - 3) * delta;
      const drag = Math.exp(-.7 * delta);
      mote.vx *= drag; mote.vy *= drag;
      mote.x += mote.vx * delta; mote.y += mote.vy * delta;
      const fade = Math.max(0, Math.min(1, (mote.maxLife - mote.life) * 4, mote.life * 1.5));
      ctx.fillStyle = mote.warm ? '#edc78a' : '#e798b4';
      ctx.globalAlpha = fade * .1;
      ctx.beginPath(); ctx.arc(mote.x, mote.y, mote.radius * 3, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = fade * .65;
      ctx.beginPath(); ctx.arc(mote.x, mote.y, mote.radius, 0, Math.PI * 2); ctx.fill();
    }
    for (const pulse of state.pulses) {
      ctx.globalAlpha = Math.max(0, 1 - pulse.age / 1.8) * .38;
      ctx.strokeStyle = '#d6b078'; ctx.lineWidth = .8;
      ctx.beginPath(); ctx.arc((pulse.x + 1) * .5 * width, (1 - pulse.y) * .5 * height, pulse.age * height * .32, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  scene.addEventListener('flower:status', event => {
    status = event.detail;
    button.hidden = !status.ready || status.reduced;
    button.disabled = status.paused;
    if (!status.ready || !status.active || status.reduced) reset();
    else if (status.paused) { release(); automaticBloom = 0; }
    resize(); setHint();
  });
  scene.addEventListener('flower:frame', event => {
    if (!enabled()) return;
    const delta = Math.max(0, Math.min(.05, event.detail.delta));
    const elapsed = Math.max(0, Math.min(1, event.detail.elapsed ?? delta));
    const ease = 1 - Math.exp(-5 * elapsed);
    state.x += (pointer.x - state.x) * ease;
    state.y += (pointer.y - state.y) * ease;
    state.hover += ((pointer.active ? 1 : 0) - state.hover) * ease;
    state.windX *= Math.exp(-3 * elapsed); state.windY *= Math.exp(-3 * elapsed);
    if (held) holdAge += elapsed;
    automaticBloom = Math.max(0, automaticBloom - elapsed);
    const target = (held && holdAge > .16) || automaticBloom > .8 ? 1 : 0;
    state.unravel += (target - state.unravel) * (1 - Math.exp(-(target ? 2.8 : 3.8) * elapsed));
    for (let i = state.pulses.length - 1; i >= 0; i--) {
      state.pulses[i].age += elapsed;
      if (state.pulses[i].age > 1.8) state.pulses.splice(i, 1);
    }
    const phase = target ? 'unraveling' : state.unravel > .01 ? 'reforming' : 'bloom';
    if (art.dataset.bloomPhase !== phase) art.dataset.bloomPhase = phase;
    publish(); paint(delta); setHint();
  });
  button.addEventListener('click', () => {
    if (!enabled()) return;
    automaticBloom = 2.7;
    burst(.5, .46);
    setHint();
  });
  window.addEventListener('pointermove', event => {
    if (!enabled() || event.pointerType === 'touch') return;
    const local = getPoint(event);
    pointer.active = Boolean(local);
    pointer.x = local ? local.x * 2 - 1 : 0;
    pointer.y = local ? local.y * 2 - 1 : 0;
    if (!local) { pointer.lastTime = 0; return; }
    const stamp = event.timeStamp;
    if (pointer.lastTime) {
      const interval = Math.max(8, Math.min(80, stamp - pointer.lastTime));
      state.windX = Math.max(-2, Math.min(2, (local.x - pointer.lastX) * 1000 / interval));
      state.windY = Math.max(-2, Math.min(2, (local.y - pointer.lastY) * 1000 / interval));
      if (stamp - lastTrail > 25 && Math.hypot(local.x - pointer.lastX, local.y - pointer.lastY) > .003) {
        spawn(local.x * width, local.y * height);
        lastTrail = stamp;
      }
    }
    pointer.lastX = local.x; pointer.lastY = local.y; pointer.lastTime = stamp;
  }, { passive: true });
  window.addEventListener('pointerdown', event => {
    if (!enabled() || event.button !== 0 || event.pointerType === 'touch' || isControl(event) || !getPoint(event)) return;
    held = true; holdAge = 0;
    art.classList.add('is-unraveling'); setHint();
  }, { passive: true });
  window.addEventListener('pointerup', release, { passive: true });
  window.addEventListener('pointercancel', release, { passive: true });
  window.addEventListener('click', event => {
    if (!enabled() || event.button !== 0 || isControl(event)) return;
    const local = getPoint(event);
    if (local) burst(local.x, local.y);
  }, { passive: true });
  const leave = () => { pointer.active = false; pointer.x = 0; pointer.y = 0; pointer.lastTime = 0; release(); };
  window.addEventListener('blur', leave);
  document.documentElement.addEventListener('pointerleave', leave);
  resize(); publish();
  button.hidden = !status.ready || status.reduced;
  button.disabled = status.paused;
  setHint();
})();
