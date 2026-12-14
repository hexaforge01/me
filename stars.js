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
  const pointer = { x: 0, y: 0, active: false, pressed: false };
  const repelRadius = 155;
  let width = 1;
  let height = 1;
  let stars = [];
  let frame = null;
  let resizeTimer = null;
  let previousTime = 0;
  let animationTime = 0;
  let lastRelease = -Infinity;
  const waves = [];
  const trail = [];

  const createStar = () => ({
    nx: Math.random(),
    ny: Math.random(),
    driftX: (Math.random() - 0.5) * 5,
    driftY: -1.5 - Math.random() * 3.5,
    radius: 0.35 + Math.random() * 1.2,
    opacity: 0.3 + Math.random() * 0.5,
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
    const count = width <= 760 ? 130 : Math.min(380, Math.max(230, Math.round(width * height / 4200)));
    stars = Array.from({ length: count }, (_, index) => stars[index] || createStar());
    resetOffsets();
    pointer.active = false;pointer.pressed=false;
  };

  const paint = (delta, animate, elapsed = delta) => {
    context.clearRect(0, 0, width, height);
    if (animate) {
      for (let i = waves.length - 1; i >= 0; i--) {
        waves[i].age += elapsed;
        if (waves[i].age > 1.5) waves.splice(i, 1);
      }
      for (let i = trail.length - 1; i >= 0; i--) {
        trail[i].life -= elapsed;
        if (trail[i].life <= 0) trail.splice(i, 1);
      }
      context.strokeStyle = '#d6b078'; context.lineWidth = .65;
      for (let i = 1; i < trail.length; i++) {
        if (Math.hypot(trail[i].x-trail[i-1].x,trail[i].y-trail[i-1].y) > 100) continue;
        context.globalAlpha = Math.max(0,trail[i].life/.65)*.32;
        context.beginPath(); context.moveTo(trail[i-1].x,trail[i-1].y); context.lineTo(trail[i].x,trail[i].y); context.stroke();
      }
      for (const wave of waves) {
        context.globalAlpha = (1-wave.age/1.5)*.21;
        context.beginPath(); context.arc(wave.x,wave.y,wave.age*280,0,Math.PI*2); context.stroke();
      }
    }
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
          const radius=pointer.pressed?260:repelRadius;
          if (distance < radius) {
            const falloff = 1 - distance / radius;
            const force = (pointer.pressed?2700:1050) * falloff * falloff;
            // At the exact center, a fixed angle prevents an undefined direction.
            const directionX = distance > 0.1 ? dx / distance : Math.cos(star.phase);
            const directionY = distance > 0.1 ? dy / distance : Math.sin(star.phase);
            if(pointer.pressed){
              const radial=distance<35?.5:-1;
              forceX+=(directionX*radial-directionY*.85)*force;
              forceY+=(directionY*radial+directionX*.85)*force;
            }else{
              forceX += directionX * force;
              forceY += directionY * force;
            }
          }
        }
        for (const wave of waves) {
          const dx = star.nx*width+star.offsetX-wave.x, dy = star.ny*height+star.offsetY-wave.y;
          const distance = Math.max(1,Math.hypot(dx,dy));
          const band = Math.abs(distance-wave.age*280);
          if (band < 35) {
            const push = 1800*(1-wave.age/1.5)*(1-band/35);
            forceX += dx/distance*push; forceY += dy/distance*push;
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
    const elapsed = previousTime ? Math.min(1, Math.max(0, (now - previousTime) / 1000)) : 0;
    const delta = Math.min(.033, elapsed);
    previousTime = now;
    animationTime += elapsed;
    paint(delta, true, elapsed);
    frame = window.requestAnimationFrame(tick);
  };

  const synchronize = () => {
    stop();
    if (document.hidden || motion.matches) { waves.length = 0; trail.length = 0;pointer.pressed=false; }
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
  window.addEventListener('pointerdown',event=>{
    if(motion.matches||document.hidden||event.pointerType!=='mouse'||event.button!==0||!event.isPrimary||event.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
    pointer.x=event.clientX;pointer.y=event.clientY;pointer.active=true;pointer.pressed=true;
  },{passive:true});
  window.addEventListener('pointerup',()=>{
    if(pointer.pressed&&!motion.matches){if(waves.length>=3)waves.shift();waves.push({x:pointer.x,y:pointer.y,age:0});lastRelease=performance.now();}
    pointer.pressed=false;
  },{passive:true});
  window.addEventListener('pointercancel',()=>{pointer.pressed=false;pointer.active=false;},{passive:true});
  window.addEventListener('click', event => {
    if (motion.matches || document.hidden || performance.now()-lastRelease<100 || event.button !== 0 || event.target?.closest?.('a,button,input,textarea,select,[contenteditable="true"]')) return;
    if (waves.length >= 3) waves.shift();
    waves.push({x:event.clientX,y:event.clientY,age:0});
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { pointer.active = false;pointer.pressed=false; });
  window.addEventListener('blur', () => { pointer.active = false;pointer.pressed=false; });
  window.addEventListener('resize', scheduleResize, { passive: true });
  window.addEventListener('orientationchange', scheduleResize, { passive: true });
  document.addEventListener('visibilitychange', () => {
    pointer.active = false;pointer.pressed=false;
    synchronize();
  });
  motion.addEventListener('change', synchronize);

  canvas.setAttribute('aria-hidden', 'true');
  resize();
  synchronize();
})();

