(() => {
  'use strict';

  const art = document.querySelector('.flower-art');
  const scene = document.querySelector('.flower-scene');
  const canvas = document.getElementById('flower-canvas');
  const toggle = document.querySelector('.flower-toggle');
  const toggleLabel = toggle?.querySelector('span');
  const hint = document.getElementById('flower-hint');
  if (!art || !scene || !canvas || !toggle || !toggleLabel || !hint) return;

  const geometryURL = new URL('flower-geometry.js', document.currentScript?.src || window.location.href);
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = window.matchMedia('(max-width: 760px)');
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
  let gl;
  let worker;
  let timeout;
  let program;
  let uniforms;
  let attributes;
  let buffers = [];
  let geometry;
  let frame = null;
  let lastTime = 0;
  let time = 0;
  let userPaused = false;
  let visible = true;
  let ready = false;
  let failed = false;
  let ratio = 1;
  let interaction = { x: 0, y: 0, hover: 0, windX: 0, windY: 0, unravel: 0, pulses: [] };
  scene.addEventListener('flower:interaction', event => { interaction = event.detail; });
  function notifyStatus() {
    scene.dispatchEvent(new CustomEvent('flower:status', { detail: {
      ready, paused: userPaused, reduced: motion.matches, mobile: mobile.matches,
      active: visible && !document.hidden && !failed,
    } }));
  }

  const stop = () => {
    if (frame !== null) window.cancelAnimationFrame(frame);
    frame = null;
    lastTime = 0;
  };

  const fallback = () => {
    stop();
    ready = false;
    failed = true;
    window.clearTimeout(timeout);
    worker?.terminate();
    art.classList.remove('is-ready');
    toggle.hidden = true;
    hint.textContent = 'A little room to grow.';
    notifyStatus();
  };

  try {
    gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
  } catch {
    fallback();
    return;
  }
  if (!gl || !('Worker' in window)) {
    fallback();
    return;
  }

  const vertexSource = `
    attribute vec3 aPos, aCol, aVec;
    attribute vec2 aSF;
    uniform mat3 uR;
    uniform float uT, uF, uAsp, uPs, uAlpha, uBias, uHair, uHover, uUnravel;
    uniform vec2 uPointer, uWind;
    uniform vec4 uPulse0, uPulse1, uPulse2, uPulse3;
    varying vec4 vC;
    vec3 flow(vec3 p, float t) {
      return vec3(
        sin(p.y*1.9+t*0.55)+0.6*sin(p.z*3.1+p.x*1.3+t*0.37),
        sin(p.x*2.2+t*0.47+1.7)+0.6*sin(p.z*2.7-t*0.41+p.y*0.9),
        sin(p.x*2.9+p.y*1.1+t*0.43)+0.6*sin(p.y*2.5-t*0.52));
    }
    float waveAt(vec2 screen, vec4 pulse) {
      if (pulse.w < 0.001) return 0.0;
      float d = length(vec2((screen.x-pulse.x)*uAsp, screen.y-pulse.y));
      float band = d-pulse.z*0.64;
      return exp(-band*band*95.0)*exp(-pulse.z*1.65)*pulse.w;
    }
    void main() {
      float s = aSF.x, tip = aSF.y;
      vec3 p = aPos;
      p += 0.045*flow(p,uT);
      p += 0.012*flow(p*3.7+4.0,uT*1.9);
      p += 0.0035*vec3(sin(uT*2.3+s*90.0),cos(uT*2.9+s*70.0),sin(uT*1.7+s*50.0));
      vec3 hv = aVec*uHair*(0.7+0.5*sin(uT*1.4+s*40.0));
      hv += length(aVec)*0.4*vec3(sin(uT*2.1+s*61.0),cos(uT*1.7+s*47.0),sin(uT*1.3+s*29.0));
      p += tip*hv;
      if (uUnravel > 0.001) {
        float phase = s*37.6991118+uT*0.65;
        float radius = 0.85+fract(s*17.13)*1.0;
        vec3 spiral = vec3(cos(phase)*radius, sin(phase*0.5+s*3.0)*1.45, sin(phase)*radius*0.68);
        p = mix(p,spiral,smoothstep(0.0,1.0,uUnravel));
      }
      vec3 q = uR*p;
      float w = 6.0-q.z;
      vec2 screen = vec2(q.x*uF/uAsp,(q.y+0.25)*uF)/w;
      vec2 delta = vec2((screen.x-uPointer.x)*uAsp,screen.y-uPointer.y);
      vec2 direction = delta/max(0.025,length(delta));
      float lens = uHover*exp(-dot(delta,delta)*13.0);
      q.xy += direction*lens*0.36+uWind*lens*0.055;
      q.z += lens*0.25;
      float waves = waveAt(screen,uPulse0)+waveAt(screen,uPulse1)+waveAt(screen,uPulse2)+waveAt(screen,uPulse3);
      q.xy += direction*waves*0.25;
      q.z += waves*sin(s*18.0+uT*5.0)*0.12;
      w = 6.0-q.z;
      gl_Position = vec4(q.x*uF/uAsp,(q.y+0.25)*uF,(-q.z*0.15-uBias)*w,w);
      gl_PointSize = uPs*6.0/w*(1.0+uUnravel*0.23+lens*0.12);
      vec3 color = mix(aCol,vec3(1.0,0.80,0.49),min(0.58,lens*0.23+waves*0.3+uUnravel*0.27));
      vC = vec4(color,uAlpha*(1.0-0.45*tip));
    }
  `;
  const fragmentSource = 'precision mediump float; varying vec4 vC; void main(){ gl_FragColor=vC; }';

  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      throw new Error('Flower shader could not compile.');
    }
    return shader;
  };

  const setup = () => {
    const vertex = compile(gl.VERTEX_SHADER, vertexSource);
    const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
    program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Flower program could not link.');
    gl.useProgram(program);
    attributes = Object.fromEntries(['aPos', 'aCol', 'aVec', 'aSF'].map(name => [name, gl.getAttribLocation(program, name)]));
    uniforms = Object.fromEntries(['uR', 'uT', 'uF', 'uAsp', 'uPs', 'uAlpha', 'uBias', 'uHair', 'uHover', 'uUnravel', 'uPointer', 'uWind', 'uPulse0', 'uPulse1', 'uPulse2', 'uPulse3'].map(name => [name, gl.getUniformLocation(program, name)]));
    buffers = [geometry.points, geometry.connections, geometry.hair].map(data => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return { buffer, count: data.length / 11 };
    });
    ready = true;
    failed = false;
    art.classList.add('is-ready');
  };

  const bind = ({ buffer }) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const layout = [['aPos', 3, 0], ['aCol', 3, 12], ['aVec', 3, 24], ['aSF', 2, 36]];
    for (const [name, size, offset] of layout) {
      gl.enableVertexAttribArray(attributes[name]);
      gl.vertexAttribPointer(attributes[name], size, gl.FLOAT, false, 44, offset);
    }
  };

  const resize = () => {
    const rect = scene.getBoundingClientRect();
    ratio = Math.min(window.devicePixelRatio || 1, mobile.matches ? 1.5 : 1.75);
    const width = Math.max(1, Math.round(rect.width * ratio));
    const height = Math.max(1, Math.round(rect.height * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    if (!gl.isContextLost()) gl.viewport(0, 0, width, height);
  };

  const draw = () => {
    if (!ready || gl.isContextLost()) return;
    const yaw = Math.sin(time * 0.23) * 0.10 + pointer.x * 0.28;
    const pitch = Math.sin(time * 0.17 + 1) * 0.04 + pointer.y * 0.16;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch);
    const aspect = canvas.width / canvas.height;
    gl.useProgram(program);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.uniformMatrix3fv(uniforms.uR, false, [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy]);
    gl.uniform1f(uniforms.uT, time);
    gl.uniform1f(uniforms.uAsp, aspect);
    gl.uniform1f(uniforms.uF, Math.min(2.15, 2.15 * aspect));
    gl.uniform1f(uniforms.uPs, Math.max(1.4 * ratio, Math.min(canvas.height, canvas.width * 1.2) / 900 * 2.5));
    gl.uniform1f(uniforms.uHair, 1.0 + 0.45 * Math.sin(time * 0.55));
    gl.uniform1f(uniforms.uHover, interaction.hover);
    gl.uniform1f(uniforms.uUnravel, interaction.unravel);
    gl.uniform2f(uniforms.uPointer, interaction.x, -interaction.y);
    gl.uniform2f(uniforms.uWind, interaction.windX, -interaction.windY);
    for (let index = 0; index < 4; index++) {
      const pulse = interaction.pulses[index];
      gl.uniform4f(uniforms[`uPulse${index}`], pulse?.x || 0, pulse?.y || 0, pulse?.age || 0, pulse?.strength || 0);
    }
    gl.disable(gl.BLEND);
    gl.uniform1f(uniforms.uAlpha, 1);
    gl.uniform1f(uniforms.uBias, 0);
    bind(buffers[0]);
    gl.drawArrays(gl.POINTS, 0, buffers[0].count);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniform1f(uniforms.uAlpha, 0.16);
    bind(buffers[1]);
    gl.drawArrays(gl.LINES, 0, buffers[1].count);
    gl.uniform1f(uniforms.uAlpha, 0.62);
    gl.uniform1f(uniforms.uBias, 0.004);
    bind(buffers[2]);
    gl.drawArrays(gl.LINES, 0, buffers[2].count);
  };

  const animate = now => {
    frame = null;
    if (!ready || failed || !visible || document.hidden || motion.matches || userPaused) return;
    // A bounded frame rate leaves room for the existing interactive star field.
    if (!lastTime || now - lastTime >= 1000 / 30) {
      const elapsed = lastTime ? Math.max(0, Math.min(1, (now - lastTime) / 1000)) : 0;
      const delta = Math.min(.05, elapsed);
      lastTime = now;
      time += elapsed;
      const ease = 1 - Math.exp(-5 * elapsed);
      pointer.x += (pointer.targetX - pointer.x) * ease;
      pointer.y += (pointer.targetY - pointer.y) * ease;
      scene.dispatchEvent(new CustomEvent('flower:frame', { detail: { delta, elapsed, time } }));
      draw();
    }
    frame = window.requestAnimationFrame(animate);
  };

  const synchronize = () => {
    stop();
    art.classList.toggle('is-reduced-motion', motion.matches);
    toggle.hidden = !ready || motion.matches;
    toggle.setAttribute('aria-label', userPaused ? 'Play flower animation' : 'Pause flower animation');
    toggle.setAttribute('aria-pressed', String(userPaused));
    toggleLabel.textContent = userPaused ? 'Play motion' : 'Pause motion';
    hint.textContent = !ready ? 'A little room to grow.' : motion.matches ? 'A moment of stillness.' : userPaused ? 'Motion paused.' : 'Move your pointer to explore.';
    if (!ready || failed || document.hidden || !visible) { notifyStatus(); return; }
    resize();
    notifyStatus();
    draw();
    if (!motion.matches && !userPaused) frame = window.requestAnimationFrame(animate);
  };

  toggle.addEventListener('click', () => { userPaused = !userPaused; synchronize(); });
  window.addEventListener('pointermove', event => {
    if (motion.matches || userPaused || !visible || document.hidden || event.pointerType === 'touch') return;
    const rect = scene.getBoundingClientRect();
    const inside = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
    pointer.targetX = inside ? ((event.clientX - rect.left) / rect.width) * 2 - 1 : 0;
    pointer.targetY = inside ? ((event.clientY - rect.top) / rect.height) * 2 - 1 : 0;
  }, { passive: true });
  window.addEventListener('blur', () => { pointer.targetX = 0; pointer.targetY = 0; });
  document.documentElement.addEventListener('pointerleave', () => { pointer.targetX = 0; pointer.targetY = 0; });
  document.addEventListener('visibilitychange', synchronize);
  motion.addEventListener('change', synchronize);
  if ('ResizeObserver' in window) new ResizeObserver(synchronize).observe(scene);
  else window.addEventListener('resize', synchronize, { passive: true });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => { visible = entries[0].isIntersecting; synchronize(); }, { threshold: 0.01 }).observe(scene);
  }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    stop();
    ready = false;
    art.classList.remove('is-ready');
    toggle.hidden = true;
    notifyStatus();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    if (!geometry) return;
    try { setup(); synchronize(); } catch { fallback(); }
  });

  try {
    worker = new Worker(geometryURL);
    timeout = window.setTimeout(fallback, 15000);
    worker.onmessage = event => {
      window.clearTimeout(timeout);
      worker.terminate();
      const data = event.data;
      if (data.error || !data.points?.length || data.points.length % 11) { fallback(); return; }
      geometry = data;
      try { setup(); synchronize(); } catch { fallback(); }
    };
    worker.onerror = fallback;
    worker.postMessage({ quality: mobile.matches ? 0.24 : 0.48 });
  } catch { fallback(); }
})();

