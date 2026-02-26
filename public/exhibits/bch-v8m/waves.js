(function () {
  'use strict';

  const canvas = document.getElementById('field');
  const ctx = canvas.getContext('2d');
  const hint = document.getElementById('hint');
  const btnClear = document.getElementById('btn-clear');
  const colorToggle = document.getElementById('color-toggle');

  let W, H;
  let sources = [];
  let useColor = false;
  let imageData, pixels;
  let time = 0;
  let hintVisible = true;

  // Rendering at reduced resolution for performance
  const SCALE = 3;
  let rW, rH;

  function resize() {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    rW = Math.ceil(canvas.width / SCALE);
    rH = Math.ceil(canvas.height / SCALE);
    imageData = ctx.createImageData(rW, rH);
    pixels = imageData.data;
  }

  function addSource(x, y) {
    if (hintVisible) {
      hintVisible = false;
      hint.classList.add('hidden');
    }
    sources.push({
      x: x,
      y: y,
      birth: time,
      frequency: 0.04 + Math.random() * 0.03,
      amplitude: 1.0,
      phase: Math.random() * Math.PI * 2,
      decay: 0.9985 + Math.random() * 0.001
    });
  }

  function seedInitial() {
    const cx = W * 0.5;
    const cy = H * 0.5;
    const spread = Math.min(W, H) * 0.2;
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2 + Math.random() * 0.4;
      const r = spread * (0.5 + Math.random() * 0.5);
      addSource(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
    }
  }

  // Map wave amplitude to a color
  function monochromeColor(v) {
    // v is in [-1, 1], map to luminance
    const bright = Math.floor((v * 0.5 + 0.5) * 255);
    return [bright, bright, bright];
  }

  function chromaColor(v) {
    // Map [-1, 1] to a hue rotation through deep blues, teals, violets
    const t = v * 0.5 + 0.5; // [0, 1]
    const hue = 210 + t * 120; // 210 (blue) to 330 (violet)
    const sat = 0.5 + t * 0.3;
    const lum = 0.08 + Math.abs(v) * 0.35;
    return hslToRgb(hue / 360, sat, lum);
  }

  function hslToRgb(h, s, l) {
    let r, g, b;
    if (s === 0) {
      r = g = b = l;
    } else {
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hueToRgb(p, q, h + 1 / 3);
      g = hueToRgb(p, q, h);
      b = hueToRgb(p, q, h - 1 / 3);
    }
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }

  function hueToRgb(p, q, t) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }

  function render() {
    const cW = canvas.width;
    const cH = canvas.height;
    const numSources = sources.length;

    // Precompute source properties for the pixel loop
    const sx = new Float64Array(numSources);
    const sy = new Float64Array(numSources);
    const sFreq = new Float64Array(numSources);
    const sAmp = new Float64Array(numSources);
    const sPhase = new Float64Array(numSources);

    for (let i = 0; i < numSources; i++) {
      sx[i] = sources[i].x / W * cW / SCALE;
      sy[i] = sources[i].y / H * cH / SCALE;
      sFreq[i] = sources[i].frequency;
      sAmp[i] = sources[i].amplitude;
      sPhase[i] = sources[i].phase;
    }

    const colorFn = useColor ? chromaColor : monochromeColor;
    let idx = 0;

    for (let py = 0; py < rH; py++) {
      for (let px = 0; px < rW; px++) {
        let sum = 0;
        for (let i = 0; i < numSources; i++) {
          const dx = px - sx[i];
          const dy = py - sy[i];
          const dist = Math.sqrt(dx * dx + dy * dy);
          const wave = Math.sin(dist * sFreq[i] - time * 0.8 + sPhase[i]);
          // Attenuate with distance
          const atten = sAmp[i] / (1 + dist * 0.008);
          sum += wave * atten;
        }

        // Normalize loosely
        const norm = numSources > 0 ? sum / (numSources * 0.6) : 0;
        const clamped = Math.max(-1, Math.min(1, norm));

        const rgb = colorFn(clamped);
        pixels[idx] = rgb[0];
        pixels[idx + 1] = rgb[1];
        pixels[idx + 2] = rgb[2];
        pixels[idx + 3] = 255;
        idx += 4;
      }
    }

    // Draw the small image, then scale up
    ctx.putImageData(imageData, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    ctx.drawImage(canvas, 0, 0, rW, rH, 0, 0, cW, cH);
    ctx.restore();

    // Draw source points as subtle circles
    ctx.save();
    for (let i = 0; i < numSources; i++) {
      const screenX = sources[i].x / W * cW;
      const screenY = sources[i].y / H * cH;
      const alpha = Math.min(sources[i].amplitude * 0.6, 0.5);
      ctx.beginPath();
      ctx.arc(screenX, screenY, 3, 0, Math.PI * 2);
      ctx.fillStyle = useColor
        ? 'rgba(160, 180, 255, ' + alpha + ')'
        : 'rgba(255, 255, 255, ' + alpha + ')';
      ctx.fill();
    }
    ctx.restore();
  }

  function update() {
    time += 1;

    // Decay amplitudes and remove dead sources
    for (let i = sources.length - 1; i >= 0; i--) {
      sources[i].amplitude *= sources[i].decay;
      if (sources[i].amplitude < 0.01) {
        sources.splice(i, 1);
      }
    }
  }

  function loop() {
    update();
    render();
    requestAnimationFrame(loop);
  }

  // Event handlers
  canvas.addEventListener('click', function (e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width * W;
    const y = (e.clientY - rect.top) / rect.height * H;
    addSource(x, y);
  });

  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const x = (t.clientX - rect.left) / rect.width * W;
      const y = (t.clientY - rect.top) / rect.height * H;
      addSource(x, y);
    }
  }, { passive: false });

  btnClear.addEventListener('click', function (e) {
    e.stopPropagation();
    sources = [];
  });

  colorToggle.addEventListener('change', function () {
    useColor = colorToggle.checked;
  });

  window.addEventListener('resize', resize);

  // Init
  resize();
  seedInitial();
  loop();
})();
