(() => {
  const hero = document.querySelector('.rise-hero');
  if (!hero) return;

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) return;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(any-hover: hover) and (any-pointer: fine)');
  const controls = hero.querySelector('.rise-lens-controls');
  const clearButton = hero.querySelector('[data-clear-lens]');
  const radius = 180;
  const radiusSquared = radius ** 2;
  const spacing = 24;
  const sampleStep = 4;
  const fadeDuration = 160;
  let paper = '#081124';
  let grid = 'rgba(56, 189, 248, 0.2)';
  let ink = '#fb7185';

  function syncPalette() {
    const style = getComputedStyle(hero);
    paper = style.backgroundColor || '#081124';
    grid = style.getPropertyValue('--grid').trim() || 'rgba(56, 189, 248, 0.2)';
    ink = style.getPropertyValue('--vermilion').trim() || '#fb7185';
  }
  syncPalette();
  window.addEventListener('load', syncPalette, { once: true });

  canvas.className = 'rise-hero-lens';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  hero.prepend(canvas);

  let pointer = null;
  let pin = null;
  let fadeStart = null;
  let frame = null;

  function requestFrame() {
    if (frame === null) frame = requestAnimationFrame(draw);
  }

  function pullAt(x, y, centre) {
    if (!centre) return 0;
    const dx = x - centre.x;
    const dy = y - centre.y;
    const taper = Math.max(0, 1 - (dx * dx + dy * dy) / radiusSquared);
    return centre.strength * taper ** 2;
  }

  function drawLines(origin, horizontal, width, height, cursor, fixed) {
    // Match the 24px CSS grid, including its -1px background position.
    const firstLine = ((-1 - origin) % spacing + spacing) % spacing + 0.5;
    const length = horizontal ? width : height;
    const breadth = horizontal ? height : width;
    for (let line = firstLine; line < breadth; line += spacing) {
      context.moveTo(horizontal ? 0 : line, horizontal ? line : 0);
      for (let sample = sampleStep; sample < length; sample += sampleStep) {
        const x = horizontal ? sample : line;
        const y = horizontal ? line : sample;
        const cursorPull = pullAt(x, y, cursor);
        const fixedPull = pullAt(x, y, fixed);
        // Weaken the overlap so the combined displacement does not fold the grid.
        const cursorWeight = cursorPull * (1 - fixedPull / 2);
        const fixedWeight = fixedPull * (1 - cursorPull / 2);
        context.lineTo(
          x - (x - (cursor?.x ?? x)) * cursorWeight - (x - (fixed?.x ?? x)) * fixedWeight,
          y - (y - (cursor?.y ?? y)) * cursorWeight - (y - (fixed?.y ?? y)) * fixedWeight,
        );
      }
      context.lineTo(horizontal ? length : line, horizontal ? line : length);
    }
  }

  function draw(time) {
    frame = null;
    const strength = fadeStart === null ? 1 : Math.max(0, 1 - (time - fadeStart) / fadeDuration);
    if (reducedMotion.matches) {
      canvas.hidden = true;
      return;
    }

    const bounds = hero.getBoundingClientRect();
    let cursor = pointer && strength > 0 ? {
      x: Math.round(pointer.x - bounds.left),
      y: Math.round(pointer.y - bounds.top),
      strength: 0.82 * strength,
    } : null;
    if (cursor && fadeStart === null && (cursor.x < 0 || cursor.x >= bounds.width || cursor.y < 0 || cursor.y >= bounds.height)) cursor = null;
    if (!cursor) pointer = null;
    if (!cursor && !pin) {
      canvas.hidden = true;
      return;
    }

    const first = cursor ?? pin;
    const second = pin ?? first;
    const left = Math.min(first.x, second.x) - radius;
    const top = Math.min(first.y, second.y) - radius;
    let width = Math.abs(first.x - second.x) + 2 * radius;
    let height = Math.abs(first.y - second.y) + 2 * radius;
    if (cursor && pin) {
      // Reuse the bitmap across small pointer moves while both wells are visible.
      width = Math.ceil(width / 48) * 48;
      height = Math.ceil(height / 48) * 48;
    }
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const pixelsWide = Math.round(width * scale);
    const pixelsHigh = Math.round(height * scale);
    if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
      canvas.width = pixelsWide;
      canvas.height = pixelsHigh;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }

    const localCursor = cursor && { ...cursor, x: cursor.x - left, y: cursor.y - top };
    const localPin = pin && { ...pin, x: pin.x - left, y: pin.y - top };
    context.setTransform(pixelsWide / width, 0, 0, pixelsHigh / height, 0, 0);
    context.fillStyle = paper;
    context.fillRect(0, 0, width, height);

    // Subtle spacetime gravity-well glow at cursor and pinned singularity
    for (const well of [localCursor, localPin]) {
      if (!well) continue;
      const glow = context.createRadialGradient(well.x, well.y, 2, well.x, well.y, radius * 0.84);
      const isPin = well === localPin;
      glow.addColorStop(0, isPin ? 'rgba(251, 113, 133, 0.16)' : 'rgba(56, 189, 248, 0.18)');
      glow.addColorStop(0.45, 'rgba(56, 189, 248, 0.06)');
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      context.fillStyle = glow;
      context.fillRect(0, 0, width, height);
    }

    context.beginPath();
    drawLines(top, true, width, height, localCursor, localPin);
    drawLines(left, false, width, height, localCursor, localPin);

    // Base grid stroke matches static CSS 24px grid seamlessly at outer boundary
    context.strokeStyle = grid;
    context.lineWidth = 1;
    context.stroke();

    // Luminous gravitational lensing highlight along curved grid lines near each well
    for (const well of [localCursor, localPin]) {
      if (!well) continue;
      const lensStroke = context.createRadialGradient(well.x, well.y, 2, well.x, well.y, radius * 0.82);
      if (well === localPin) {
        lensStroke.addColorStop(0, 'rgba(251, 113, 133, 0.72)');
        lensStroke.addColorStop(0.32, 'rgba(125, 211, 252, 0.48)');
      } else {
        lensStroke.addColorStop(0, 'rgba(186, 230, 253, 0.78)');
        lensStroke.addColorStop(0.38, 'rgba(56, 189, 248, 0.42)');
      }
      lensStroke.addColorStop(1, 'rgba(56, 189, 248, 0)');
      context.strokeStyle = lensStroke;
      context.lineWidth = 1.35;
      context.stroke();
    }

    if (localPin) {
      const pinHalo = context.createRadialGradient(localPin.x, localPin.y, 1, localPin.x, localPin.y, 18);
      pinHalo.addColorStop(0, 'rgba(251, 113, 133, 0.62)');
      pinHalo.addColorStop(1, 'rgba(251, 113, 133, 0)');
      context.fillStyle = pinHalo;
      context.beginPath();
      context.arc(localPin.x, localPin.y, 18, 0, Math.PI * 2);
      context.fill();

      context.beginPath();
      context.arc(localPin.x, localPin.y, 9.5, 0, Math.PI * 2);
      context.strokeStyle = 'rgba(251, 113, 133, 0.42)';
      context.lineWidth = 1;
      context.stroke();

      context.beginPath();
      context.arc(localPin.x, localPin.y, 3.5, 0, Math.PI * 2);
      context.fillStyle = ink;
      context.fill();
    }

    canvas.style.transform = `translate(${left}px, ${top}px)`;
    canvas.hidden = false;
    if (cursor && fadeStart !== null) requestFrame();
  }

  function fadeOut() {
    if (!pointer || fadeStart !== null) return;
    fadeStart = performance.now();
    requestFrame();
  }

  function clearPin() {
    if (!pin) return;
    pin = null;
    if (clearButton) clearButton.disabled = true;
    requestFrame();
  }

  function updateControls() {
    const enabled = finePointer.matches && !reducedMotion.matches;
    if (controls) controls.hidden = !enabled;
    if (!enabled) clearPin();
    if (reducedMotion.matches && pointer) {
      pointer = null;
      requestFrame();
    }
  }

  hero.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' || reducedMotion.matches) return;
    if (event.target.closest('.rise-model')) { fadeOut(); return; }
    pointer = { x: event.clientX, y: event.clientY };
    fadeStart = null;
    requestFrame();
  }, { passive: true });
  hero.addEventListener('click', (event) => {
    if (event.pointerType === 'touch' || event.detail === 0 || reducedMotion.matches || !finePointer.matches) return;
    if (event.target.closest('a, button, summary, details, input, select, textarea, .rise-model, .rise-prompt-card, .edition, h1, .intro, .rise-hero-foot span, .rise-lens-controls')) return;
    const bounds = hero.getBoundingClientRect();
    pin = { x: Math.round(event.clientX - bounds.left), y: Math.round(event.clientY - bounds.top), strength: 0.78 };
    if (clearButton) clearButton.disabled = false;
    requestFrame();
  });
  clearButton?.addEventListener('click', clearPin);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') clearPin();
  });
  hero.addEventListener('pointerleave', fadeOut);
  window.addEventListener('blur', fadeOut);
  window.addEventListener('scroll', () => {
    if (pointer) requestFrame();
  }, { passive: true });
  window.addEventListener('resize', () => {
    if (pin && (pin.x >= hero.clientWidth || pin.y >= hero.clientHeight)) clearPin();
    if (pointer || pin) requestFrame();
  });
  reducedMotion.addEventListener('change', updateControls);
  finePointer.addEventListener('change', updateControls);
  updateControls();
})();

/* Interactive subject models. Rotation and wave playback are user-initiated. */
(() => {
  const canvas = document.querySelector('#rise-knot');
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  const { sin, cos, PI } = Math;
  const tau = PI * 2;
  const slices = 384, strands = 40;
  const unit = v => v.map(n => n / Math.hypot(...v));
  const cross = ([a,b,c],[x,y,z]) => [b*z-c*y, c*x-a*z, a*y-b*x];
  function curve(t) {
    const r = 2.04 + 0.94 * cos(3*t);
    return [r*cos(2*t), r*sin(2*t), 1.23*sin(3*t)];
  }
  // Each strand follows one offset on the normal plane of the curve.
  const rings = Array.from({length:slices}, (_,i) => {
    const t = tau*i/slices, p = curve(t);
    const before = curve(t-.001), after = curve(t+.001);
    const tangent = unit(after.map((v,j)=>v-before[j]));
    const u = unit(cross(tangent,[0,0,1])), v = cross(tangent,u);
    return Array.from({length:strands}, (_,k) => {
      const a = k*tau/strands + 2*t;
      return p.map((n,j) => n + .53*(u[j]*cos(a)+v[j]*sin(a)));
    });
  });
  const figure = canvas.closest('.rise-model');
  const title = figure.querySelector('.model-title');
  const description = figure.querySelector('#model-description');
  const play = figure.querySelector('.model-play');
  const hint = figure.querySelector('.knot-reset');
  const models = [
    {id:'math', subject:'數學', name:'三葉結', description:description.textContent,
      tilt:-.49, turn:.28, roll:-.69},
    {id:'physics', subject:'物理', name:'電磁波', description:'光是一種電磁波。青色的電場和金色的磁場彼此垂直，也都垂直於波的前進方向。',
      tilt:.58, turn:-.74, roll:.11},
    {id:'chemistry', subject:'化學', name:'甲烷分子', description:'甲烷（CH₄）的四個氫原子分布在正四面體的頂點，H–C–H 鍵角約為 109.5°。',
      tilt:-.32, turn:.23, roll:.18}
  ];
  let index=0, tilt=models[0].tilt, turn=models[0].turn, frame=0, drag=null;
  let phase=0, lastTick=null, playing=false, visible=true;
  function setPlayback(active) {
    playing=active;
    lastTick=null;
    play.textContent=active?'暫停波動':'播放波動';
    redraw();
  }
  function selectModel(next) {
    index=(next+models.length)%models.length;
    const model=models[index];
    figure.dataset.model=model.id;
    const subject=document.createElement('span');
    subject.textContent=model.subject;
    title.replaceChildren(subject,model.name);
    description.textContent=model.description;
    canvas.setAttribute('aria-label',model.name+'立體模型，可拖曳或按方向鍵旋轉，按 Home 復位');
    hint.setAttribute('aria-label','重設'+model.name+'視角');
    play.hidden=model.id!=='physics';
    phase=0;
    setPlayback(false);
    reset();
  }
  figure.querySelectorAll('[data-model-step]').forEach(button=>{
    button.addEventListener('click',()=>selectModel(index+Number(button.dataset.modelStep)));
    button.addEventListener('keydown',e=>{
      if (e.key!=='ArrowLeft' && e.key!=='ArrowRight') return;
      e.preventDefault();
      selectModel(index+(e.key==='ArrowLeft'?-1:1));
    });
  });
  play.addEventListener('click',()=>setPlayback(!playing));
  if (typeof IntersectionObserver==='function') {
    new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      lastTick=null;
      if (visible) redraw();
    }).observe(canvas);
  }
  document.addEventListener('visibilitychange',()=>{
    lastTick=null;
    if (!document.hidden) redraw();
  });
  // A linearly polarized vacuum wave. The axes are rescaled independently
  // for E and B. With screen y pointing down, (-y) cross (+z) points right.
  function drawWave(project, scale, w, h) {
    const extent = 4.3, amplitude = 1.87;
    const axis = project([1,0,0]);
    const fields = [
      { vector: project([0,-1,0]), color:'#4afce4', tip:'#bafffb' },
      { vector: project([0,0,1]), color:'#ffb93c', tip:'#fff4ad' }
    ];
    const size = k => extent*Math.abs(axis[k]) +
      amplitude*Math.max(...fields.map(f=>Math.abs(f.vector[k])));
    const fit = Math.min(1.25,w/(2.25*scale*size(0)),h/(2.36*scale*size(1)));
    ctx.scale(fit,fit);
    const px=1/(scale*fit);
    const point = x => axis.map(v=>v*x);
    function stroke(p,q,color,width) {
      ctx.strokeStyle=color;
      ctx.lineWidth=width*px;
      ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.stroke();
    }
    function arrow(p,q,color,width,radius) {
      stroke(p,q,color,width);
      const dx=q[0]-p[0],dy=q[1]-p[1],mag=Math.hypot(dx,dy);
      if (mag < radius*px*1.4) return;
      const x=dx*radius*px/mag, y=dy*radius*px/mag;
      ctx.fillStyle=color;
      ctx.beginPath();ctx.moveTo(q[0],q[1]);
      ctx.lineTo(q[0]-x-y*.45,q[1]-y+x*.45);
      ctx.lineTo(q[0]-x+y*.45,q[1]-y-x*.45);
      ctx.closePath();ctx.fill();
    }
    ctx.lineCap='round';
    const bands=[];
    for (const field of fields) {
      let prev=null;
      for(let i=0;i<=168;i++){
        const x=(i/168-.5)*7.68;
        const value=amplitude*sin(tau*x/4.8-phase);
        const base=point(x), top=base.map((n,j)=>n+field.vector[j]*value);
        if (prev) bands.push({prev,base,top,field,i,depth:(base[2]+top[2])*.5});
        prev={base,top};
      }
    }
    // Depth-ordered strips keep the two perpendicular planes legible while rotating.
    bands.sort((a,b)=>a.depth-b.depth);
    arrow(point(-extent),point(extent),'#e6f6ff',1.65,11);
    for(const {prev,base,top,field,i,depth} of bands){
      const glow=Math.min(1,.83+depth*.065);
      ctx.beginPath();ctx.moveTo(prev.base[0],prev.base[1]);
      ctx.lineTo(base[0],base[1]);ctx.lineTo(top[0],top[1]);ctx.lineTo(prev.top[0],prev.top[1]);
      ctx.closePath();ctx.fillStyle=field.color;
      ctx.globalAlpha=.19*glow;ctx.fill();
      ctx.globalAlpha=glow;
      if(i%6===0)arrow(base,top,field.color,1.25,5);
      stroke(prev.top,top,field.color,3.2);
      stroke(prev.top,top,field.tip,1.1);
    }
    ctx.globalAlpha=1;
  }

  // Ideal CH4 geometry. Equal-length bond vectors have pairwise cosine -1/3.
  function drawMethane(project, scale) {
    const a=Math.sqrt(2)/3, b=Math.sqrt(2/3);
    const atoms=[[0,-1,0],[b,1/3,-a],[-b,1/3,-a],[0,1/3,2*a]]
      .map(p=>project(p.map(n=>n*2.78))).sort((p,q)=>p[2]-q[2]);
    ctx.lineCap='round';
    ctx.setLineDash([4/scale,6/scale]);
    ctx.lineWidth=1.1/scale;
    ctx.strokeStyle='#ffd3837a';
    for(let i=0;i<4;i++)for(let j=i+1;j<4;j++){
      ctx.beginPath();ctx.moveTo(atoms[i][0],atoms[i][1]);
      ctx.lineTo(atoms[j][0],atoms[j][1]);ctx.stroke();
    }
    ctx.setLineDash([]);
    function atom([x,y,z],carbon=false){
      const r=(carbon ? .84 : .48)*16/(16-z);
      const g=ctx.createRadialGradient(x-.33*r,y-.4*r,.02*r,x,y,r);
      const colors=carbon?['#a8ccff','#4b6da2','#192c58','#09152e','#669add']:
        ['#fffff8','#ffefbc','#ffb837','#bb5d0f','#ffd776'];
      [0,.28,.65,.92,1].forEach((t,i)=>g.addColorStop(t,colors[i]));
      ctx.fillStyle=g;ctx.strokeStyle=carbon?'#afdeff':'#fff2ba';
      ctx.lineWidth=1.3/scale;
      ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();ctx.stroke();
      ctx.fillStyle=carbon?'#fff':'#512800';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='bold '+Math.max(13,r*scale*.88)+'px system-ui';
      ctx.save();ctx.translate(x,y);ctx.scale(1/scale,1/scale);
      ctx.fillText(carbon?'C':'H',0,0);
      ctx.restore();
    }
    function bond([x,y,z]){
      const len=Math.hypot(x,y);
      if(len<.001)return;
      ctx.save();
      ctx.rotate(Math.atan2(y,x));
      const r=.104*16/(16-z/2);
      const g=ctx.createLinearGradient(0,-r,0,r);
      g.addColorStop(0,'#6d7896');g.addColorStop(.34,'#fffcee');
      g.addColorStop(.56,'#ffe1a1');g.addColorStop(1,'#925920');
      const start=z>0 ? Math.min(.78,len) : 0;
      ctx.fillStyle=g;ctx.fillRect(start,-r,len-start,r*2);
      ctx.restore();
    }
    for(const p of atoms)if(p[2]<0){bond(p);atom(p);}
    atom([0,0,0],true);
    for(const p of atoms)if(p[2]>=0){bond(p);atom(p);}
  }

  function redraw() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function draw(time) {
    frame = 0;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) {
      canvas.width = Math.round(w*dpr);
      canvas.height = Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,w,h);
    const scale = Math.min(w/8.4,h/7.55);
    ctx.translate(w/2,h/2);
    ctx.scale(scale,scale);
    const a=cos(turn), b=sin(turn), c=cos(tilt), d=sin(tilt);
    const roll = models[index].roll, cr=cos(roll), sr=sin(roll);
    function project([x,y,z]) {
      const X = x*a+z*b, Z = z*a-x*b;
      const Y = y*c-Z*d, depth = y*d+Z*c;
      const zoom = models[index].id==='physics' ? 1 : 16/(16-depth);
      return [(X*cr-Y*sr)*zoom,(Y*cr+X*sr)*zoom,depth];
    }
    if (models[index].id==='physics') {
      if (playing && visible && !document.hidden) {
        if(lastTick!==null)phase=(phase+(time-lastTick)*tau/4200)%tau;
        lastTick=time;
        redraw();
      }
      drawWave(project,scale,w,h);
      return;
    }
    if (models[index].id==='chemistry') {
      drawMethane(project,scale);
      return;
    }
    const mesh = rings.map(r=>r.map(project));
    // Recenter the projected silhouette, including at edge-on viewing angles.
    let l=Infinity,r=-Infinity,t=Infinity,f=-Infinity;
    for (const ring of mesh) for (const [x,y] of ring) {
      l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,y); f=Math.max(f,y);
    }
    ctx.translate(-(l+r)/2,-(t+f)/2);
    const gradient = ctx.createLinearGradient(-3,-2.3,2.6,2.6);
    gradient.addColorStop(0,'#9affeb');
    gradient.addColorStop(.32,'#43e6fc');
    gradient.addColorStop(.62,'#619bff');
    gradient.addColorStop(.86,'#ab92ff');
    gradient.addColorStop(1,'#e8d6ff');
    const sorted = mesh.map((ring,i)=>({i,z:(ring[0][2]+ring[strands/2][2])/2})).sort((x,y)=>x.z-y.z);
    ctx.lineCap='round';
    for (const {i,z} of sorted) {
      const p=mesh[i], q=mesh[(i+1)%slices];
      // A translucent core separates the crossings without hiding the back surface.
      const x=(p[0][0]+p[strands/2][0])/2, y=(p[0][1]+p[strands/2][1])/2;
      ctx.globalAlpha=.12;
      ctx.fillStyle='#040f27';
      ctx.beginPath();ctx.arc(x,y,.49*16/(16-z),0,tau);ctx.fill();
      ctx.strokeStyle=gradient;
      for (let k=0;k<strands;k++) {
        const light = Math.max(0, p[k][2]-z);
        ctx.globalAlpha=Math.min(.99, .35+.08*z+light*.89);
        ctx.lineWidth=(k%5===0 ? 1.25 : .78)/scale;
        ctx.beginPath();ctx.moveTo(p[k][0],p[k][1]);ctx.lineTo(q[k][0],q[k][1]);ctx.stroke();
      }
      if (i%8===0) {
        ctx.globalAlpha=.37;ctx.strokeStyle='#bfeeff';ctx.lineWidth=.6/scale;
        ctx.beginPath();for(const [X,Y] of p)ctx.lineTo(X,Y);ctx.closePath();ctx.stroke();
      }
    }
    ctx.globalAlpha=1;
  }
  function rotate(x,y) {
    turn+=x; tilt+=y; redraw();
  }
  canvas.addEventListener('pointerdown',e=>{
    if (!e.isPrimary || e.button!==0) return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if (drag?.id!==e.pointerId) return;
    rotate((e.clientX-drag.x)*.012,(drag.y-e.clientY)*.012);
    drag.x=e.clientX; drag.y=e.clientY;
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null;});
  function reset() {turn=models[index].turn; tilt=models[index].tilt; redraw();}
  hint.addEventListener('click',reset);
  canvas.addEventListener('keydown',e=>{
    const arrows={ArrowLeft:[-.16,0],ArrowRight:[.16,0],ArrowUp:[0,.16],ArrowDown:[0,-.16]};
    if (e.key==='Home') reset();
    else if(Object.hasOwn(arrows,e.key)) rotate(...arrows[e.key]);
    else return;
    e.preventDefault();
  });
  new ResizeObserver(redraw).observe(canvas);
  redraw();
})();
