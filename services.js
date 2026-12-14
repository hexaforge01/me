(() => {
  'use strict';
  const playground=document.querySelector('.playground');
  if(!playground) return;
  const scene=playground.querySelector('.project-scene');
  const core=playground.querySelector('.idea-core');
  const input=document.getElementById('project-idea');
  const title=document.getElementById('demo-site-title');
  const reply=document.getElementById('demo-chat-reply');
  const feedback=playground.querySelector('.demo-feedback');
  const browser=playground.querySelector('.demo-browser');
  const telegram=playground.querySelector('.demo-telegram');
  const copy=playground.querySelector('.copy-brief');
  const switches=[...playground.querySelectorAll('[data-service]')];
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const labels={website:'Website development',bot:'Telegram bot',landing:'Landing page',redesign:'Website redesign',api:'API integration',automation:'Task automation',fixes:'Bug fixes'};
  const selected=new Set(['website','bot']);
  let timers=[],generation=0,drag=null,suppressClick=false;
  const stop=()=>{
    timers.forEach(clearTimeout);timers=[];generation++;
    playground.classList.remove('is-running');
    browser.classList.remove('is-active');telegram.classList.remove('is-active');
  };
  const hasWeb=()=>['website','landing','redesign'].some(key=>selected.has(key));
  const update=()=>{
    stop();
    switches.forEach(button=>button.setAttribute('aria-pressed',String(selected.has(button.dataset.service))));
    browser.classList.toggle('is-dim',!hasWeb());
    telegram.classList.toggle('is-dim',!selected.has('bot'));
    playground.querySelectorAll('[data-module]').forEach(item=>item.classList.toggle('is-active',selected.has(item.dataset.module)));
    title.textContent=input.value.trim()||'Your next big thing.';
    reply.textContent=selected.has('bot')?'I have an idea.':'Add a Telegram bot?';
    feedback.textContent=selected.size?'Tap the glowing core to run your idea.':'Choose a service to start.';
    core.disabled=!selected.size;copy.disabled=!selected.size;
  };
  const run=()=>{
    if(!selected.size) return;
    stop();
    const steps=[];
    if(hasWeb()) steps.push(['Your website comes to life.',browser]);
    if(selected.has('bot')) steps.push(['Your bot picks up the conversation.',telegram]);
    if(selected.has('api')) steps.push(['Your tools share the right data.',null]);
    if(selected.has('automation')) steps.push(['The repetitive task takes care of itself.',null]);
    if(selected.has('fixes')) steps.push(['The issue is resolved.',browser]);
    const current=++generation;
    const finish=()=>{
      if(current!==generation) return;
      playground.classList.remove('is-running');
      reply.textContent='Your idea, connected.';
      feedback.textContent='That’s the concept. Let’s make it real.';
    };
    if(motion.matches) {finish();return;}
    playground.classList.add('is-running');
    steps.forEach(([text,pane],i)=>{
      const execute=()=>{
        if(current!==generation) return;
        browser.classList.remove('is-active');telegram.classList.remove('is-active');
        pane?.classList.add('is-active');feedback.textContent=text;
        if(pane===telegram) reply.textContent=input.value.trim()||'Let’s build something useful.';
      };
      if(i===0) execute();else timers.push(setTimeout(execute,i*850));
    });
    timers.push(setTimeout(finish,Math.max(1,steps.length)*850+500));
  };
  switches.forEach(button=>button.addEventListener('click',()=>{
    const key=button.dataset.service;
    if(selected.has(key))selected.delete(key);else selected.add(key);
    update();
  }));
  input.addEventListener('input',update);
  playground.querySelector('.demo-try').addEventListener('click',run);
  playground.querySelector('.demo-start').addEventListener('click',()=>{selected.add('bot');update();run();});
  core.addEventListener('click',event=>{if(suppressClick&&event.detail!==0){suppressClick=false;return;}suppressClick=false;run();});
  const wires=()=>{
    const rect=scene.getBoundingClientRect();
    const x=parseFloat(scene.style.getPropertyValue('--core-x'))||50;
    const y=parseFloat(scene.style.getPropertyValue('--core-y'))||50;
    scene.querySelector('.wire-web').setAttribute('d',`M220 240 Q400 190 ${x*10} ${y*6}`);
    scene.querySelector('.wire-bot').setAttribute('d',`M${x*10} ${y*6} Q650 440 800 370`);
    return rect;
  };
  core.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0) return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,moved:false};
    core.setPointerCapture(event.pointerId);
  });
  core.addEventListener('pointermove',event=>{
    if(!drag||drag.id!==event.pointerId)return;
    if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)>5)drag.moved=true;
    if(!drag.moved)return;
    const r=scene.getBoundingClientRect();
    const x=Math.max(28,Math.min(72,(event.clientX-r.left)/r.width*100));
    const y=Math.max(25,Math.min(72,(event.clientY-r.top)/r.height*100));
    scene.style.setProperty('--core-x',`${x}%`);scene.style.setProperty('--core-y',`${y}%`);wires();
  });
  const release=(event,cancelled=false)=>{
    if(!drag||event.pointerId!==drag.id)return;
    const previous=drag;drag=null;suppressClick=previous.moved&&!cancelled;
    if(core.hasPointerCapture(previous.id))core.releasePointerCapture(previous.id);
    if(cancelled)suppressClick=false;
  };
  core.addEventListener('pointerup',event=>release(event));
  core.addEventListener('pointercancel',event=>release(event,true));
  core.addEventListener('lostpointercapture',event=>release(event,true));
  core.addEventListener('keydown',event=>{
    if(event.key==='Escape'){
      scene.style.setProperty('--core-x','50%');scene.style.setProperty('--core-y','50%');wires();
    }
  });
  copy.addEventListener('click',async()=>{
    const idea=input.value.trim();
    const brief=`Hi Ulugbek! I’d like to discuss a project.\n${idea?`Idea: ${idea}\n`:''}Services: ${[...selected].map(key=>labels[key]).join(', ')}.\nCould we discuss the scope, timeline, and pricing?`;
    try{
      if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(brief);
      feedback.textContent='Brief copied. Paste it into our Telegram chat.';
    }catch{
      let field=playground.querySelector('.manual-brief');
      if(!field){field=document.createElement('textarea');field.className='manual-brief';field.setAttribute('aria-label','Your project brief. Select and copy this text.');playground.querySelector('.project-console').after(field);}
      field.value=brief;field.focus();field.select();feedback.textContent='Your brief is below. Select and copy it.';
    }
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();if(drag)release({pointerId:drag.id},true);}});
  motion.addEventListener('change',update);
  update();

  // The glint follows the pointer on real glass surfaces; touch has no hover dependency.
  const surfaces=[...document.querySelectorAll('.hero-main,.playground,.interest-card,.skill-group,.service-projects > li')];
  surfaces.forEach(item=>item.classList.add('glass-surface'));
  let glintFrame=null,lastEvent=null;
  document.addEventListener('pointermove',event=>{
    if(motion.matches||event.pointerType==='touch')return;
    const item=event.target.closest?.('.glass-surface');if(!item)return;
    lastEvent={item,x:event.clientX,y:event.clientY};
    if(glintFrame!==null)return;
    glintFrame=requestAnimationFrame(()=>{
      glintFrame=null;const {item,x,y}=lastEvent;const r=item.getBoundingClientRect();
      item.style.setProperty('--gloss-x',`${x-r.left}px`);item.style.setProperty('--gloss-y',`${y-r.top}px`);
    });
  },{passive:true});
})();
