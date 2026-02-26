(function () {
  'use strict';

  const fieldCanvas = document.getElementById('field');
  const traceCanvas = document.getElementById('trace');
  const fieldCtx = fieldCanvas.getContext('2d');
  const traceCtx = traceCanvas.getContext('2d');
  const hint = document.getElementById('hint');

  let W, H;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let sources = [];
  let time = 0;
  let clickCount = 0;

  // Resolution divider for the wave field computation
  const CELL = 3;

  // Color palette: deep ocean blues, teals, pale phosphorescence
  const palette = [
    { r: 40, g: 90, b: 180 },
    { r: 20, g: 160, b: 170 },
    { r: 100, g: 60, b: 200 },
    { r: 10, g: 200, b: 140 },
    { r: 180, g: 120, b: 220 },
  ];

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;

    fieldCanvas.width = W * dpr;
    fieldCanvas.height = H * dpr;
    fieldCanvas.style.width = W + 'px';
    fieldCanvas.style.height = H + 'px';
    fieldCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    traceCanvas.width = W * dpr;
    traceCanvas.height = H * dpr;
    traceCanvas.style.width = W + 'px';
    traceCanvas.style.height = H + 'px';
    traceCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function createSource(x, y) {
    const col = palette[Math.floor(Math.random() * palette.length)];
    return {
      x: x,
      y: y,
      born: time,
      frequency: 0.015 + Math.random() * 0.025,
      amplitude: 0.8 + Math.random() * 0.4,
      decay: 0.00015 + Math.random() * 0.0002,
      wavelength: 30 + Math.random() * 50,
      phase: Math.random() * Math.PI * 2,
      color: col,
      alive: true,
    };
  }

  function seedInitialSources() {
    const cx = W / 2;
    const cy = H / 2;
    const spread = Math.min(W, H) * 0.25;

    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2 + Math.random() * 0.4;
      const r = spread * (0.5 + Math.random() * 0.5);
      sources.push(createSource(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r));
    }
  }

  function waveAt(x, y, src, t) {
    const dx = x - src.x;
    const dy = y - src.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const age = t - src.born;
    const envelope = src.amplitude * Math.exp(-src.decay * age * age);

    if (envelope < 0.005) {
      src.alive = false;
      return 0;
    }

    // Expanding ring: only contribute once the wavefront has passed
    const frontDist = age * 1.2;
    if (dist > frontDist) return 0;

    // Spatial wave with temporal oscillation
    const spatial = Math.sin((dist / src.wavelength) * Math.PI * 2 - t * src.frequency * Math.PI * 2 + src.phase);

    // Soft falloff near the wavefront edge
    const edgeFade = Math.min(1, (frontDist - dist) / 40);

    // Distance attenuation (gentle)
    const distAtten = 1 / (1 + dist * 0.003);

    return spatial * envelope * edgeFade * distAtten;
  }

  function colorFromValue(val, sources, x, y, t) {
    // Blend colors from contributing sources weighted by their individual wave magnitude
    let rSum = 0, gSum = 0, bSum = 0, wSum = 0;

    for (let i = 0; i < sources.length; i++) {
      const src = sources[i];
      if (!src.alive) continue;
      const w = Math.abs(waveAt(x, y, src, t));
      if (w > 0.001) {
        rSum += src.color.r * w;
        gSum += src.color.g * w;
        bSum += src.color.b * w;
        wSum += w;
      }
    }

    if (wSum < 0.001) return null;

    const r = rSum / wSum;
    const g = gSum / wSum;
    const b = bSum / wSum;

    // Map total amplitude to brightness
    const brightness = Math.min(1, Math.abs(val) * 1.8);
    const sign = val >= 0 ? 1 : 0.3;

    return {
      r: Math.floor(r * brightness * sign),
      g: Math.floor(g * brightness * sign),
      b: Math.floor(b * brightness * sign),
      a: Math.min(255, Math.floor(brightness * 220)),
    };
  }

  function renderField() {
    const cols = Math.ceil(W / CELL);
    const rows = Math.ceil(H / CELL);
    const imgData = fieldCtx.createImageData(cols, rows);
    const data = imgData.data;

    const liveSources = sources.filter(s => s.alive);

    for (let row = 0; row < rows; row++) {
      const py = row * CELL + CELL / 2;
      for (let col = 0; col < cols; col++) {
        const px = col * CELL + CELL / 2;

        let totalVal = 0;
        for (let i = 0; i < liveSources.length; i++) {
          totalVal += waveAt(px, py, liveSources[i], time);
        }

        const idx = (row * cols + col) * 4;
        const c = colorFromValue(totalVal, liveSources, px, py, time);

        if (c) {
          data[idx] = c.r;
          data[idx + 1] = c.g;
          data[idx + 2] = c.b;
          data[idx + 3] = c.a;
        } else {
          data[idx + 3] = 0;
        }
      }
    }

    // Draw at low res then scale up
    const offscreen = document.createElement('canvas');
    offscreen.width = cols;
    offscreen.height = rows;
    const offCtx = offscreen.getContext('2d');
    offCtx.putImageData(imgData, 0, 0);

    fieldCtx.clearRect(0, 0, W, H);
    fieldCtx.imageSmoothingEnabled = true;
    fieldCtx.imageSmoothingQuality = 'high';
    fieldCtx.drawImage(offscreen, 0, 0, W, H);
  }

  function renderTrace() {
    // Slowly accumulate a faded echo of the wave field onto the trace canvas
    traceCtx.globalAlpha = 0.008;
    traceCtx.drawImage(fieldCanvas, 0, 0, W, H);
    traceCtx.globalAlpha = 1.0;

    // Very slow fade to black so traces eventually disappear
    traceCtx.fillStyle = 'rgba(10, 10, 18, 0.003)';
    traceCtx.fillRect(0, 0, W, H);
  }

  function drawSourceMarkers() {
    for (let i = 0; i < sources.length; i++) {
      const src = sources[i];
      if (!src.alive) continue;
      const age = time - src.born;
      const envelope = src.amplitude * Math.exp(-src.decay * age * age);
      if (envelope < 0.01) continue;

      const pulse = 0.5 + 0.5 * Math.sin(time * src.frequency * Math.PI * 4);
      const radius = 2 + pulse * 2;
      const alpha = Math.min(0.6, envelope * 0.8);

      fieldCtx.beginPath();
      fieldCtx.arc(src.x, src.y, radius, 0, Math.PI * 2);
      fieldCtx.fillStyle = `rgba(${src.color.r}, ${src.color.g}, ${src.color.b}, ${alpha})`;
      fieldCtx.fill();

      // Outer glow ring
      fieldCtx.beginPath();
      fieldCtx.arc(src.x, src.y, radius + 4 + pulse * 3, 0, Math.PI * 2);
      fieldCtx.strokeStyle = `rgba(${src.color.r}, ${src.color.g}, ${src.color.b}, ${alpha * 0.3})`;
      fieldCtx.lineWidth = 0.5;
      fieldCtx.stroke();
    }
  }

  function pruneDeadSources() {
    sources = sources.filter(s => s.alive);
  }

  function autoSpawn() {
    // Occasionally spawn a source at a random location to keep the field alive
    if (sources.filter(s => s.alive).length < 2 && Math.random() < 0.01) {
      const margin = 80;
      sources.push(createSource(
        margin + Math.random() * (W - margin * 2),
        margin + Math.random() * (H - margin * 2)
      ));
    }
  }

  let lastFrame = 0;
  function loop(ts) {
    if (!lastFrame) lastFrame = ts;
    const dt = Math.min(ts - lastFrame, 50);
    lastFrame = ts;
    time += dt * 0.06;

    renderField();
    renderTrace();
    drawSourceMarkers();
    autoSpawn();

    if (time % 300 < 1) pruneDeadSources();

    requestAnimationFrame(loop);
  }

  function onPointerDown(e) {
    const rect = fieldCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    sources.push(createSource(x, y));

    clickCount++;
    if (clickCount === 1 && hint) {
      hint.classList.add('hidden');
    }
  }

  window.addEventListener('resize', resize);
  fieldCanvas.addEventListener('pointerdown', onPointerDown);

  // Prevent touch scrolling
  fieldCanvas.addEventListener('touchstart', function (e) { e.preventDefault(); }, { passive: false });

  resize();
  seedInitialSources();
  requestAnimationFrame(loop);
})();
