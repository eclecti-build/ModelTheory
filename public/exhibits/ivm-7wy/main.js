(function () {
  'use strict';

  const canvas = document.getElementById('field');
  const ctx = canvas.getContext('2d');
  const hint = document.getElementById('hint');
  const countEl = document.getElementById('count');

  let W, H;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  const FIELD_SCALE = 3;
  let fieldW, fieldH;
  let imageData;

  const sources = [];
  let time = 0;
  let memoryCount = 0;
  let hintDismissed = false;

  let memoryField = null;
  const MEMORY_DECAY = 0.9985;
  const MEMORY_ACCUMULATION = 0.08;

  function hslToRgb(h, s, l) {
    h = h / 360;
    let r, g, b;
    if (s === 0) {
      r = g = b = l;
    } else {
      const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1/6) return p + (q - p) * 6 * t;
        if (t < 1/2) return q;
        if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
        return p;
      };
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1/3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1/3);
    }
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * pixelRatio;
    canvas.height = H * pixelRatio;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';

    const newFieldW = Math.ceil(W * pixelRatio / FIELD_SCALE);
    const newFieldH = Math.ceil(H * pixelRatio / FIELD_SCALE);

    const oldMemory = memoryField;
    const oldFW = fieldW;
    const oldFH = fieldH;
    memoryField = new Float32Array(newFieldW * newFieldH);

    if (oldMemory && oldFW && oldFH) {
      for (let y = 0; y < newFieldH; y++) {
        for (let x = 0; x < newFieldW; x++) {
          const ox = Math.min(x, oldFW - 1);
          const oy = Math.min(y, oldFH - 1);
          memoryField[y * newFieldW + x] = oldMemory[oy * oldFW + ox];
        }
      }
    }

    fieldW = newFieldW;
    fieldH = newFieldH;
    imageData = ctx.createImageData(fieldW, fieldH);
  }

  function addSource(x, y) {
    const nx = x / W;
    const ny = y / H;

    sources.push({
      x: nx,
      y: ny,
      birth: time,
      frequency: 0.015 + Math.random() * 0.025,
      amplitude: 0.6 + Math.random() * 0.4,
      phase: Math.random() * Math.PI * 2,
      decay: 0.0003 + Math.random() * 0.0004
    });

    memoryCount++;
    countEl.textContent = memoryCount;

    if (!hintDismissed) {
      hintDismissed = true;
      hint.classList.add('hidden');
    }
  }

  function sampleWaves(fx, fy) {
    const nx = fx / fieldW;
    const ny = fy / fieldH;
    let val = 0;

    for (let i = sources.length - 1; i >= 0; i--) {
      const s = sources[i];
      const age = time - s.birth;
      const envelope = s.amplitude * Math.exp(-s.decay * age);

      if (envelope < 0.001) {
        sources.splice(i, 1);
        continue;
      }

      const dx = nx - s.x;
      const dy = ny - s.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      const waveRadius = age * 0.0008;
      const radialDist = Math.abs(dist - waveRadius);
      const sharpness = 1.0 / (1.0 + radialDist * 60);

      val += envelope * sharpness * Math.sin(
        dist * 120 * s.frequency - age * 0.05 + s.phase
      );
    }

    return val;
  }

  function ambientPulse() {
    if (sources.length < 40) {
      sources.push({
        x: Math.random(),
        y: Math.random(),
        birth: time,
        frequency: 0.008 + Math.random() * 0.012,
        amplitude: 0.15 + Math.random() * 0.15,
        phase: Math.random() * Math.PI * 2,
        decay: 0.0006 + Math.random() * 0.0008
      });
    }
    setTimeout(ambientPulse, 3000 + Math.random() * 5000);
  }

  let _tempCanvas = null;
  function getTempCanvas() {
    if (!_tempCanvas) {
      _tempCanvas = document.createElement('canvas');
    }
    return _tempCanvas;
  }

  function render() {
    time++;

    const baseHue = (time * 0.02) % 360;
    const data = imageData.data;

    for (let fy = 0; fy < fieldH; fy++) {
      for (let fx = 0; fx < fieldW; fx++) {
        const idx = fy * fieldW + fx;
        const wave = sampleWaves(fx, fy);

        memoryField[idx] = memoryField[idx] * MEMORY_DECAY + wave * MEMORY_ACCUMULATION;
        const mem = memoryField[idx];
        const combined = wave * 0.5 + mem * 2.0;
        const absVal = Math.abs(combined);
        const sign = combined >= 0 ? 1 : -1;

        const hue = (baseHue + sign * absVal * 40 + mem * 80 + 200) % 360;
        const sat = 0.5 + Math.min(absVal * 0.4, 0.4);
        const lit = 0.02 + absVal * 0.15 + Math.abs(mem) * 0.2;

        const [r, g, b] = hslToRgb(
          ((hue % 360) + 360) % 360,
          Math.min(sat, 1),
          Math.min(lit, 0.6)
        );

        const pi = idx * 4;
        data[pi]     = r;
        data[pi + 1] = g;
        data[pi + 2] = b;
        data[pi + 3] = 255;
      }
    }

    const tc = getTempCanvas();
    tc.width = fieldW;
    tc.height = fieldH;
    tc.getContext('2d').putImageData(imageData, 0, 0);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tc, 0, 0, fieldW, fieldH, 0, 0, canvas.width, canvas.height);

    requestAnimationFrame(render);
  }

  // Input: mouse
  let dragging = false;

  canvas.addEventListener('mousedown', function (e) {
    dragging = true;
    addSource(e.clientX, e.clientY);
  });

  canvas.addEventListener('mousemove', function (e) {
    if (dragging) {
      addSource(e.clientX, e.clientY);
    }
  });

  canvas.addEventListener('mouseup', function () {
    dragging = false;
  });

  // Input: touch
  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    for (let i = 0; i < e.touches.length; i++) {
      addSource(e.touches[i].clientX, e.touches[i].clientY);
    }
    if (!hintDismissed) {
      hintDismissed = true;
      hint.classList.add('hidden');
    }
  }, { passive: false });

  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    for (let i = 0; i < e.touches.length; i++) {
      addSource(e.touches[i].clientX, e.touches[i].clientY);
    }
  }, { passive: false });

  window.addEventListener('resize', resize);

  resize();
  ambientPulse();
  requestAnimationFrame(render);
})();
