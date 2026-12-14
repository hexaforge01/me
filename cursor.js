(() => {
  'use strict';
  const canvas=document.getElementById('cursor-canvas');
  if(!canvas) return;
  let context;
  try{context=canvas.getContext('2d',{alpha:true});}catch{return;}
  if(!context)return;
  const fine=matchMedia('(hover: hover) and (pointer: fine)');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const root=document.documentElement;
  const target={x:0,y:0,width:32,height:32};
  const lens={x:0,y:0,width:32,height:32,stretch:1,angle:0};
  const trail=[],pulses=[];
  let width=1,height=1,frame=null,lastTime=0,lastMove=0,active=false,pressed=false,hover=null;
  let previousPointer=null;

  const clear=()=>context.clearRect(0,0,width,height);
  const hide=()=>{
    active=false;pressed=false;hover=null;previousPointer=null;
    root.classList.remove('has-cursor');
    if(frame!==null)cancelAnimationFrame(frame);
    frame=null;lastTime=0;trail.length=0;pulses.length=0;clear();
  };
  const rounded=(x,y,w,h,r)=>{
    r=Math.min(r,w/2,h/2);context.beginPath();
    context.moveTo(x+r,y);context.arcTo(x+w,y,x+w,y+h,r);
    context.arcTo(x+w,y+h,x,y+h,r);context.arcTo(x,y+h,x,y,r);
    context.arcTo(x,y,x+w,y,r);context.closePath();
  };
  const paint=(now)=>{
    clear();
    for(let i=trail.length-1;i>=0;i--)if(now-trail[i].time>420)trail.splice(i,1);
    context.lineCap='round';
    for(let i=1;i<trail.length;i++){
      const a=trail[i-1],b=trail[i],life=Math.max(0,1-(now-b.time)/420);
      const length=Math.hypot(b.x-a.x,b.y-a.y)||1;
      const nx=-(b.y-a.y)/length,ny=(b.x-a.x)/length;
      for(let c=-1;c<=1;c++){
        context.strokeStyle=c===-1?`rgba(186,156,255,${life*.26})`:c===1?`rgba(124,229,255,${life*.35})`:`rgba(235,248,255,${life*.42})`;
        context.lineWidth=.6+life*1.7;
        context.beginPath();context.moveTo(a.x+nx*c*2.2,a.y+ny*c*2.2);context.lineTo(b.x+nx*c*2.2,b.y+ny*c*2.2);context.stroke();
      }
    }
    for(let i=pulses.length-1;i>=0;i--){
      const pulse=pulses[i],age=(now-pulse.time)/700;
      if(age>=1){pulses.splice(i,1);continue;}
      context.strokeStyle=`rgba(200,239,255,${(1-age)*.6})`;context.lineWidth=1;
      context.beginPath();context.arc(pulse.x,pulse.y,8+age*62,0,Math.PI*2);context.stroke();
    }
    if(!active)return;
    context.save();context.translate(lens.x,lens.y);
    if(!hover&&lens.width<70){context.rotate(lens.angle);context.scale(lens.stretch,1/Math.sqrt(lens.stretch));}
    const w=lens.width,h=lens.height,r=Math.min(w,h)*.48;
    const gradient=context.createRadialGradient(-w*.23,-h*.3,0,0,0,Math.max(w,h)*.62);
    gradient.addColorStop(0,'rgba(235,250,255,.15)');gradient.addColorStop(.55,'rgba(170,211,255,.035)');gradient.addColorStop(1,'rgba(172,171,255,.12)');
    rounded(-w/2,-h/2,w,h,r);context.fillStyle=gradient;context.fill();
    context.strokeStyle=pressed?'rgba(222,249,255,.95)':'rgba(224,244,255,.65)';context.lineWidth=.9;context.stroke();
    rounded(-w/2+2,-h/2+2,w-4,h-4,Math.max(3,r-2));context.strokeStyle='rgba(150,215,255,.23)';context.lineWidth=.65;context.stroke();
    if(!hover){
      context.fillStyle='#effaff';context.beginPath();context.arc(0,0,1.7,0,Math.PI*2);context.fill();
      for(let i=0;i<2;i++){
        const angle=now*.002+i*Math.PI,radius=w*.52;
        context.fillStyle=i?'#d7c4ff':'#b9f0ff';context.beginPath();context.arc(Math.cos(angle)*radius,Math.sin(angle)*radius,1.5,0,Math.PI*2);context.fill();
      }
    }
    context.restore();
  };
  const tick=(now)=>{
    frame=null;
    if(reduced.matches||document.hidden){hide();return;}
    const dt=lastTime?Math.min(.04,(now-lastTime)/1000):1/60;lastTime=now;
    const ease=1-Math.exp(-24*dt);
    const dx=target.x-lens.x,dy=target.y-lens.y;
    lens.x+=dx*ease;lens.y+=dy*ease;
    lens.width+=(target.width-lens.width)*ease;lens.height+=(target.height-lens.height)*ease;
    const desiredStretch=hover?1:1+Math.min(.9,Math.hypot(dx,dy)/45);
    lens.stretch+=(desiredStretch-lens.stretch)*ease;
    if(Math.hypot(dx,dy)>.4)lens.angle=Math.atan2(dy,dx);
    if(active&&Math.hypot(dx,dy)>1){trail.push({x:lens.x,y:lens.y,time:now});if(trail.length>30)trail.shift();}
    try{paint(now);}catch{hide();return;}
    if((active&&(now-lastMove<550||Math.hypot(dx,dy)>.1||Math.abs(target.width-lens.width)>.1||pressed))||trail.length||pulses.length)frame=requestAnimationFrame(tick);
    else lastTime=0;
  };
  const start=()=>{if(frame===null&&!reduced.matches&&!document.hidden)frame=requestAnimationFrame(tick);};
  const resize=()=>{
    width=innerWidth;height=innerHeight;
    const ratio=Math.min(2,devicePixelRatio||1);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    context.setTransform(ratio,0,0,ratio,0,0);start();
  };
  const pulse=(x,y)=>{pulses.push({x,y,time:performance.now()});if(pulses.length>5)pulses.shift();start();};
  window.addEventListener('pointermove',event=>{
    if(!fine.matches||reduced.matches||document.hidden||event.pointerType!=='mouse')return;
    if(event.target.closest?.('input,textarea,select,[contenteditable="true"]')){hide();return;}
    const wasActive=active;active=true;root.classList.add('has-cursor');lastMove=performance.now();
    const candidate=event.target.closest?.('a,button,summary');
    const box=candidate?.getBoundingClientRect();
    hover=candidate&&!candidate.matches('.earth-drag,.idea-core')&&box.width<420&&box.height<120?candidate:null;
    target.width=hover?box.width+12:pressed?43:32;target.height=hover?box.height+10:pressed?43:32;
    target.x=hover?box.left+box.width/2+(event.clientX-box.left-box.width/2)*.08:event.clientX;
    target.y=hover?box.top+box.height/2+(event.clientY-box.top-box.height/2)*.08:event.clientY;
    if(!wasActive){lens.x=target.x;lens.y=target.y;lens.width=target.width;lens.height=target.height;}
    if(previousPointer&&Math.hypot(event.clientX-previousPointer.x,event.clientY-previousPointer.y)>110){trail.length=0;}
    previousPointer={x:event.clientX,y:event.clientY};start();
  },{passive:true});
  window.addEventListener('pointerdown',event=>{
    if(reduced.matches||event.button!==0||!event.isPrimary)return;
    if(event.pointerType==='touch'){hide();pulse(event.clientX,event.clientY);return;}
    if(!active)return;pressed=true;lastMove=performance.now();
    if(!hover)target.width=target.height=43;
    pulse(event.clientX,event.clientY);start();
  },{passive:true});
  const release=()=>{pressed=false;if(!hover)target.width=target.height=32;start();};
  window.addEventListener('pointerup',release,{passive:true});
  window.addEventListener('pointercancel',hide,{passive:true});
  window.addEventListener('pointerout',event=>{if(!event.relatedTarget)hide();});
  window.addEventListener('blur',hide);
  window.addEventListener('scroll',()=>{hover=null;target.width=target.height=32;start();},{passive:true});
  window.addEventListener('resize',resize,{passive:true});
  document.addEventListener('visibilitychange',hide);
  fine.addEventListener('change',hide);reduced.addEventListener('change',hide);
  resize();
})();
