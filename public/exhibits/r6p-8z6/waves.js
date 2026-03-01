(function () {
  'use strict';

  const canvas = document.getElementById('wave-canvas');
  const ctx = canvas.getContext('2d');
  const hint = document.getElementById('hint');

  // Wave sources placed by the user
  const sources = [];
  const MAX_SOURCES = 40;
  const DECAY_TIME = 12; // seconds before a source fully fades

  // Simulation resolution (lower = faster, we upscale to canvas)
  let simW = 0;
  let simH = 0;
  const SIM_SCALE = 3; // each sim pixel covers SIM_SCALE canvas pixels

  let imageData = null;
  let pixels = null;

  let startTime = performance.now() / 1000;
  let hintDismissed = false;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);

    simW = Math.ceil(canvas.width / SIM_SCALE);
    simH = Math.ceil(canvas.height / SIM_SCALE);

    imageData = ctx.createImageData(simW, simH);
    pixels = imageData.data;
  }

  window.addEventListener('resize', resize);
  resize();

  // Color palette: deep ocean to bright caustic
  // We precompute a 512-entry lookup for speed
  const PALETTE_SIZE = 512;
  const paletteR = new Uint8Array(PALETTE_SIZE);
  const paletteG = new Uint8Array(PALETTE_SIZE);
  const paletteB = new Uint8Array(PALETTE_SIZE);

  function buildPalette() {
    for (let i = 0; i < PALETTE_SIZE; i++) {
      const t = i / (PALETTE_SIZE - 1); // 0..1

      // Deep background: very dark blue
      // Troughs: dark teal
      // Peaks: bright cyan-white
      // Strong peaks: warm white

      const r = Math.floor(
        10 + 20 * t + 180 * Math.pow(t, 3.5) + 45 * Math.pow(t, 8)
      );
      const g = Math.floor(
        12 + 60 * t + 120 * Math.pow(t, 2.2) + 63 * Math.pow(t, 6)
      );
      const b = Math.floor(
        20 + 100 * t + 80 * Math.pow(t, 1.8) + 55 * Math.pow(t, 5)
      );

      paletteR[i] = Math.min(255, r);
      paletteG[i] = Math.min(255, g);
      paletteB[i] = Math.min(255, b);
    }
  }

  buildPalette();

  // Add a wave source
  function addSource(nx, ny) {
    if (!hintDismissed) {
      hintDismissed = true;
      hint.classList.add('hidden');
    }

    const now = performance.now() / 1000 - startTime;

    if (sources.length >= MAX_SOURCES) {
      // Replace the oldest
      let oldest = 0;
      for (let i = 1; i < sources.length; i++) {
        if (sources[i].birth < sources[oldest].birth) oldest = i;
      }
      sources[oldest] = { x: nx, y: ny, birth: now };
    } else {
      sources.push({ x: nx, y: ny, birth: now });
    }
  }

  // Input handling
  function handlePointer(e) {
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    addSource(nx, ny);
  }

  canvas.addEventListener('pointerdown', function (e) {
    handlePointer(e);
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', function (e) {
    if (e.buttons > 0) {
      // Only drop stones at intervals while dragging
      const now = performance.now();
      if (!this._lastDrop || now - this._lastDrop > 120) {
        this._lastDrop = now;
        handlePointer(e);
      }
    }
  });

  // Seed a few initial sources so the canvas isn't empty
  function seedInitial() {
    const now = performance.now() / 1000 - startTime;
    // Place 3 gentle sources
    sources.push({ x: 0.3, y: 0.4, birth: now - 2 });
    sources.push({ x: 0.7, y: 0.6, birth: now - 1.2 });
    sources.push({ x: 0.5, y: 0.25, birth: now - 0.5 });
  }

  seedInitial();

  // Main render loop
  function render() {
    const now = performance.now() / 1000 - startTime;
    const w = simW;
    const h = simH;
    const buf = pixels;

    // Precompute source data for this frame
    const numSources = sources.length;
    const sx = new Float32Array(numSources);
    const sy = new Float32Array(numSources);
    const sage = new Float32Array(numSources);
    const salive = new Uint8Array(numSources);

    let aliveCount = 0;
    for (let i = 0; i < numSources; i++) {
      const s = sources[i];
      const age = now - s.birth;
      sx[i] = s.x * w;
      sy[i] = s.y * h;
      sage[i] = age;
      salive[i] = age < DECAY_TIME ? 1 : 0;
      if (salive[i]) aliveCount++;
    }

    // Wave parameters
    const frequency = 0.55; // spatial frequency
    const speed = 48; // pixels per second in sim space
    const TWO_PI = Math.PI * 2;

    let idx = 0;
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        let amplitude = 0;

        for (let i = 0; i < numSources; i++) {
          if (!salive[i]) continue;

          const dx = px - sx[i];
          const dy = py - sy[i];
          const dist = Math.sqrt(dx * dx + dy * dy);

          const age = sage[i];
          const wavefront = age * speed;

          // Only render waves that have reached this point
          if (dist > wavefront) continue;

          // How long ago the wavefront passed this pixel
          const timeSinceArrival = age - dist / speed;

          // Envelope: smooth fade-in at the wavefront, decay over time
          const attack = 1 - Math.exp(-timeSinceArrival * 4);
          const decay = Math.exp(-timeSinceArrival * 0.35);
          const sourceDecay = 1 - (age / DECAY_TIME);
          const envelope = attack * decay * sourceDecay;

          // The wave itself
          const phase = dist * frequency - age * speed * frequency * 0.3;
          amplitude += Math.sin(TWO_PI * phase) * envelope;
        }

        // Map amplitude to palette index
        // amplitude typically ranges roughly -2..2 with multiple sources
        // Normalize to 0..1 using a soft sigmoid-like mapping
        const normalized = 0.5 + 0.4 * Math.tanh(amplitude * 0.7);

        // Add a subtle base pattern so empty areas aren't totally flat
        const baseFlicker = 0.02 * Math.sin(px * 0.04 + now * 0.3) *
                            Math.sin(py * 0.03 + now * 0.2);
        const value = Math.max(0, Math.min(1, normalized + baseFlicker));

        const palIdx = Math.floor(value * (PALETTE_SIZE - 1));

        buf[idx]     = paletteR[palIdx];
        buf[idx + 1] = paletteG[palIdx];
        buf[idx + 2] = paletteB[palIdx];
        buf[idx + 3] = 255;

        idx += 4;
      }
    }

    // Draw the small image scaled up to canvas
    ctx.putImageData(imageData, 0, 0);

    // Scale the sim-resolution image to fill the canvas
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, 0, 0, simW, simH, 0, 0, canvas.width, canvas.height);

    // Prune dead sources
    for (let i = sources.length - 1; i >= 0; i--) {
      if (now - sources[i].birth > DECAY_TIME + 2) {
        sources.splice(i, 1);
      }
    }

    // Auto-drop ambient sources occasionally when idle
    if (aliveCount < 2 && Math.random() < 0.008) {
      addSource(0.15 + Math.random() * 0.7, 0.15 + Math.random() * 0.7);
    }

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();
