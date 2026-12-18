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

/* Interactive subject models. Rotation and disk playback are user-initiated. */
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
    {id:'physics', subject:'物理', name:'黑洞吸積盤', description:'黑洞的引力讓光線彎曲。從側面看，吸積盤後方的光在黑洞上下形成兩道亮弧。',
      tilt:80*PI/180, turn:0, roll:0},
    {id:'chemistry', subject:'化學', name:'富勒烯 C₆₀', description:'60 個碳原子圍成球形碳籠。切換標示，看看 12 個五角形和 20 個六角形如何相接。',
      tilt:-.38, turn:.32, roll:.23}
  ];
  let index=0, tilt=models[0].tilt, turn=models[0].turn, frame=0, drag=null;
  let phase=0, lastTick=null, playing=false, visible=true;
  function setPlayback(active) {
    playing=active;
    lastTick=null;
    play.textContent= index===2 ? (selectedRing===5?'標示六角形':'標示五角形') : (active?'暫停流動':'播放流動');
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
    play.hidden=model.id==='math';
    panel.hidden=model.id!=='physics';
    instructions.textContent=model.id==='physics'?'左右繞行・上下調傾角':'拖曳旋轉';
    selectedRing=5;
    if(model.id!=='physics')disk=null;
    figure.querySelector('.disk-notes').open=false;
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
  play.addEventListener('click',()=>{
    if(models[index].id==='chemistry'){
      selectedRing=selectedRing===5?6:5;
      setPlayback(false);
    }else setPlayback(!playing);
  });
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
  const panel=figure.querySelector('.kerr-panel');
  const [inclination,rotation]=panel.querySelectorAll('input');
  const presets=panel.querySelectorAll('[data-tilt]');
  const instructions=figure.querySelector('.model-tools span');
  let spin=Number(rotation.value), disk, texture, adjusting=false, settle;
  function syncView(){
    if(models[index].id!=='physics')return;
    const angle=Math.round(tilt*180/PI);
    inclination.value=String(angle);
    inclination.setAttribute('aria-valuetext',angle+' 度');
    panel.querySelector('[data-angle]').textContent=angle+'°';
    panel.querySelector('[data-spin]').textContent=spin.toFixed(2);
    for(const button of presets){
      button.setAttribute('aria-pressed',String(Number(button.dataset.tilt)===angle));
    }
    const note=angle===0?'俯視時，左右兩側的頻移相同。引力紅移和橫向都卜勒效應仍在。':
      angle===90?'薄盤正側面投影縮成一條線，彎折的光仍形成亮弧。':
      angle>=65?'背面的光繞過黑洞形成亮弧。左側氣體朝我們運動，看起來更亮。':
      '比較左右兩側的頻移。紅移會降低觀測色溫，高溫的氣體仍可能呈藍白色。';
    description.textContent=note;
  }
  function finishView(){
    clearTimeout(settle);
    adjusting=false;
    redraw();
  }
  function changeView(angle,preview){
    tilt=Math.max(0,Math.min(90,Math.round(angle)))*PI/180;
    spin=Number(rotation.value);
    syncView();
    clearTimeout(settle);
    adjusting=preview;
    if(preview)settle=setTimeout(finishView,135);
    redraw();
  }
  for(const button of presets){
    button.addEventListener('click',()=>changeView(Number(button.dataset.tilt),false));
  }
  for(const control of [inclination,rotation]){
    control.addEventListener('input',()=>changeView(Number(inclination.value),true));
    control.addEventListener('change',finishView);
  }

  const reading=figure.querySelector('.disk-reading');
  const zoomButton=figure.querySelector('.disk-zoom');
  let spectrum, field=48, probe=null;
  function showSample(){
    let text='指向或輕觸盤面，讀取溫度與頻移';
    if(disk && probe){
      const {surface,ids,samples}=disk;
      const i=ids[Math.floor(probe.y*surface.height)*surface.width+Math.floor(probe.x*surface.width)];
      if(i<0)text=i===-2?'光線落入黑洞，未遇到盤面':'未取樣到發光盤面';
      else {
        const T=diskTemperature(samples,i), g=samples[i+5];
        const shift=Math.abs(g-1)<.0005?'無明顯頻移':g>1?'藍移':'紅移';
        const kelvin=t=>Math.round(t/100)*100+' K';
        text=shift+'  g = '+g.toFixed(3)+'\n盤面 '+kelvin(T)+' → 觀測 '+kelvin(T*g);
      }
    }
    if(reading.textContent!==text)reading.textContent=text;
  }
  function sampleAt(e){
    if(index!==1 || !e.isPrimary)return;
    const box=canvas.getBoundingClientRect();
    const x=(e.clientX-box.left)/box.width, y=(e.clientY-box.top)/box.height;
    probe=x>=0 && x<1 && y>=0 && y<1?{x,y}:null;
    showSample();
  }
  canvas.addEventListener('pointermove',sampleAt);
  canvas.addEventListener('pointerdown',sampleAt);
  canvas.addEventListener('pointerleave',e=>{
    if(index===1 && e.pointerType==='mouse'){probe=null;showSample();}
  });
  function setField(width){
    field=width;
    probe=null;
    zoomButton.textContent=field===48?'看廣角':'看近景';
    zoomButton.setAttribute('aria-label',field===48?'切換至廣角，視野寬 320 個引力半徑':'切換至近景，視野寬 48 個引力半徑');
    figure.querySelector('[data-field]').textContent=String(field);
    redraw();
  }
  zoomButton.addEventListener('click',()=>setField(field===48?320:48));

  // Novikov–Thorne disk, zero torque at the ISCO. Radius in GM/c².
  // Adopt a 10^9-solar-mass AGN accreting 1 solar mass per Julian year.
  const cLight=299792458, solarGM=1.3271244e20, G=6.67430e-11;
  const gm=solarGM*1e9, mdot=solarGM/G/31557600, sigma=5.670374419e-8;
  const rg=gm/cLight**2, outer=1000, playbackRate=60000;
  const fluxUnit=mdot*cLight*cLight/(4*PI*rg*rg);

  function thermalProfile(a,inner){
    // F = -F0 Ω' / [r (E-ΩL)²] ∫ (E-ΩL) dL. See Page & Thorne (1974).
    const n=2048, temp=new Float64Array(n+1), k=n/Math.log(outer/inner);
    let integral=0,prevL=0,prevD=0;
    for(let j=0;j<=n;j++){
      const r=inner*Math.exp(j/k), x=Math.sqrt(r), p=r*x;
      const denom=Math.sqrt(p*(p-3*x+2*a));
      const L=(r*r-2*a*x+a*a)/denom;
      const D=denom/(p+a);
      if(j)integral+=.5*(D+prevD)*(L-prevL);
      const flux=fluxUnit*1.5*x*integral/(r*denom*denom);
      temp[j]=Math.pow(Math.max(0,flux)/sigma,.25);
      prevL=L;prevD=D;
    }
    return r=>{
      const f=Math.min(n,Math.max(0,k*Math.log(r/inner)));
      const i=Math.min(n-1,Math.floor(f));
      return temp[i]+(temp[i+1]-temp[i])*(f-i);
    };
  }

  // CIE 1931 2° standard observer at 5 nm intervals, 380–780 nm.
  // CIE 018:2019 Table 6, https://doi.org/10.25039/CIE.DS.xvudnb9b
  const cmf=[
    [0.001368,0.000039,0.006450001],[0.002236,0.000064,0.01054999],[0.004243,0.00012,0.02005001], // 390 nm
    [0.00765,0.000217,0.03621],[0.01431,0.000396,0.06785001],[0.02319,0.00064,0.1102], // 405 nm
    [0.04351,0.00121,0.2074],[0.07763,0.00218,0.3713],[0.13438,0.004,0.6456], // 420 nm
    [0.21477,0.0073,1.0390501],[0.2839,0.0116,1.3856],[0.3285,0.01684,1.62296], // 435 nm
    [0.34828,0.023,1.74706],[0.34806,0.0298,1.7826],[0.3362,0.038,1.77211], // 450 nm
    [0.3187,0.048,1.7441],[0.2908,0.06,1.6692],[0.2511,0.0739,1.5281], // 465 nm
    [0.19536,0.09098,1.28764],[0.1421,0.1126,1.0419],[0.09564,0.13902,0.8129501], // 480 nm
    [0.05795001,0.1693,0.6162],[0.03201,0.20802,0.46518],[0.0147,0.2586,0.3533], // 495 nm
    [0.0049,0.323,0.272],[0.0024,0.4073,0.2123],[0.0093,0.503,0.1582], // 510 nm
    [0.0291,0.6082,0.1117],[0.06327,0.71,0.07824999],[0.1096,0.7932,0.05725001], // 525 nm
    [0.1655,0.862,0.04216],[0.2257499,0.9148501,0.02984],[0.2904,0.954,0.0203], // 540 nm
    [0.3597,0.9803,0.0134],[0.4334499,0.9949501,0.008749999],[0.5120501,1,0.005749999], // 555 nm
    [0.5945,0.995,0.0039],[0.6784,0.9786,0.002749999],[0.7621,0.952,0.0021], // 570 nm
    [0.8425,0.9154,0.0018],[0.9163,0.87,0.001650001],[0.9786,0.8163,0.0014], // 585 nm
    [1.0263,0.757,0.0011],[1.0567,0.6949,0.001],[1.0622,0.631,0.0008], // 600 nm
    [1.0456,0.5668,0.0006],[1.0026,0.503,0.00034],[0.9384,0.4412,0.00024], // 615 nm
    [0.8544499,0.381,0.00019],[0.7514,0.321,0.0001],[0.6424,0.265,0.00004999999], // 630 nm
    [0.5419,0.217,0.00003],[0.4479,0.175,0.00002],[0.3608,0.1382,0.00001], // 645 nm
    [0.2835,0.107,0],[0.2187,0.0816,0],[0.1649,0.061,0], // 660 nm
    [0.1212,0.04458,0],[0.0874,0.032,0],[0.0636,0.0232,0], // 675 nm
    [0.04677,0.017,0],[0.0329,0.01192,0],[0.0227,0.00821,0], // 690 nm
    [0.01584,0.005723,0],[0.01135916,0.004102,0],[0.008110916,0.002929,0], // 705 nm
    [0.005790346,0.002091,0],[0.004109457,0.001484,0],[0.002899327,0.001047,0], // 720 nm
    [0.00204919,0.00074,0],[0.001439971,0.00052,0],[0.0009999493,0.0003611,0], // 735 nm
    [0.0006900786,0.0002492,0],[0.0004760213,0.0001719,0],[0.0003323011,0.00012,0], // 750 nm
    [0.0002348261,0.0000848,0],[0.0001661505,0.00006,0],[0.000117413,0.0000424,0], // 765 nm
    [0.00008307527,0.00003,0],[0.00005870652,0.0000212,0],[0.00004150994,0.00001499,0], // 780 nm
  ];
  function blackbodyXYZ(T){
    // B_lambda in relative units. The constant prefactor and the equal
    // wavelength interval cancel against a single fixed exposure reference.
    let X=0,Y=0,Z=0;
    if(T>0)for(let j=0;j<cmf.length;j++){
      const nm=380+5*j;
      const B=(550/nm)**5/Math.expm1(14387768.77/(nm*T));
      X+=B*cmf[j][0]; Y+=B*cmf[j][1]; Z+=B*cmf[j][2];
    }
    return [X,Y,Z];
  }
  function linearRGB(T){
    const [x,y,z]=blackbodyXYZ(T);
    return [3.24097*x-1.53738*y-.49861*z,
      -.96924*x+1.87597*y+.04156*z,
      .05563*x-.20398*y+1.05697*z];
  }
  const channel=value=>255*(value<=.0031308?12.92*value:1.055*value**(1/2.4)-.055);
  const tableMax=200000, bin=25;
  function makeSpectrum(){
    const rgb=new Uint8ClampedArray(3*(1+tableMax/bin));
    const reference=Math.max(...linearRGB(50000));
    for(let T=bin;T<=tableMax;T+=bin){
      const colour=linearRGB(T);
      // Keep chromaticity: one common gain, fixed for every angle & spin.
      const peak=Math.max(...colour)/reference;
      const gain=peak>0?Math.tanh(1.25*peak)/(peak*reference):0;
      for(let j=0;j<3;j++)rgb[3*T/bin+j]=channel(Math.max(0,colour[j])*gain);
    }
    return rgb;
  }

  // Kerr null geodesics, G = c = M = E = 1. See Gralla & Lupsasca,
  // arXiv:1910.12873, Sec. II. The prograde equatorial disk ends at the ISCO.
  function marginalOrbit(a){
    const z=1+Math.cbrt(1-a*a)*(Math.cbrt(1+a)+Math.cbrt(1-a));
    const w=Math.sqrt(3*a*a+z*z);
    return 3+w-Math.sqrt((3-z)*(3+z+2*w));
  }

  // Backwards Mino time. u=1/r, z=cos(theta). Integrate the polar part as
  // a unit vector (x,y,z) to avoid a singular azimuth at either pole.
  // Restore the radial frame-dragging term separately at the disk hit.
  // Return 1 for a hit, -1 for capture, 0 for escape or an unresolved ray.
  function traceKerr(alpha,beta,si,ci,a,inner,hit,step=.115){
    const aa=a*a, lambda=-alpha*si;
    const eta=beta*beta+(alpha*alpha-aa)*ci*ci;
    const L=lambda*lambda+eta, K=L+aa-2*a*lambda;
    const horizon=1/(1+Math.sqrt(1-aa));
    const h=step/Math.sqrt(Math.max(9,L)), hh=h*h, e=hh/12;
    // Numerov recurrence on Q = q - h² q''/12. Initialize increments
    // through third order, then recover q with a single correction.
    let u=0,x=si,y=0,z=ci,twist=0,rate=0;
    const vz=beta*si, vx=-beta*ci;
    const k=L+2*aa*ci*ci, dk=4*aa*ci*vz;
    let U=0,X=x*(1+e*k),Y=0,Z=z*(1+e*(k-aa));
    let du=h*(1+e*(aa-L));
    let dx=h*vx-.5*hh*k*x-h*e*(dk*x+k*vx);
    let dy=h*alpha*(1-e*k);
    let dz=h*vz+.5*hh*(aa-k)*z+h*e*((aa-k)*vz-dk*z);
    // Resolve the direct image and higher-order crossings, with a
    // bounded integration budget for near-critical rays.
    const limit=Math.ceil(4*Math.PI/step);
    for(let n=0;n<limit;n++){
      U+=du; X+=dx; Y+=dy; Z+=dz;
      const p=U*(aa-L+U*(3*K-2*aa*eta*U));
      const un=U+e*p;
      const angular=L+2*aa*Z*Z;
      const zn=Z*(1+e*(aa-angular));
      const xn=X*(1-e*angular), yn=Y*(1-e*angular);
      const rn=a*un*(2-a*lambda*un)/(1-2*un+aa*un*un);
      if((z>0 && zn<=0)||(z<0 && zn>=0)){
        const t=z/(z-zn);
        const mid=u+t*(un-u);
        const inv=mid-.5*hh*t*(1-t)*mid*(aa-L+mid*(3*K-2*aa*eta*mid));
        if(inv>=1/outer && inv<=1/inner){
          hit.r=1/inv;
          hit.phi=Math.atan2(y+t*(yn-y),x+t*(xn-x))-twist
            -h*t*(rate+.5*t*(rn-rate));
          // Frequency shift for a distant observer and circular emitters.
          const root=Math.sqrt(hit.r), power=hit.r*root;
          hit.g=Math.sqrt(power*(power-3*root+2*a))/(power+a-lambda);
          return 1;
        }
      }
      if(un<=0)return 0;
      if(un>=horizon)return -1;
      twist+=.5*h*(rate+rn);
      rate=rn;
      u=un; x=xn; y=yn; z=zn;
      du+=hh*u*(aa-L+u*(3*K-2*aa*eta*u));
      const f=-hh*(L+2*aa*z*z);
      dx+=f*x;dy+=f*y;dz+=(f+hh*aa)*z;
    }
    return 0;
  }

  // Illustration of disk inhomogeneity. No GRMHD data:
  // fluctuations affect emitted flux, never individual RGB channels.
  function makeTexture(){
    const field=new Float32Array(1024*1024);
    let seed=327;
    for(let k=0;k<7;k++){
      const nx=4<<k,ny=16<<k;
      const noise=Float32Array.from({length:nx*ny},()=>{
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        return seed/4294967296-.5;
      });
      const weight=.92**k;
      for(let y=0;y<1024;y++){
        const v=y*ny/1024, row=Math.floor(v), t=v-row;
        const a=row*nx,b=(row+1)%ny*nx;
        for(let x=0;x<1024;x++){
          const u=x*nx/1024, i=Math.floor(u), j=(i+1)%nx, f=u-i;
          field[y*1024+x]+=((noise[a+i]*(1-f)+noise[a+j]*f)*(1-t)
            +(noise[b+i]*(1-f)+noise[b+j]*f)*t)*weight;
        }
      }
    }
    return field;
  }

  // Trace each image pixel to the first visible surface of an opaque
  // equatorial disk. The field of view stays fixed across inclinations.
  function mapDisk(w,h) {
    texture??=makeTexture();
    spectrum??=makeSpectrum();
    const reuse=disk && disk.surface.width===w && disk.surface.height===h;
    const surface=reuse?disk.surface:document.createElement('canvas');
    if(!reuse){surface.width=w;surface.height=h;}
    const buffer=surface.getContext('2d');
    const image=reuse?disk.image:buffer.createImageData(w,h);
    const pixels=image.data, samples=reuse?disk.samples:new Float32Array(w*h*6);
    const ids=reuse?disk.ids:new Int32Array(w*h);
    ids.fill(-1);
    const roll=-.30,c=cos(roll),s=sin(roll);
    const si=sin(tilt),ci=tilt===PI/2?0:cos(tilt);
    const scale=w/field;
    const inner=marginalOrbit(spin), hit={r:0,phi:0,g:0};
    const temperature=thermalProfile(spin,inner);
    let count=0;
    for(let row=0;row<h;row++)for(let col=0;col<w;col++){
      const x=(col+.5-w/2)/scale,y=(row+.5-h/2)/scale;
      const pixel=(row*w+col)*4;
      const result=traceKerr(x*c+y*s,x*s-y*c,si,ci,spin,inner,hit);
      pixels[pixel+3]=255;
      if(result!==1){
        pixels[pixel]=pixels[pixel+1]=pixels[pixel+2]=0;
        ids[pixel/4]=result===-1?-2:-1;
        continue;
      }
      const {r,phi,g}=hit;
      const radius=Math.log(r/inner)/Math.log(outer/inner);
      ids[pixel/4]=count;
      samples[count++]=pixel;
      samples[count++]=1024*(phi/tau+Math.log(r)*.46);
      samples[count++]=radius*1020;
      samples[count++]=1/(r*Math.sqrt(r)+spin);
      samples[count++]=temperature(r);
      samples[count++]=g;
    }
    return {surface,buffer,image,samples,ids,count,tilt,spin,field};
  }

  function diskTemperature(data,i){
    const a=data[i+1]+(turn/tau-phase*data[i+3])*1024;
    const r=data[i+2], x=Math.floor(a), f=a-x, y=Math.floor(r)*1024;
    const t=r-Math.floor(r), left=y+(x&1023), right=y+((x+1)&1023);
    const gas=(texture[left]*(1-f)+texture[right]*f)*(1-t)
      +(texture[left+1024]*(1-f)+texture[right+1024]*f)*t;
    // A small seeded perturbation of the local radiated flux. T ∝ F^(1/4).
    return data[i+4]*Math.sqrt(Math.sqrt(Math.max(.2,1+.46*gas)));
  }

  function drawDisk(w,h,dpr){
    const ratio=adjusting?Math.min(1,224/w):Math.min(Math.max(dpr,1.15),640/w);
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    if(!disk || disk.spin!==spin || disk.tilt!==tilt || disk.field!==field ||
       disk.surface.width!==width || disk.surface.height!==height)disk=mapDisk(width,height);
    const {image,samples,surface,buffer}=disk, pixels=image.data;
    // I_nu/nu³ is invariant: g³ B_(nu/g)(T) = B_nu(g T).
    // No extra g^4 multiplier on the shifted visible spectrum.
    for(let i=0;i<disk.count;i+=6){
      const p=samples[i];
      const observed=diskTemperature(samples,i)*samples[i+5];
      const k=3*Math.min(tableMax/bin,Math.round(observed/bin));
      pixels[p]=spectrum[k];pixels[p+1]=spectrum[k+1];pixels[p+2]=spectrum[k+2];
    }
    buffer.putImageData(image,0,0);
    ctx.save();
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.drawImage(surface,0,0,w,h);
    ctx.restore();
    showSample();
  }

  // Truncate each directed edge of an icosahedron at one third. The
  // twelve original vertices give pentagons, the twenty faces hexagons.
  function fullerene(){
    const phi=(1+Math.sqrt(5))/2;
    const vertices=[], atoms=[], edges=[], faces=[], ids=new Map();
    for(const i of [-1,1])for(const j of [-phi,phi]){
      vertices.push([0,i,j],[i,j,0],[j,0,i]);
    }
    const dot=(p,q)=>p.reduce((s,n,i)=>s+n*q[i],0);
    const adjacent=vertices.map(p=>vertices.map((q,i)=>i)
      .filter(i=>Math.abs(dot(p,vertices[i])-phi)<1e-6));
    const id=(i,j)=>ids.get(i*12+j);
    for(const [i,near] of adjacent.entries())for(const j of near){
      ids.set(i*12+j,atoms.length);
      const point=vertices[i].map((n,k)=>2*n+vertices[j][k]);
      atoms.push(unit(point).map(v=>v*3.05));
    }
    for(const [i,near] of adjacent.entries()){
      const axis=vertices[i],u=cross(axis,vertices[near[0]]),v=cross(unit(axis),u);
      const angle=j=>Math.atan2(dot(v,vertices[j]),dot(u,vertices[j]));
      near.sort((a,b)=>angle(a)-angle(b));
      faces.push(near.map(j=>id(i,j)));
      near.forEach((j,n)=>{
        const k=near[(n+1)%5];
        edges.push([id(i,j),id(i,k),false]);
        if(i<j)edges.push([id(i,j),id(j,i),true]);
        if(i<j && i<k)faces.push([id(i,j),id(j,i),id(j,k),id(k,j),id(k,i),id(i,k)]);
      });
    }
    return {atoms,edges,faces};
  }

  const cage=fullerene();
  let selectedRing=5;
  function drawCage(project,scale){
    const pos=cage.atoms.map(project);
    const items=[];
    for(const face of cage.faces){
      const depth=face.reduce((s,i)=>s+pos[i][2],0)/face.length;
      items.push({depth:depth-.24,face});
    }
    for(const edge of cage.edges){
      items.push({depth:(pos[edge[0]][2]+pos[edge[1]][2])/2,edge});
    }
    for(const atom of pos)items.push({depth:atom[2]+.08,atom});
    const ink=ctx.createLinearGradient(-2,-3,1.9,3);
    ink.addColorStop(0,'#fff8bb'); ink.addColorStop(.32,'#ffbd61');
    ink.addColorStop(.66,'#ff8763'); ink.addColorStop(1,'#ea76ff');
    const haze=ctx.createRadialGradient(0,0,0,0,0,3.7);
    haze.addColorStop(0,'#1a0e32cc'); haze.addColorStop(.73,'#311448bd');
    haze.addColorStop(.82,'#f45b9740'); haze.addColorStop(1,'#f8266700');
    ctx.fillStyle=haze; ctx.fillRect(-3.7,-3.7,7.4,7.4);
    ctx.lineCap='round'; ctx.lineJoin='round';
    for(const {depth,face,edge,atom} of items.sort((a,b)=>a.depth-b.depth)){
      const light=Math.max(.17,Math.min(1,.48+.23*depth));
      if(face){
        const lit=face.length===selectedRing;
        ctx.beginPath();
        for(const i of face)ctx.lineTo(pos[i][0],pos[i][1]);
        ctx.closePath();
        ctx.globalAlpha=light*(lit?.32:.44);
        ctx.fillStyle=lit?ink:'#090f30';ctx.fill();
        if(lit){
          ctx.strokeStyle=ink;ctx.lineWidth=.14;ctx.globalAlpha=.18*light;ctx.stroke();
          ctx.strokeStyle='#fff5c8';ctx.lineWidth=1/scale;ctx.globalAlpha=light;ctx.stroke();
        }
      }else if(edge){
        const [i,j,bridge]=edge,[x,y]=pos[i],[X,Y]=pos[j];
        const len=Math.hypot(X-x,Y-y);
        if(len<.001)continue;
        // The bond between two hexagons is shown as a pair of fine rails.
        const gap=bridge?.05/len:0;
        ctx.beginPath();
        for(const sign of bridge?[-1,1]:[0]){
          const dx=sign*gap*(y-Y),dy=sign*gap*(X-x);
          ctx.moveTo(x+dx,y+dy);ctx.lineTo(X+dx,Y+dy);
        }
        ctx.strokeStyle=ink;
        ctx.globalAlpha=.18*light;ctx.lineWidth=.16;ctx.stroke();
        ctx.globalAlpha=light;ctx.lineWidth=bridge?.044:.067;ctx.stroke();
        ctx.globalAlpha=light*light;ctx.strokeStyle='#fffee2';ctx.lineWidth=.022;ctx.stroke();
      }else{
        const [x,y,z]=atom;
        const r=.146*16/(16-z);
        const g=ctx.createRadialGradient(x-.27*r,y-.38*r,.05*r,x,y,r);
        g.addColorStop(0,'#fff');g.addColorStop(.22,'#ffedb2');
        g.addColorStop(.47,'#ffac59');g.addColorStop(.86,'#992956');g.addColorStop(1,'#ffb47d');
        ctx.globalAlpha=light;
        ctx.fillStyle=g;ctx.strokeStyle='#fff1bd';ctx.lineWidth=.021;
        ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();ctx.stroke();
      }
    }
    ctx.globalAlpha=1;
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
      const zoom = 16/(16-depth);
      return [(X*cr-Y*sr)*zoom,(Y*cr+X*sr)*zoom,depth];
    }
    if (models[index].id==='physics') {
      if (playing && visible && !document.hidden) {
        if(lastTick!==null)phase+=(time-lastTick)*.001*playbackRate*cLight/(tau*rg);
        lastTick=time;
        redraw();
      }
      drawDisk(w,h,dpr);
      return;
    }
    if (models[index].id==='chemistry') {
      drawCage(project,scale);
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
    turn+=x;
    if(models[index].id==='physics'){
      if(y)changeView((tilt-y)*180/PI,false);
    }else tilt+=y;
    redraw();
  }
  canvas.addEventListener('pointerdown',e=>{
    if (!e.isPrimary || e.button!==0) return;
    drag={angle:tilt*180/PI,id:e.pointerId,x:e.clientX,y:e.clientY};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if (drag?.id!==e.pointerId) return;
    if(models[index].id==='physics'){
      turn-=(e.clientX-drag.x)*.016;
      drag.angle=Math.max(0,Math.min(90,drag.angle+(e.clientY-drag.y)*.45));
      if(Math.round(drag.angle)!==Number(inclination.value))changeView(drag.angle,true);
      else redraw();
    }else rotate((e.clientX-drag.x)*.012,(drag.y-e.clientY)*.012);
    drag.x=e.clientX; drag.y=e.clientY;
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null;if(adjusting)finishView();});
  function reset() {
    if(index===1)setField(48);
    turn=models[index].turn;
    tilt=models[index].tilt;
    syncView();
    finishView();
  }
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
