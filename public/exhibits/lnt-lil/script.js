(() => {
  const canvas = /** @type {HTMLCanvasElement | null} */ (document.getElementById("c"));
  const stripeEl = /** @type {HTMLInputElement | null} */ (document.getElementById("stripe"));
  const reseedBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById("reseed"));
  const audioBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById("audio"));

  if (!canvas || !stripeEl || !reseedBtn || !audioBtn) return;

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const state = {
    dpr: 1,
    w: 1,
    h: 1,
    rw: 1,
    rh: 1,
    quality: 1,
    seed: (Math.random() * 2 ** 32) >>> 0,
    t0: performance.now(),
  };

  const pointer = {
    x: 0.5,
    y: 0.5,
    px: 0.5,
    py: 0.5,
    speed: 0,
  };

  const tilt = { x: 0, y: 0 };
  let scrollN = 0;

  const layerA = document.createElement("canvas");
  const layerB = document.createElement("canvas");
  const aCtx = layerA.getContext("2d", { alpha: false });
  const bCtx = layerB.getContext("2d", { alpha: false });
  if (!aCtx || !bCtx) return;

  const grain = document.createElement("canvas");
  const gCtx = grain.getContext("2d");
  if (!gCtx) return;

  let rng = mulberry32(state.seed);
  let lastT = performance.now();
  let grainStamp = 0;

  const audio = {
    on: false,
    supported: false,
    ctx: /** @type {AudioContext | null} */ (null),
    osc: /** @type {OscillatorNode | null} */ (null),
    gain: /** @type {GainNode | null} */ (null),
    filter: /** @type {BiquadFilterNode | null} */ (null),
  };

  audio.supported = !!(window.AudioContext || window.webkitAudioContext);
  if (!audio.supported) {
    audioBtn.disabled = true;
    audioBtn.textContent = "Audio: n/a";
  }

  function reseed() {
    state.seed = (state.seed + ((Math.random() * 2 ** 32) >>> 0) + 0x9e3779b9) >>> 0;
    rng = mulberry32(state.seed);
    renderLayers();
    buildGrain();
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

    state.dpr = dpr;
    state.w = Math.max(1, Math.floor(rect.width * dpr));
    state.h = Math.max(1, Math.floor(rect.height * dpr));
    canvas.width = state.w;
    canvas.height = state.h;

    const maxDim = 2300;
    state.quality = Math.min(1, maxDim / Math.max(state.w, state.h));
    state.rw = Math.max(1, Math.floor(state.w * state.quality));
    state.rh = Math.max(1, Math.floor(state.h * state.quality));

    layerA.width = state.rw;
    layerA.height = state.rh;
    layerB.width = state.rw;
    layerB.height = state.rh;

    renderLayers();
    buildGrain();
  }

  function buildGrain() {
    const s = 164;
    grain.width = s;
    grain.height = s;
    const img = gCtx.createImageData(s, s);
    const d = img.data;

    const local = mulberry32((state.seed ^ 0xdecafbad) >>> 0);
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.floor(local() * 255);
      d[i + 0] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    gCtx.putImageData(img, 0, 0);
  }

  function renderLayers() {
    renderInk(aCtx, state.rw, state.rh);
    renderLattice(bCtx, state.rw, state.rh);
  }

  function renderInk(c, w, h) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = "#06061a";
    c.fillRect(0, 0, w, h);

    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "rgba(120,140,255,0.14)");
    g.addColorStop(0.55, "rgba(40,70,200,0.06)");
    g.addColorStop(1, "rgba(10,10,40,0.10)");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);

    c.globalCompositeOperation = "lighter";
    c.textBaseline = "middle";
    c.textAlign = "center";

    const phrase = "LNT LIL";
    const bands = Math.floor(10 + randf(0, 10));

    for (let i = 0; i < bands; i++) {
      const y0 = ((i + 0.5) / bands) * h;
      const amp = randf(h * 0.012, h * 0.06);
      const wob = randf(1.2, 3.5);
      const rot = randf(-0.08, 0.08);

      const size = randf(Math.max(12, h * 0.028), h * 0.09);
      c.font = `${Math.floor(size)}px ui-sans-serif, system-ui, Segoe UI, Roboto, Helvetica, Arial`;
      c.fillStyle = `rgba(${Math.floor(160 + randf(0, 80))},${Math.floor(170 + randf(0, 70))},255,${randf(
        0.03,
        0.12,
      )})`;

      const copies = Math.floor(6 + randf(0, 22));
      for (let k = 0; k < copies; k++) {
        const t = (k / Math.max(1, copies - 1)) * Math.PI * 2;
        const x = w * (0.5 + 0.46 * Math.sin(t * 0.9 + i * 0.4));
        const y = y0 + amp * Math.sin(t * wob + i * 0.7);
        c.save();
        c.translate(x, y);
        c.rotate(rot + 0.08 * Math.sin(t * 1.7 + i));
        c.fillText(phrase, 0, 0);
        c.restore();
      }
    }

    c.globalCompositeOperation = "source-over";
    const dots = Math.floor((w * h) / 9000);
    c.fillStyle = "rgba(220,230,255,0.05)";
    for (let i = 0; i < dots; i++) {
      const x = randf(0, w);
      const y = randf(0, h);
      const r = randf(0.6, 2.2);
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }

    c.globalCompositeOperation = "overlay";
    c.lineWidth = Math.max(1, Math.floor(w * 0.001));
    c.strokeStyle = "rgba(200,210,255,0.10)";
    for (let i = 0; i < 7; i++) {
      c.beginPath();
      const y = (i / 6) * h;
      c.moveTo(0, y);
      c.bezierCurveTo(w * 0.25, y + randf(-h * 0.06, h * 0.06), w * 0.75, y + randf(-h * 0.06, h * 0.06), w, y);
      c.stroke();
    }

    c.globalCompositeOperation = "source-over";
  }

  function renderLattice(c, w, h) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = "#050614";
    c.fillRect(0, 0, w, h);

    const g = c.createRadialGradient(w * 0.7, h * 0.3, Math.min(w, h) * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.7);
    g.addColorStop(0, "rgba(180,220,255,0.10)");
    g.addColorStop(0.45, "rgba(80,120,255,0.05)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);

    c.globalCompositeOperation = "lighter";
    c.lineCap = "round";
    c.lineJoin = "round";

    const strands = Math.floor(90 + randf(0, 110));
    for (let i = 0; i < strands; i++) {
      const hue = randf(190, 235);
      const alpha = randf(0.02, 0.08);
      c.strokeStyle = `hsla(${hue}, 90%, 75%, ${alpha})`;
      c.lineWidth = randf(0.6, 2.2);

      const cx = randf(w * 0.1, w * 0.9);
      const cy = randf(h * 0.1, h * 0.9);
      const r0 = randf(Math.min(w, h) * 0.08, Math.min(w, h) * 0.7);
      const a0 = randf(0, Math.PI * 2);
      const a1 = a0 + randf(Math.PI * 0.7, Math.PI * 2.6);
      const turns = randf(1.1, 3.4);

      c.beginPath();
      const steps = 38;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const a = a0 + (a1 - a0) * u;
        const r = r0 * (0.28 + 0.9 * u) * (0.88 + 0.12 * Math.sin(u * Math.PI * 2 * turns));
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a * 1.1) * r * 0.78;
        if (s === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }

    c.globalCompositeOperation = "overlay";
    c.strokeStyle = "rgba(255,255,255,0.06)";
    c.lineWidth = 1;
    const grid = Math.floor(7 + randf(0, 7));
    for (let i = 0; i <= grid; i++) {
      const x = (i / grid) * w;
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, h);
      c.stroke();
    }

    c.globalCompositeOperation = "source-over";
  }

  function animate(t) {
    const dt = Math.min(0.05, Math.max(0.001, (t - lastT) / 1000));
    lastT = t;

    const dx = pointer.x - pointer.px;
    const dy = pointer.y - pointer.py;
    pointer.px = pointer.x;
    pointer.py = pointer.y;
    const v = Math.sqrt(dx * dx + dy * dy) / dt;
    pointer.speed = pointer.speed * 0.85 + v * 0.15;

    scrollN *= 0.9;

    draw(t);
    updateAudio(t);

    requestAnimationFrame(animate);
  }

  function draw(t) {
    const mw = state.w;
    const mh = state.h;
    const rw = state.rw;
    const rh = state.rh;

    const stripeScale = clamp(parseFloat(stripeEl.value || "1.35"), 0.6, 3.2);
    const baseStripe = 6 * stripeScale * state.dpr;
    const stripeW = Math.max(2, Math.round(baseStripe));

    const tt = reduceMotion ? state.t0 : t;
    const phase = (pointer.x - 0.5) * 7 + (pointer.y - 0.5) * 5 + tilt.x * 2.2 + tilt.y * 1.3 + scrollN * 0.6 + tt * 0.00018;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#050612";
    ctx.fillRect(0, 0, mw, mh);
    ctx.imageSmoothingEnabled = true;

    const flip = (phase * 1.35) | 0;
    const stripes = Math.ceil(mw / stripeW);
    for (let i = 0; i < stripes; i++) {
      const x = i * stripeW;
      const sw = Math.min(stripeW, mw - x);

      const useA = ((i + flip) & 1) === 0;
      const src = useA ? layerA : layerB;

      const sx = (x / mw) * rw;
      const ssw = (sw / mw) * rw;

      const yShift = Math.sin(i * 0.33 + phase) * (mh * 0.012);
      const alpha = 0.92 + 0.08 * Math.sin(i * 0.19 + phase * 0.7);
      ctx.globalAlpha = alpha;
      ctx.drawImage(src, sx, 0, ssw, rh, x, yShift, sw, mh);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "overlay";
    ctx.fillStyle = "rgba(160,190,255,0.09)";
    ctx.fillRect(0, 0, mw, mh);

    const vig = ctx.createRadialGradient(mw * 0.5, mh * 0.48, mh * 0.08, mw * 0.5, mh * 0.52, Math.max(mw, mh) * 0.72);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,0.58)");
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, mw, mh);

    const gA = 0.065 + 0.04 * Math.min(1, pointer.speed * 0.55);
    ctx.globalAlpha = clamp(gA, 0.03, 0.13);
    ctx.globalCompositeOperation = "soft-light";
    if (!reduceMotion && t - grainStamp > 110) {
      grainStamp = t;
      buildGrain();
    }
    ctx.drawImage(grain, 0, 0, grain.width, grain.height, 0, 0, mw, mh);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  async function toggleAudio() {
    if (!audio.supported) return;
    if (audio.on) {
      try {
        audio.osc?.stop();
      } catch {}
      audio.osc = null;
      audio.gain = null;
      audio.filter = null;
      audio.on = false;
      audioBtn.setAttribute("aria-pressed", "false");
      audioBtn.textContent = "Audio: off";
      return;
    }

    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ac = new AC();
      await ac.resume();

      const osc = ac.createOscillator();
      osc.type = "sine";

      const filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 600;
      filter.Q.value = 0.55;

      const gain = ac.createGain();
      gain.gain.value = 0.00001;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      osc.start();

      audio.ctx = ac;
      audio.osc = osc;
      audio.filter = filter;
      audio.gain = gain;
      audio.on = true;

      const now = ac.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.010, now, 0.06);

      audioBtn.setAttribute("aria-pressed", "true");
      audioBtn.textContent = "Audio: on";
    } catch {
      audioBtn.disabled = true;
      audioBtn.textContent = "Audio: failed";
    }
  }

  function updateAudio(t) {
    if (!audio.on || !audio.ctx || !audio.osc || !audio.gain || !audio.filter) return;
    const ac = audio.ctx;

    const stripeScale = clamp(parseFloat(stripeEl.value || "1.35"), 0.6, 3.2);
    const m = clamp(pointer.speed * 0.6, 0, 2.2);
    const tt = reduceMotion ? state.t0 : t;
    const phase = (pointer.x - 0.5) * 7 + (pointer.y - 0.5) * 5 + tilt.x * 2.2 + tilt.y * 1.3 + scrollN * 0.6 + tt * 0.00018;

    const base = 90 + 65 * stripeScale;
    const drift = 12 * Math.sin(phase * 0.7) + 9 * Math.sin(phase * 1.3 + 1.1);
    const freq = base + drift + 60 * Math.min(1, m);

    const now = ac.currentTime;
    audio.osc.frequency.setTargetAtTime(freq, now, 0.03);
    audio.filter.frequency.setTargetAtTime(420 + 2400 * Math.min(1, m), now, 0.05);
    audio.gain.gain.setTargetAtTime(0.008 + 0.010 * Math.min(1, m), now, 0.08);
  }

  function onPointerMove(ev) {
    const rect = canvas.getBoundingClientRect();
    const nx = (ev.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (ev.clientY - rect.top) / Math.max(1, rect.height);
    pointer.x = clamp(nx, 0, 1);
    pointer.y = clamp(ny, 0, 1);
  }

  function onWheel(ev) {
    scrollN = clamp(scrollN + ev.deltaY * 0.001, -1, 1);
  }

  function onDeviceOrientation(ev) {
    const gx = ev.gamma ?? 0;
    const gy = ev.beta ?? 0;
    tilt.x = clamp(gx / 25, -1, 1);
    tilt.y = clamp(gy / 25, -1, 1);
  }

  reseedBtn.addEventListener("click", reseed);
  audioBtn.addEventListener("click", () => void toggleAudio());
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("wheel", onWheel, { passive: true });
  window.addEventListener("deviceorientation", onDeviceOrientation, { passive: true });
  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("keydown", (ev) => {
    if (ev.code === "Space") {
      ev.preventDefault();
      reseed();
    }
  });

  resize();
  requestAnimationFrame(animate);

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function randf(a, b) {
    return a + (b - a) * rng();
  }

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
})();
