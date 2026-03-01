(function () {
  'use strict';

  const canvas = document.getElementById('wave-canvas');
  const ctx = canvas.getContext('2d');
  const hintEl = document.getElementById('hint');
  const countEl = document.getElementById('source-count');

  let width, height;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

  // Simulation parameters
  const WAVE_SPEED = 120;       // pixels per second
  const WAVELENGTH = 28;        // pixels between wave crests
  const DAMPING = 0.35;         // amplitude decay per second
  const MAX_SOURCES = 40;
  const MEMORY_DECAY = 0.993;   // per-frame memory fade
  const SAMPLE_STEP = 3;        // render every Nth pixel for performance

  let sources = [];
  let memoryBuffer = null;
  let memoryWidth = 0;
  let memoryHeight = 0;
  let lastTime = 0;
  let interactionCount = 0;
  let hintVisible = true;

  // Color palette for interference mapping
  // Maps amplitude to color. Negative = cool tones, positive = warm tones
  function amplitudeToColor(amp, memory) {
    const a = Math.tanh(amp * 1.5);
    const m = Math.min(memory * 2.5, 1);

    let r, g, b;

    if (a >= 0) {
      // Constructive: warm amber to white
      r = 30 + a * 180 + m * 40;
      g = 25 + a * 80 + m * 60;
      b = 40 + a * 20 + m * 90;
    } else {
      // Destructive: deep blue to violet
      const na = -a;
      r = 15 + na * 40 + m * 30;
      g = 15 + na * 25 + m * 20;
      b = 35 + na * 140 + m * 70;
    }

    // Memory adds a luminous bloom
    r = Math.min(255, r + memory * 15);
    g = Math.min(255, g + memory * 20);
    b = Math.min(255, b + memory * 25);

    return [r | 0, g | 0, b | 0];
  }

  function resize() {
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * pixelRatio;
    canvas.height = height * pixelRatio;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    // Rebuild memory buffer at render resolution
    const newMW = Math.ceil(width / SAMPLE_STEP);
    const newMH = Math.ceil(height / SAMPLE_STEP);

    if (memoryBuffer && newMW === memoryWidth && newMH === memoryHeight) return;

    const newBuffer = new Float32Array(newMW * newMH);
    if (memoryBuffer) {
      // Copy old memory into resized buffer as best we can
      const copyW = Math.min(memoryWidth, newMW);
      const copyH = Math.min(memoryHeight, newMH);
      for (let y = 0; y < copyH; y++) {
        for (let x = 0; x < copyW; x++) {
          newBuffer[y * newMW + x] = memoryBuffer[y * memoryWidth + x];
        }
      }
    }
    memoryBuffer = newBuffer;
    memoryWidth = newMW;
    memoryHeight = newMH;
  }

  function addSource(x, y) {
    if (sources.length >= MAX_SOURCES) {
      sources.shift();
    }
    sources.push({
      x: x,
      y: y,
      birthTime: performance.now() / 1000,
      amplitude: 1.0,
      phase: Math.random() * Math.PI * 2
    });

    interactionCount++;
    if (countEl) {
      countEl.textContent = sources.length + ' source' + (sources.length !== 1 ? 's' : '');
    }

    if (hintVisible && interactionCount >= 2) {
      hintVisible = false;
      if (hintEl) hintEl.classList.add('fade-out');
    }
  }

  function computeAmplitude(px, py, time) {
    let totalAmp = 0;
    const k = (2 * Math.PI) / WAVELENGTH;
    const omega = WAVE_SPEED * k;

    for (let i = 0; i < sources.length; i++) {
      const s = sources[i];
      const dx = px - s.x;
      const dy = py - s.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const age = time - s.birthTime;

      if (age <= 0) continue;

      // Wave front hasn't reached this point yet
      const frontDist = age * WAVE_SPEED;
      if (dist > frontDist) continue;

      // Amplitude decays with distance (1/sqrt(r)) and time
      const distDecay = dist > 1 ? 1 / Math.sqrt(dist) : 1;
      const timeDecay = Math.exp(-DAMPING * age);
      const amp = s.amplitude * distDecay * timeDecay;

      totalAmp += amp * Math.sin(k * dist - omega * age + s.phase);
    }

    return totalAmp;
  }

  function pruneDeadSources(time) {
    // Remove sources whose contribution is negligible
    sources = sources.filter(function (s) {
      const age = time - s.birthTime;
      return Math.exp(-DAMPING * age) > 0.005;
    });
  }

  function render(timestamp) {
    requestAnimationFrame(render);

    const time = timestamp / 1000;
    const dt = lastTime ? (time - lastTime) : 0.016;
    lastTime = time;

    if (sources.length === 0 && !memoryHasContent()) {
      // Nothing to draw, just clear
      ctx.fillStyle = '#0a0a12';
      ctx.fillRect(0, 0, width, height);
      drawIdleAnimation(time);
      return;
    }

    pruneDeadSources(time);

    // Update count display after pruning
    if (countEl) {
      countEl.textContent = sources.length + ' source' + (sources.length !== 1 ? 's' : '');
    }

    // Create image data for direct pixel manipulation
    const imgData = ctx.createImageData(width, height);
    const pixels = imgData.data;

    // Compute wave field at sample resolution, write to full-res pixels
    for (let sy = 0; sy < memoryHeight; sy++) {
      const py = sy * SAMPLE_STEP;
      for (let sx = 0; sx < memoryWidth; sx++) {
        const px = sx * SAMPLE_STEP;
        const mi = sy * memoryWidth + sx;

        const amp = computeAmplitude(px, py, time);

        // Accumulate into memory
        memoryBuffer[mi] = memoryBuffer[mi] * MEMORY_DECAY + Math.abs(amp) * 0.08;

        const [r, g, b] = amplitudeToColor(amp, memoryBuffer[mi]);

        // Fill the SAMPLE_STEP x SAMPLE_STEP block
        for (let dy = 0; dy < SAMPLE_STEP && py + dy < height; dy++) {
          for (let dx = 0; dx < SAMPLE_STEP && px + dx < width; dx++) {
            const pi = ((py + dy) * width + (px + dx)) * 4;
            pixels[pi] = r;
            pixels[pi + 1] = g;
            pixels[pi + 2] = b;
            pixels[pi + 3] = 255;
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);

    // Draw source markers
    for (let i = 0; i < sources.length; i++) {
      const s = sources[i];
      const age = time - s.birthTime;
      const alpha = Math.max(0, Math.exp(-DAMPING * age) * 0.6);
      const radius = 2 + age * 0.5;

      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.min(radius, 5), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(200, 210, 220, ' + alpha.toFixed(3) + ')';
      ctx.fill();
    }
  }

  function memoryHasContent() {
    if (!memoryBuffer) return false;
    for (let i = 0; i < memoryBuffer.length; i += 100) {
      if (memoryBuffer[i] > 0.01) return true;
    }
    return false;
  }

  // Subtle idle animation: a single slow breathing circle
  function drawIdleAnimation(time) {
    const cx = width / 2;
    const cy = height / 2;
    const breathe = Math.sin(time * 0.4) * 0.3 + 0.5;
    const radius = 40 + breathe * 20;
    const alpha = 0.03 + breathe * 0.02;

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(100, 130, 170, ' + alpha.toFixed(3) + ')';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Second ring, offset phase
    const breathe2 = Math.sin(time * 0.4 + 1.5) * 0.3 + 0.5;
    const radius2 = 60 + breathe2 * 15;
    const alpha2 = 0.02 + breathe2 * 0.015;

    ctx.beginPath();
    ctx.arc(cx, cy, radius2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(100, 130, 170, ' + alpha2.toFixed(3) + ')';
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }

  // Input handling
  function handleInput(x, y) {
    addSource(x, y);
  }

  canvas.addEventListener('click', function (e) {
    handleInput(e.clientX, e.clientY);
  });

  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      handleInput(e.changedTouches[i].clientX, e.changedTouches[i].clientY);
    }
  }, { passive: false });

  // Drag to paint sources
  let dragging = false;
  let lastDragX = 0, lastDragY = 0;

  canvas.addEventListener('mousedown', function (e) {
    dragging = true;
    lastDragX = e.clientX;
    lastDragY = e.clientY;
  });

  canvas.addEventListener('mousemove', function (e) {
    if (!dragging) return;
    const dx = e.clientX - lastDragX;
    const dy = e.clientY - lastDragY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > 30) {
      handleInput(e.clientX, e.clientY);
      lastDragX = e.clientX;
      lastDragY = e.clientY;
    }
  });

  canvas.addEventListener('mouseup', function () {
    dragging = false;
  });

  canvas.addEventListener('mouseleave', function () {
    dragging = false;
  });

  // Keyboard: space to clear
  document.addEventListener('keydown', function (e) {
    if (e.code === 'Space') {
      e.preventDefault();
      sources = [];
      if (memoryBuffer) memoryBuffer.fill(0);
      if (countEl) countEl.textContent = '0 sources';
    }
  });

  // Init
  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(render);
})();
