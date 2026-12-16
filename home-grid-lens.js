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
    pointer = { x: event.clientX, y: event.clientY };
    fadeStart = null;
    requestFrame();
  }, { passive: true });
  hero.addEventListener('click', (event) => {
    if (event.pointerType === 'touch' || event.detail === 0 || reducedMotion.matches || !finePointer.matches) return;
    if (event.target.closest('a, button, summary, details, input, select, textarea, .rise-prompt-card, .edition, h1, .intro, .rise-hero-foot span, .rise-lens-controls')) return;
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
