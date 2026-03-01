(() => {
  "use strict";

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const now = () => performance.now();

  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("c"));
  const statsEl = document.getElementById("stats");
  const btnSound = /** @type {HTMLButtonElement} */ (document.getElementById("sound"));
  const btnClear = /** @type {HTMLButtonElement} */ (document.getElementById("clear"));
  const btnPause = /** @type {HTMLButtonElement} */ (document.getElementById("pause"));
  const sDiff = /** @type {HTMLInputElement} */ (document.getElementById("diff"));
  const sPersist = /** @type {HTMLInputElement} */ (document.getElementById("persist"));
  const sInk = /** @type {HTMLInputElement} */ (document.getElementById("ink"));

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const bufferCanvas = document.createElement("canvas");
  const bctx = bufferCanvas.getContext("2d", { alpha: false });
  if (!bctx) return;

  let dpr = 1;
  let simW = 0;
  let simH = 0;
  let fieldA = new Float32Array(1);
  let fieldB = new Float32Array(1);
  let source = new Float32Array(1);
  let pixels = new Uint8ClampedArray(4);
  let imageData = new ImageData(pixels, 1, 1);

  const seeds = [];
  let brushSize = 2;
  let paused = false;

  const state = {
    diffusion: 0.15,
    persistence: 0.965,
    ink: 0.9,
  };

  function readSliders() {
    state.diffusion = lerp(0.04, 0.28, Number(sDiff.value) / 100);
    state.persistence = lerp(0.92, 0.992, Number(sPersist.value) / 100);
    state.ink = lerp(0.35, 1.35, Number(sInk.value) / 100);
  }

  readSliders();
  sDiff.addEventListener("input", readSliders);
  sPersist.addEventListener("input", readSliders);
  sInk.addEventListener("input", readSliders);

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = clamp(Math.round(window.devicePixelRatio || 1), 1, 2);

    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width === w && canvas.height === h) return;
    canvas.width = w;
    canvas.height = h;

    const targetCells = clamp(Math.floor(Math.min(w, h) / 3), 150, 260);
    const aspect = w / h;
    simH = targetCells;
    simW = Math.floor(simH * aspect);
    simW = clamp(simW, 180, 360);
    simH = clamp(Math.floor(simW / aspect), 150, 300);

    const n = simW * simH;
    fieldA = new Float32Array(n);
    fieldB = new Float32Array(n);
    source = new Float32Array(n);
    pixels = new Uint8ClampedArray(n * 4);
    imageData = new ImageData(pixels, simW, simH);

    bufferCanvas.width = simW;
    bufferCanvas.height = simH;
  }

  new ResizeObserver(resize).observe(canvas);
  window.addEventListener("resize", resize, { passive: true });
  resize();

  function idx(x, y) {
    return y * simW + x;
  }

  function splatSeed(sx, sy, amp, radius, swirl) {
    const r = Math.max(2, Math.floor(radius));
    const r2 = r * r;
    const x0 = clamp(Math.floor(sx - r), 1, simW - 2);
    const x1 = clamp(Math.floor(sx + r), 1, simW - 2);
    const y0 = clamp(Math.floor(sy - r), 1, simH - 2);
    const y1 = clamp(Math.floor(sy + r), 1, simH - 2);
    for (let y = y0; y <= y1; y++) {
      const dy = y - sy;
      const row = y * simW;
      for (let x = x0; x <= x1; x++) {
        const dx = x - sx;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const fall = 1 - d2 / r2;
        let v = amp * fall * fall;
        if (swirl) {
          const ang = Math.atan2(dy, dx);
          v *= 0.6 + 0.4 * Math.sin(ang * 3 + (sx + sy) * 0.02);
        }
        source[row + x] += v;
      }
    }
  }

  function addRule(px, py, opt = {}) {
    if (simW <= 0 || simH <= 0) return;
    const x = clamp(px, 0, simW - 1);
    const y = clamp(py, 0, simH - 1);

    const polarity = opt.polarity ?? 1;
    const swirl = !!opt.swirl;
    const strength = (opt.strength ?? 1) * polarity;
    const radius = opt.radius ?? (brushSize === 1 ? 8 : brushSize === 2 ? 13 : 20);

    seeds.push({
      x,
      y,
      strength,
      radius,
      swirl,
      born: now(),
    });

    if (seeds.length > 120) seeds.splice(0, seeds.length - 120);
    audio.ping(x / simW, y / simH, strength);
  }

  function resetSim() {
    fieldA.fill(0);
    fieldB.fill(0);
    source.fill(0);
    seeds.length = 0;
  }

  btnClear.addEventListener("click", () => {
    resetSim();
  });

  btnPause.addEventListener("click", () => {
    paused = !paused;
    btnPause.textContent = paused ? "Resume" : "Pause";
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      paused = !paused;
      btnPause.textContent = paused ? "Resume" : "Pause";
      return;
    }
    if (e.key === "r" || e.key === "R") {
      resetSim();
      return;
    }
    if (e.key === "1") brushSize = 1;
    if (e.key === "2") brushSize = 2;
    if (e.key === "3") brushSize = 3;
  });

  const pointer = {
    down: false,
    id: -1,
    lastX: 0,
    lastY: 0,
    t: 0,
  };

  function toSimCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * simW;
    const y = ((clientY - rect.top) / rect.height) * simH;
    return { x, y };
  }

  function plantFromEvent(e) {
    const { x, y } = toSimCoords(e.clientX, e.clientY);
    const polarity = e.shiftKey ? -1 : 1;
    const swirl = e.altKey;
    addRule(x, y, { polarity, swirl, strength: state.ink });
  }

  canvas.addEventListener("pointerdown", (e) => {
    pointer.down = true;
    pointer.id = e.pointerId;
    pointer.t = now();
    canvas.setPointerCapture(e.pointerId);
    const p = toSimCoords(e.clientX, e.clientY);
    pointer.lastX = p.x;
    pointer.lastY = p.y;
    plantFromEvent(e);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!pointer.down || e.pointerId !== pointer.id) return;
    const { x, y } = toSimCoords(e.clientX, e.clientY);
    const dx = x - pointer.lastX;
    const dy = y - pointer.lastY;
    const dist = Math.hypot(dx, dy);
    pointer.lastX = x;
    pointer.lastY = y;
    if (dist < 2.2) return;

    const polarity = e.shiftKey ? -1 : 1;
    const swirl = e.altKey;
    addRule(x, y, { polarity, swirl, strength: state.ink * 0.85 });
  });

  function endPointer(e) {
    if (e.pointerId !== pointer.id) return;
    pointer.down = false;
    pointer.id = -1;
  }

  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);

  const audio = (() => {
    const supported = !!(window.AudioContext || window.webkitAudioContext);
    if (!supported) {
      btnSound.disabled = true;
      btnSound.textContent = "Sound unavailable";
      return { enabled: false, ping: () => {} };
    }

    /** @type {AudioContext | null} */
    let ac = null;
    /** @type {GainNode | null} */
    let master = null;
    let enabled = false;

    function ensure() {
      if (ac) return ac;
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain();
      master.gain.value = 0.28;
      master.connect(ac.destination);
      return ac;
    }

    function setEnabled(on) {
      enabled = on;
      btnSound.textContent = enabled ? "Mute" : "Enable sound";
      if (!enabled) return;
      const a = ensure();
      if (a.state === "suspended") a.resume().catch(() => {});
    }

    btnSound.addEventListener("click", () => setEnabled(!enabled));

    const scale = [0, 3, 5, 7, 10];
    function ping(nx, ny, strength) {
      if (!enabled) return;
      const a = ensure();
      if (!master) return;
      const t = a.currentTime;
      const base = 110 + nx * 440;
      const deg = scale[Math.floor(clamp(ny, 0, 0.999) * scale.length)];
      const f = base * Math.pow(2, deg / 12);

      const o = a.createOscillator();
      const g = a.createGain();
      o.type = strength < 0 ? "square" : "sine";

      const mag = clamp(Math.abs(strength), 0.15, 1.6);
      const attack = 0.004;
      const rel = 0.18 + 0.1 * (1 - nx);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.10 * mag, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + rel);

      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * (strength < 0 ? 0.86 : 1.14), t + 0.06);

      o.connect(g);
      g.connect(master);
      o.start(t);
      o.stop(t + rel + 0.02);
    }

    return { get enabled() { return enabled; }, ping };
  })();

  function updateSources(tms) {
    source.fill(0);
    const t = tms * 0.001;
    const keep = [];
    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      const age = (tms - s.born) * 0.001;
      const life = 14;
      if (age > life) continue;
      const breath = 0.85 + 0.25 * Math.sin(t * 2.2 + (s.x + s.y) * 0.02);
      const fade = Math.pow(1 - age / life, 1.35);
      const amp = s.strength * breath * fade;
      splatSeed(s.x, s.y, amp, s.radius, s.swirl);
      keep.push(s);
    }
    seeds.length = 0;
    for (let i = 0; i < keep.length; i++) seeds.push(keep[i]);
  }

  function step() {
    const n = simW * simH;
    const a = fieldA;
    const b = fieldB;
    const d = state.diffusion;
    const p = state.persistence;

    for (let y = 1; y < simH - 1; y++) {
      const row = y * simW;
      const rowUp = (y - 1) * simW;
      const rowDn = (y + 1) * simW;
      for (let x = 1; x < simW - 1; x++) {
        const i = row + x;
        const c = a[i];
        const lap = a[i - 1] + a[i + 1] + a[rowUp + x] + a[rowDn + x] - 4 * c;
        const injected = source[i];
        let v = (c + d * lap + injected) * p;
        if (v > 2.4) v = 2.4;
        if (v < -2.4) v = -2.4;
        b[i] = v;
      }
    }

    for (let x = 0; x < simW; x++) {
      b[x] = b[simW + x];
      b[(simH - 1) * simW + x] = b[(simH - 2) * simW + x];
    }
    for (let y = 0; y < simH; y++) {
      b[y * simW] = b[y * simW + 1];
      b[y * simW + (simW - 1)] = b[y * simW + (simW - 2)];
    }

    fieldA = b;
    fieldB = a;
  }

  function render(tms) {
    const a = fieldA;
    const n = simW * simH;
    const px = pixels;

    const t = tms * 0.001;
    const hueShift = (t * 12) % 360;

    for (let y = 0; y < simH; y++) {
      const row = y * simW;
      for (let x = 0; x < simW; x++) {
        const i = row + x;
        const c = a[i];

        const xl = x > 0 ? i - 1 : i;
        const xr = x < simW - 1 ? i + 1 : i;
        const yu = y > 0 ? i - simW : i;
        const yd = y < simH - 1 ? i + simW : i;

        const gx = a[xr] - a[xl];
        const gy = a[yd] - a[yu];
        const g = Math.sqrt(gx * gx + gy * gy);

        const v = 0.5 + 0.5 * Math.tanh(c * 0.85);
        const edge = clamp(g * 0.85, 0, 1);

        const hue = (hueShift + (c > 0 ? 210 : 20) + edge * 55 + v * 25) % 360;
        const sat = clamp(0.55 + edge * 0.55, 0, 1);
        const lit = clamp(0.10 + v * 0.68 + edge * 0.18, 0, 1);

        const rgb = hslToRgb(hue / 360, sat, lit);
        const o = i * 4;
        px[o] = rgb[0];
        px[o + 1] = rgb[1];
        px[o + 2] = rgb[2];
        px[o + 3] = 255;
      }
    }

    bctx.putImageData(imageData, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bufferCanvas, 0, 0, canvas.width, canvas.height);

    if (statsEl) {
      statsEl.textContent =
        `rules ${seeds.length}` +
        ` · grid ${simW}×${simH}` +
        ` · brush ${brushSize}` +
        (paused ? " · paused" : "");
    }
  }

  function hslToRgb(h, s, l) {
    if (s === 0) {
      const v = Math.round(l * 255);
      return [v, v, v];
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const r = hue2rgb(p, q, h + 1 / 3);
    const g = hue2rgb(p, q, h);
    const b = hue2rgb(p, q, h - 1 / 3);
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }

  function hue2rgb(p, q, t) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }

  let last = now();
  function frame(tms) {
    const dt = Math.min(40, tms - last);
    last = tms;
    if (!paused) {
      updateSources(tms);
      const steps = dt > 24 ? 2 : 1;
      for (let i = 0; i < steps; i++) step();
    }
    render(tms);
    requestAnimationFrame(frame);
  }

  resetSim();
  requestAnimationFrame(frame);
})();

