(() => {
  'use strict';

  const art = document.querySelector('.earth-art');
  const scene = document.querySelector('.earth-scene');
  const canvas = document.getElementById('earth-canvas');
  const overlay = document.getElementById('earth-orbits');
  const drag = document.querySelector('.earth-drag');
  if (!art || !scene || !canvas || !overlay || !drag) return;
  const controls = document.querySelector('.earth-controls');
  const modeButton = document.querySelector('.earth-mode');
  const resetButton = document.querySelector('.earth-reset');
  const pauseButton = document.querySelector('.earth-pause');
  const scatterButton = document.querySelector('.earth-scatter');
  const hint = document.getElementById('earth-hint');
  const homeLabel = document.querySelector('.earth-home');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(pointer: coarse)');
  const TAU = Math.PI * 2;
  const homeYaw = 64.43 * Math.PI / 180;
  const homeTilt = 23 * Math.PI / 180;
  let gl, ink, program, texture, surfaceBuffer, dustProgram, dustBuffer, particleCount;
  let ready = false, visible = true, paused = false, frame = null, last = 0;
  let width = 1, height = 1, ratio = 1, elapsed = 0;
  let yaw = homeYaw, tilt = homeTilt, velocity = 0, mode = 0, targetMode = 0;
  let returning = false, interactionUntil = 0, pulse = 0;
  let pointer = null;
  const waves = [];
  const uniforms = {};
  const dustUniforms = {};
  const dust = { x: 0, y: 0, amount: 0, target: 0, until: 0, kind: 'mouse' };

  const vertexSource = `
    attribute vec2 aPosition;
    varying vec2 vUV;
    void main() { vUV = aPosition * 0.5 + 0.5; gl_Position = vec4(aPosition, 0.0, 1.0); }
  `;
  const fragmentSource = `
    precision mediump float;
    varying vec2 vUV;
    uniform sampler2D uLand;
    uniform float uAspect, uYaw, uTilt, uMode, uTime, uPulse, uDust;
    const float PI = 3.14159265;
    void main() {
      vec2 p = (vUV - 0.5) * vec2(uAspect, 1.0) * 2.0 / 0.71;
      float r = length(p);
      if (r > 1.0) {
        float atmosphere = exp(-(r - 1.0) * 24.0) * 0.24 * (1.0-uDust*.85);
        if (r > 1.35) discard;
        gl_FragColor = vec4(vec3(0.25, 0.65, 0.70)*atmosphere, atmosphere);
        return;
      }
      vec3 n = vec3(p, sqrt(max(0.0, 1.0 - dot(p, p))));
      float ct = cos(uTilt), st = sin(uTilt), cy = cos(uYaw), sy = sin(uYaw);
      vec3 world = vec3(n.x, ct*n.y + st*n.z, -st*n.y + ct*n.z);
      world = vec3(cy*world.x + sy*world.z, world.y, -sy*world.x + cy*world.z);
      vec2 uv = vec2(atan(world.x, world.z)/(2.0*PI)+0.5, 0.5-asin(clamp(world.y,-1.0,1.0))/PI);
      float land = texture2D(uLand, uv).r;
      float coast = max(0.0, land - texture2D(uLand, uv+vec2(0.0012,0.0012)).r);
      float light = max(0.0, dot(n, normalize(vec3(-0.55,0.55,0.9))));
      vec3 ocean = mix(vec3(0.018,0.055,0.075),vec3(0.055,0.19,0.25),light);
      vec3 ground = mix(vec3(0.07,0.16,0.14),vec3(0.39,0.65,0.53),light);
      vec3 color = mix(ocean, ground, land) + coast*vec3(0.08,0.12,0.07);
      vec2 grid = abs(fract(uv*vec2(24.0,12.0)+0.5)-0.5);
      float line = 1.0-smoothstep(0.008,0.023,min(grid.x,grid.y));
      color += line*vec3(0.045,0.07,0.065)*(0.25+uMode);
      vec2 cells = fract(uv*vec2(180.0,90.0))-0.5;
      float dotMask = 1.0-smoothstep(0.16,0.31,length(cells));
      float scan = pow(0.5+0.5*sin(world.y*14.0-uTime*0.6),12.0);
      vec3 signals = ocean*0.27 + land*dotMask*mix(vec3(0.24,0.57,0.56),vec3(0.86,0.69,0.44),scan)*(.55+.6*light);
      color = mix(color, signals, uMode);
      float ripple = exp(-abs(r-uPulse*2.0)*38.0)*(1.0-uPulse);
      color += ripple*vec3(0.16,0.29,0.24);
      float rim = pow(1.0-n.z,3.0);
      color += rim*vec3(0.09,0.32,0.39);
      float alpha = 1.0-smoothstep(0.05,0.86,uDust);
      gl_FragColor = vec4(color*alpha,alpha);
    }
  `;

  // Real sphere particles move in 3D; they are not a cursor trail painted over Earth.
  const dustVertexSource = `
    precision highp float;
    attribute vec3 aPosition;
    attribute float aSeed;
    uniform float uAspect, uYaw, uTilt, uTime, uDust, uPixelRatio;
    uniform vec2 uCursor;
    varying vec2 vUV;
    varying float vLight, vAlpha, vHeat;
    const float PI = 3.14159265;
    void main() {
      float cy=cos(uYaw), sy=sin(uYaw), ct=cos(uTilt), st=sin(uTilt);
      vec3 rotated=vec3(cy*aPosition.x-sy*aPosition.z,aPosition.y,sy*aPosition.x+cy*aPosition.z);
      vec3 p=vec3(rotated.x,ct*rotated.y-st*rotated.z,st*rotated.y+ct*rotated.z);
      vUV=vec2(atan(aPosition.x,aPosition.z)/(2.0*PI)+0.5,0.5-asin(clamp(aPosition.y,-1.0,1.0))/PI);
      vLight=max(0.0,dot(p,normalize(vec3(-0.55,0.55,0.9))));
      vec2 delta=p.xy-uCursor;
      float distanceToCursor=length(delta);
      float local=1.0-smoothstep(0.08,1.1,distanceToCursor);
      float angle=aSeed*PI*2.0;
      vec2 direction=normalize(delta+vec2(cos(angle),sin(angle))*.075+vec2(.001));
      vec2 tangent=vec2(-direction.y,direction.x);
      float burst=uDust*(.055+local*(.35+aSeed*.75));
      vec3 wander=vec3(sin(angle*3.0+uTime*.75),cos(angle*4.0-uTime*.65),sin(angle*2.0+uTime*.5));
      vec3 displaced=p+vec3(direction*burst+tangent*uDust*local*.32,0.0)+wander*uDust*(.14+local*.22);
      displaced.z+=uDust*local*sin(angle)*.4;
      float depth=1.0/(1.0-displaced.z*.12*uDust);
      gl_Position=vec4(displaced.xy*depth*vec2(.71/uAspect,.71),0.0,1.0);
      gl_PointSize=(1.05+aSeed*.95+local*uDust*.75)*uPixelRatio;
      vAlpha=smoothstep(-.12,.14,p.z)*smoothstep(0.015,.3,uDust)*(.6+aSeed*.4);
      vHeat=local*uDust;
    }
  `;
  const dustFragmentSource = `
    precision mediump float;
    uniform sampler2D uLand;
    uniform float uMode;
    varying vec2 vUV;
    varying float vLight, vAlpha, vHeat;
    void main() {
      float point=length(gl_PointCoord-.5);
      if(point>.5) discard;
      float land=texture2D(uLand,vUV).r;
      vec3 ocean=mix(vec3(.08,.24,.32),vec3(.19,.52,.62),vLight);
      vec3 ground=mix(vec3(.23,.43,.33),vec3(.65,.83,.6),vLight);
      vec3 color=mix(ocean,ground,land);
      color=mix(color,vec3(.91,.72,.44),vHeat*.38+uMode*.15);
      float alpha=(1.0-smoothstep(.28,.5,point))*vAlpha;
      gl_FragColor=vec4(color*alpha,alpha);
    }
  `;

  const shader = (type, source) => {
    const result = gl.createShader(type);
    gl.shaderSource(result, source);
    gl.compileShader(result);
    if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) throw new Error('Earth shader unavailable');
    return result;
  };

  const linkProgram = (vertex, fragment) => {
    const result=gl.createProgram();
    gl.attachShader(result,shader(gl.VERTEX_SHADER,vertex));
    gl.attachShader(result,shader(gl.FRAGMENT_SHADER,fragment));
    gl.linkProgram(result);
    if(!gl.getProgramParameter(result,gl.LINK_STATUS)) throw new Error('Earth program unavailable');
    return result;
  };
  const bindSurface = () => {
    gl.useProgram(program); gl.bindBuffer(gl.ARRAY_BUFFER,surfaceBuffer);
    const attribute=gl.getAttribLocation(program,'aPosition');
    gl.enableVertexAttribArray(attribute); gl.vertexAttribPointer(attribute,2,gl.FLOAT,false,0,0);
    const seed=gl.getAttribLocation(dustProgram,'aSeed');
    if(seed!==attribute) gl.disableVertexAttribArray(seed);
  };
  const initializeDust = () => {
    dustProgram=linkProgram(dustVertexSource,dustFragmentSource);
    particleCount=coarse.matches||width<=760?26000:52000;
    const particles=new Float32Array(particleCount*4);
    for(let i=0;i<particleCount;i++) {
      const y=1-2*(i+.5)/particleCount;
      const radius=Math.sqrt(1-y*y), angle=i*2.399963229728653;
      particles[i*4]=Math.sin(angle)*radius;
      particles[i*4+1]=y;
      particles[i*4+2]=Math.cos(angle)*radius;
      const random=Math.sin(i*127.1+311.7)*43758.5453;
      particles[i*4+3]=random-Math.floor(random);
    }
    dustBuffer=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,dustBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,particles,gl.STATIC_DRAW);
    for(const name of ['uAspect','uYaw','uTilt','uTime','uDust','uPixelRatio','uCursor','uMode']) dustUniforms[name]=gl.getUniformLocation(dustProgram,name);
    gl.useProgram(dustProgram);gl.uniform1i(gl.getUniformLocation(dustProgram,'uLand'),0);
  };

  const clearDust = () => { dust.target=0; dust.until=0; };
  const resetDust = () => { clearDust(); dust.amount=0; };
  const trackDust = (event) => {
    if(!ready||paused||reduced.matches||!visible||document.hidden) return;
    if(event.pointerType==='touch' && (!pointer || pointer.axis==='vertical')) return;
    const box=scene.getBoundingClientRect(), radius=height*.355;
    dust.x=(event.clientX-box.left-width/2)/radius;
    dust.y=(height/2-(event.clientY-box.top))/radius;
    const distance=Math.hypot(dust.x,dust.y);
    dust.target=Math.max(0,Math.min(1,(1.65-distance)/.45));
    dust.kind=event.pointerType==='touch'?'touch':'mouse';dust.until=0;
  };
  const scatter = () => {
    if(!ready||paused||reduced.matches) return;
    dust.x=0;dust.y=0;dust.target=1;dust.kind='burst';dust.until=performance.now()+1500;start();
  };

  const project = (point) => {
    const x = Math.cos(yaw)*point[0]-Math.sin(yaw)*point[2];
    const z = Math.sin(yaw)*point[0]+Math.cos(yaw)*point[2];
    const y = Math.cos(tilt)*point[1]-Math.sin(tilt)*z;
    const depth = Math.sin(tilt)*point[1]+Math.cos(tilt)*z;
    const radius = height*.355;
    return { x: width/2+x*radius, y: height/2-y*radius, z: depth };
  };

  const paintOrbits = () => {
    ink.clearRect(0, 0, width, height);
    const radius = height*.355;
    // Three inclined orbits wrap around the globe; the back halves are occluded.
    for (let ring=0; ring<3; ring++) {
      const angle = ring*1.05+.35;
      const point = (t) => {
        const x=Math.cos(t)*1.26, z=Math.sin(t)*1.26;
        return project([x, Math.sin(angle)*z, Math.cos(angle)*z]);
      };
      ink.lineWidth = .7;
      ink.strokeStyle = ring===1 ? `rgba(214,176,120,${.22+mode*.21})` : `rgba(128,192,191,${.14+mode*.17})`;
      let connected = false;
      ink.beginPath();
      for (let i=0;i<=160;i++) {
        const p=point(i/160*TAU);
        const show=p.z>=0 || Math.hypot(p.x-width/2,p.y-height/2)>radius+1;
        if (show) { if (connected) ink.lineTo(p.x,p.y); else ink.moveTo(p.x,p.y); }
        connected=show;
      }
      ink.stroke();
      const satellite=point(elapsed*(.17+ring*.04)+ring*2.1);
      if (satellite.z>=0 || Math.hypot(satellite.x-width/2,satellite.y-height/2)>radius+2) {
        ink.fillStyle=ring===1?'#e4c18d':'#91d3ce';
        ink.shadowColor=ink.fillStyle; ink.shadowBlur=10;
        ink.beginPath(); ink.arc(satellite.x,satellite.y,2.2+mode,0,TAU); ink.fill(); ink.shadowBlur=0;
      }
    }
    const latitude=39.77*Math.PI/180;
    const home=project([Math.cos(latitude)*Math.sin(homeYaw),Math.sin(latitude),Math.cos(latitude)*Math.cos(homeYaw)]);
    homeLabel.style.opacity=home.z>.15?String(1-dust.amount):'0';
    homeLabel.style.left=`${home.x}px`; homeLabel.style.top=`${home.y}px`;
    if (home.z>0 && dust.amount<.6) {
      ink.fillStyle='#f0c889'; ink.beginPath(); ink.arc(home.x,home.y,3,0,TAU); ink.fill();
      ink.strokeStyle='#d6b07866'; ink.lineWidth=1;
      ink.beginPath(); ink.arc(home.x,home.y,7+(reduced.matches?0:(Math.sin(elapsed*2)+1)*3),0,TAU); ink.stroke();
    }
    for (const wave of waves) {
      ink.strokeStyle=`rgba(154,222,211,${Math.max(0,1-wave.age/1.3)*.65})`;
      ink.lineWidth=1;
      ink.beginPath(); ink.arc(wave.x*width,wave.y*height,12+wave.age*110,0,TAU); ink.stroke();
    }
  };

  const draw = () => {
    if (!ready || !visible || document.hidden) return;
    gl.clear(gl.COLOR_BUFFER_BIT);
    bindSurface();
    gl.uniform1f(uniforms.uAspect,width/height);
    gl.uniform1f(uniforms.uYaw,yaw);
    gl.uniform1f(uniforms.uTilt,tilt);
    gl.uniform1f(uniforms.uMode,mode);
    gl.uniform1f(uniforms.uTime,elapsed);
    gl.uniform1f(uniforms.uPulse,pulse || 1);
    gl.uniform1f(uniforms.uDust,dust.amount);
    gl.drawArrays(gl.TRIANGLES,0,6);
    if(dust.amount>.002) {
      gl.useProgram(dustProgram);gl.bindBuffer(gl.ARRAY_BUFFER,dustBuffer);
      const position=gl.getAttribLocation(dustProgram,'aPosition'), seed=gl.getAttribLocation(dustProgram,'aSeed');
      gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,3,gl.FLOAT,false,16,0);
      gl.enableVertexAttribArray(seed);gl.vertexAttribPointer(seed,1,gl.FLOAT,false,16,12);
      gl.uniform1f(dustUniforms.uAspect,width/height);
      gl.uniform1f(dustUniforms.uYaw,yaw);gl.uniform1f(dustUniforms.uTilt,tilt);
      gl.uniform1f(dustUniforms.uTime,elapsed);gl.uniform1f(dustUniforms.uDust,dust.amount);
      gl.uniform1f(dustUniforms.uMode,mode);gl.uniform1f(dustUniforms.uPixelRatio,ratio);
      gl.uniform2f(dustUniforms.uCursor,dust.x,dust.y);
      gl.drawArrays(gl.POINTS,0,particleCount);
    }
    paintOrbits();
  };

  const animate = (now) => {
    frame=null;
    if (!ready || !visible || document.hidden || paused || reduced.matches) { last=0; return; }
    const dt=last?Math.min((now-last)/1000,.05):0;
    const realDt=last?Math.min((now-last)/1000,2):0;
    last=now; elapsed+=dt;
    if (returning) {
      const difference=Math.atan2(Math.sin(homeYaw-yaw),Math.cos(homeYaw-yaw));
      yaw+=difference*Math.min(1,dt*6); tilt+=(homeTilt-tilt)*Math.min(1,dt*6);
      if (Math.abs(difference)<.001 && Math.abs(homeTilt-tilt)<.001) returning=false;
    } else if (!pointer) {
      yaw+=velocity*dt; velocity*=Math.exp(-dt*4);
      if (now>interactionUntil) yaw+=dt*.035*(1-dust.amount);
    }
    if(dust.until && now>dust.until) clearDust();
    dust.amount+=(dust.target-dust.amount)*(1-Math.exp(-dt*(dust.target>dust.amount?7:3.5)));
    if(dust.amount<.0005 && !dust.target) dust.amount=0;
    mode+=(targetMode-mode)*Math.min(1,dt*6);
    pulse=Math.min(1,pulse+realDt*.65);
    for (let i=waves.length-1;i>=0;i--) { waves[i].age+=realDt; if (waves[i].age>1.3) waves.splice(i,1); }
    draw(); frame=requestAnimationFrame(animate);
  };

  const start = () => {
    if (frame!==null || !ready || !visible || document.hidden || paused || reduced.matches) return;
    last=0; frame=requestAnimationFrame(animate);
  };
  const stop = () => { if (frame!==null) cancelAnimationFrame(frame); frame=null; last=0; };
  const resize = () => {
    const box=scene.getBoundingClientRect();
    width=Math.max(1,box.width); height=Math.max(1,box.height);
    // Cap fragment work on high-density phones without blurring the controls.
    ratio=Math.min(coarse.matches?1.5:2,window.devicePixelRatio||1);
    canvas.width=Math.round(width*ratio); canvas.height=Math.round(height*ratio);
    overlay.width=canvas.width; overlay.height=canvas.height;
    if (gl) gl.viewport(0,0,canvas.width,canvas.height);
    if (ink) ink.setTransform(ratio,0,0,ratio,0,0);
    draw();
  };

  const updateHint = () => {
    const manualOnly = reduced.matches || paused;
    hint.textContent = ready ? (manualOnly ? (coarse.matches?'Swipe sideways to orbit. Try Signal view.':'Drag or use arrow keys to orbit. Try Signal view.') : (coarse.matches?'Touch Earth to scatter it. Swipe sideways to rotate.':'Move near Earth to turn it into dust. Move away to reform.')) : 'One planet. Endless things to figure out.';
    drag.setAttribute('aria-label', 'Interactive Earth. Drag horizontally or use left and right arrow keys to rotate.' + (manualOnly ? '' : ' Move the cursor nearby or press Enter to scatter Earth into dust.'));
    scatterButton.disabled=manualOnly;
    pauseButton.hidden=reduced.matches;
    pauseButton.textContent=paused?'Resume motion':'Pause motion';
    pauseButton.setAttribute('aria-pressed',String(paused));
  };
  const sendSignal = (x=.5,y=.5) => {
    if (reduced.matches || paused) return;
    pulse=.001;
    waves.push({x,y,age:0}); if(waves.length>3) waves.shift();
    start();
  };

  const release = (event, cancelled=false) => {
    if (!pointer || (event.pointerId!==undefined && event.pointerId!==pointer.id)) return;
    const previous=pointer; pointer=null;
    art.classList.remove('is-dragging');
    if (drag.hasPointerCapture?.(previous.id)) drag.releasePointerCapture(previous.id);
    if (cancelled || previous.axis==='vertical') {velocity=0;clearDust();}
    else if (!previous.axis) {
      const box=scene.getBoundingClientRect();
      sendSignal((previous.x-box.left)/width,(previous.y-box.top)/height);
    }
    if(previous.kind==='touch' && !cancelled && previous.axis!=='vertical') {
      dust.until=performance.now()+800;
    }
  };

  drag.addEventListener('pointerdown',(event) => {
    if (pointer) { release({pointerId:pointer.id},true); return; }
    if (!event.isPrimary || (event.pointerType==='mouse' && event.button!==0)) return;
    returning=false; velocity=0; interactionUntil=performance.now()+6000;
    pointer={id:event.pointerId,x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,time:event.timeStamp,axis:null,kind:event.pointerType};
    trackDust(event);
    // Touch browsers keep scrolling/pinch gestures; capture after horizontal intent.
    if (event.pointerType==='mouse') drag.setPointerCapture(event.pointerId);
  });
  drag.addEventListener('pointermove',(event) => {
    if (!pointer || event.pointerId!==pointer.id) return;
    const dx=event.clientX-pointer.startX, dy=event.clientY-pointer.startY;
    if (!pointer.axis && Math.hypot(dx,dy)>7) {
      pointer.axis=Math.abs(dx)>Math.abs(dy)?'horizontal':'vertical';
      if (pointer.axis==='horizontal') { drag.setPointerCapture(event.pointerId); art.classList.add('is-dragging'); }
      else clearDust();
    }
    if (pointer.axis==='horizontal') {
      const step=(event.clientX-pointer.x)*.008;
      yaw-=step;
      velocity=reduced.matches||paused?0:Math.max(-2.5,Math.min(2.5,-step/Math.max(.016,(event.timeStamp-pointer.time)/1000)));
      draw();
    }
    pointer.x=event.clientX; pointer.y=event.clientY; pointer.time=event.timeStamp;
  });
  window.addEventListener('pointermove',trackDust,{passive:true});
  window.addEventListener('pointerout',event=>{if(!event.relatedTarget) clearDust();});
  window.addEventListener('scroll',()=>{if(dust.kind!=='burst') clearDust();},{passive:true});
  window.addEventListener('pointerup',event=>release(event));
  window.addEventListener('pointercancel',event=>{release(event,true);clearDust();});
  drag.addEventListener('lostpointercapture',event=>release(event,true));
  drag.addEventListener('click',event=>{ if(event.detail===0) {sendSignal();scatter();} });
  scatterButton.addEventListener('click',scatter);
  drag.addEventListener('keydown',(event) => {
    if (!['ArrowLeft','ArrowRight','Home'].includes(event.key)) return;
    event.preventDefault(); returning=false; velocity=0;
    if (event.key==='Home') {yaw=homeYaw;tilt=homeTilt;}
    else yaw+=(event.key==='ArrowLeft' ? .18 : -.18);
    interactionUntil=performance.now()+6000; draw();
  });
  modeButton.addEventListener('click',() => {
    targetMode=targetMode?0:1;
    modeButton.setAttribute('aria-pressed',String(Boolean(targetMode)));
    art.classList.toggle('signal-view',Boolean(targetMode));
    if(reduced.matches||paused) mode=targetMode;
    draw(); start();
  });
  resetButton.addEventListener('click',() => {
    velocity=0; interactionUntil=performance.now()+8000;
    if(reduced.matches||paused) {yaw=homeYaw;tilt=homeTilt;draw();}
    else {returning=true;start();}
  });
  pauseButton.addEventListener('click',() => {
    paused=!paused; velocity=0; waves.length=0; pulse=1; mode=targetMode;resetDust();
    if(paused) stop(); else start();
    updateHint(); draw();
  });
  reduced.addEventListener('change',() => {stop();velocity=0;waves.length=0;mode=targetMode;pulse=1;resetDust();updateHint();draw();start();});
  coarse.addEventListener('change',() => {updateHint();resize();});
  document.addEventListener('visibilitychange',() => {if(document.hidden) {stop();resetDust();if(pointer) release({pointerId:pointer.id},true);} else {draw();start();}});
  window.addEventListener('blur',() => {clearDust();if(pointer) release({pointerId:pointer.id},true);});
  if ('IntersectionObserver' in window) new IntersectionObserver(entries=>{
    visible=entries[0].isIntersecting;
    if(visible) {draw();start();} else {stop();resetDust();if(pointer) release({pointerId:pointer.id},true);}
  },{rootMargin:'80px'}).observe(scene);
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(scene);
  else window.addEventListener('resize',resize,{passive:true});

  const fallback = () => {
    ready=false; stop(); resetDust();art.classList.remove('is-ready');
    controls.hidden=true; drag.hidden=true; overlay.hidden=true;
    homeLabel.style.opacity='0';
    document.querySelector('.earth-fallback').removeAttribute('aria-hidden');
    updateHint();
  };
  const initialize = (image) => {
    try {
      gl=canvas.getContext('webgl',{alpha:true,antialias:false,premultipliedAlpha:true,powerPreference:'low-power'});
      ink=overlay.getContext('2d');
      if(!gl||!ink) throw new Error('Canvas unavailable');
      program=linkProgram(vertexSource,fragmentSource);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
      surfaceBuffer=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,surfaceBuffer);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
      for(const name of ['uAspect','uYaw','uTilt','uMode','uTime','uPulse','uDust']) uniforms[name]=gl.getUniformLocation(program,name);
      width=Math.max(1,scene.getBoundingClientRect().width);
      initializeDust();bindSurface();
      texture=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      gl.uniform1i(gl.getUniformLocation(program,'uLand'),0);
      ready=true; pulse=1; overlay.hidden=false; controls.hidden=false; drag.hidden=false;
      document.querySelector('.earth-fallback').setAttribute('aria-hidden','true');
      resize(); updateHint(); art.classList.add('is-ready'); start();
    } catch { fallback(); }
  };
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();fallback();});
  const land = new Image();
  land.onload=()=>initialize(land);
  land.onerror=fallback;
  canvas.addEventListener('webglcontextrestored',()=>initialize(land));
  land.src='earth-land.png';
})();
