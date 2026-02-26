(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const ui = document.getElementById("ui");
  const probeEl = document.getElementById("probe");
  const namedEl = document.getElementById("named");
  const modeEl = document.getElementById("mode");

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const reduceMotion =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t0: performance.now(),
    paused: reduceMotion,
    sound: true,
    ui: true,
    pointer: { x: 0, y: 0, inside: false },
    probe: { x: 0, y: 0 },
    selected: null, // {x,y,sig}
    constants: [],
  };

  let audio = null;

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function fract(x) {
    return x - Math.floor(x);
  }

  function hash2(x, y) {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return fract(s);
  }

  function smoothstep(a, b, x) {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function worldFromScreen(px, py) {
    const nx = (px / state.w) * 2 - 1;
    const ny = (py / state.h) * 2 - 1;
    const aspect = state.w / Math.max(1, state.h);
    return { x: nx * aspect, y: ny };
  }

  function screenFromWorld(x, y) {
    const aspect = state.w / Math.max(1, state.h);
    const nx = x / aspect;
    return {
      x: ((nx + 1) * 0.5) * state.w,
      y: ((y + 1) * 0.5) * state.h,
    };
  }

  function field(x, y, t, seed) {
    const r = Math.hypot(x, y);
    const a =
      Math.sin(x * 1.7 + t * 0.55 + seed * 1.1) +
      Math.cos(y * 1.3 - t * 0.41 - seed * 0.7);
    const b =
      Math.sin((x + y) * 0.9 + t * 0.21 + seed * 2.0) +
      Math.cos((x - y) * 1.1 - t * 0.33 + seed * 0.4);
    const c = Math.sin(r * 1.45 - t * 0.28 + seed * 3.1) + Math.cos(r * 0.8);
    return { a, b, c };
  }

  function signature(x, y, t, seed) {
    const o = [
      [0, 0],
      [0.17, 0.05],
      [-0.08, 0.14],
      [0.09, -0.16],
      [-0.19, -0.04],
    ];
    const f0 = field(x + o[0][0], y + o[0][1], t, seed);
    const f1 = field(x + o[1][0], y + o[1][1], t, seed);
    const f2 = field(x + o[2][0], y + o[2][1], t, seed);
    const f3 = field(x + o[3][0], y + o[3][1], t, seed);
    const f4 = field(x + o[4][0], y + o[4][1], t, seed);

    const s0 = f0.a + 0.35 * f1.b - 0.22 * f2.c;
    const s1 = f0.b + 0.31 * f3.c - 0.27 * f4.a;
    const s2 = f0.c + 0.29 * f2.a - 0.24 * f1.b;
    const s3 = f1.a - 0.21 * f3.b + 0.18 * f4.c;
    const s4 = f2.b - 0.17 * f4.c + 0.16 * f0.a;
    const s5 = f3.c - 0.19 * f1.a + 0.12 * f2.b;
    const s6 = (f4.a + f4.b + f4.c) * 0.33;
    const s7 = (f0.a - f0.b + f0.c) * 0.33;
    return [s0, s1, s2, s3, s4, s5, s6, s7];
  }

  function dist2(a, b) {
    let d = 0;
    for (let i = 0; i < a.length; i++) {
      const x = a[i] - b[i];
      d += x * x;
    }
    return d;
  }

  function ensureAudio() {
    if (!state.sound) return null;
    if (audio) return audio;
    try {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      return audio;
    } catch {
      return null;
    }
  }

  function playChord(sig) {
    const ac = ensureAudio();
    if (!ac) return;
    if (ac.state === "suspended") ac.resume().catch(() => {});

    const now = ac.currentTime;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.35);
    gain.connect(ac.destination);

    const base = 140 + 170 * smoothstep(-2.2, 2.2, sig[0]);
    const cents = (v) => (v * 55) | 0;
    const ratios = [
      1,
      1.25 + 0.12 * Math.tanh(sig[3]),
      1.5 + 0.1 * Math.tanh(sig[5]),
    ];

    for (let i = 0; i < ratios.length; i++) {
      const o = ac.createOscillator();
      o.type = i === 0 ? "triangle" : "sine";
      o.frequency.value = base * ratios[i];
      o.detune.value = cents(sig[i + 1]);
      o.connect(gain);
      o.start(now);
      o.stop(now + 0.38);
    }
  }

  function makeNoisePattern() {
    const n = document.createElement("canvas");
    const s = 192;
    n.width = s;
    n.height = s;
    const nctx = n.getContext("2d", { alpha: true });
    const img = nctx.createImageData(s, s);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = (10 + Math.random() * 22) | 0;
    }
    nctx.putImageData(img, 0, 0);
    return ctx.createPattern(n, "repeat");
  }

  const baseSeed = 0.2 + Math.random() * 4.0;
  const sites = [];
  const siteCount = 220;
  for (let i = 0; i < siteCount; i++) {
    const x = (hash2(i + 1, 3.3) * 2 - 1) * 1.2;
    const y = (hash2(i + 2, 8.1) * 2 - 1) * 1.0;
    const a = hash2(i + 9.7, 2.2) * Math.PI * 2;
    const v = 0.015 + 0.03 * hash2(i + 4.4, 9.9);
    sites.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      k: 0.8 + 0.6 * hash2(i + 7.7, 1.3),
    });
  }

  let noisePattern = null;
  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    state.w = Math.max(1, Math.floor(rect.width * state.dpr));
    state.h = Math.max(1, Math.floor(rect.height * state.dpr));
    canvas.width = state.w;
    canvas.height = state.h;
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    noisePattern = makeNoisePattern();
  }

  const bg = document.createElement("canvas");
  const bgCtx = bg.getContext("2d", { alpha: false });
  let bgTick = 0;
  function renderBackground(t) {
    const w = Math.max(180, Math.floor(state.w / 6));
    const h = Math.max(120, Math.floor(state.h / 6));
    if (bg.width !== w || bg.height !== h) {
      bg.width = w;
      bg.height = h;
    }

    const img = bgCtx.createImageData(w, h);
    const aspect = state.w / Math.max(1, state.h);
    const seed = baseSeed;
    const tt = t * 0.0006;

    let p = 0;
    for (let y = 0; y < h; y++) {
      const wy = ((y / (h - 1)) * 2 - 1) * 1.05;
      for (let x = 0; x < w; x++) {
        const wx = (((x / (w - 1)) * 2 - 1) * aspect) * 1.05;
        const f = field(wx, wy, tt, seed);
        const m = 0.55 + 0.25 * Math.tanh(f.a * 0.7 + f.c * 0.4);
        const hue = 220 + 90 * Math.tanh(f.b * 0.6);
        const sat = 38 + 22 * Math.abs(Math.tanh(f.c * 0.7));
        const lig = 8 + 26 * m;
        const rgb = hslToRgb(hue / 360, sat / 100, lig / 100);
        img.data[p++] = rgb[0];
        img.data[p++] = rgb[1];
        img.data[p++] = rgb[2];
        img.data[p++] = 255;
      }
    }
    bgCtx.putImageData(img, 0, 0);
  }

  function hslToRgb(h, s, l) {
    if (s === 0) {
      const v = Math.round(l * 255);
      return [v, v, v];
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const t = [h + 1 / 3, h, h - 1 / 3];
    const rgb = [0, 0, 0];
    for (let i = 0; i < 3; i++) {
      let c = t[i];
      if (c < 0) c += 1;
      if (c > 1) c -= 1;
      let v;
      if (c < 1 / 6) v = p + (q - p) * 6 * c;
      else if (c < 1 / 2) v = q;
      else if (c < 2 / 3) v = p + (q - p) * (2 / 3 - c) * 6;
      else v = p;
      rgb[i] = Math.round(v * 255);
    }
    return rgb;
  }

  function draw(t) {
    if (!state.paused) bgTick++;
    if (bgTick % 2 === 0) renderBackground(t);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(bg, 0, 0, state.w, state.h);
    ctx.restore();

    if (noisePattern) {
      ctx.save();
      ctx.globalCompositeOperation = "overlay";
      ctx.fillStyle = noisePattern;
      ctx.fillRect(0, 0, state.w, state.h);
      ctx.restore();
    }

    const tt = (state.paused ? state.t0 : t) * 0.0006;
    const seed = baseSeed;

    for (const s of sites) {
      if (!state.paused) {
        s.x += s.vx;
        s.y += s.vy;
        if (s.x < -1.35) s.x += 2.7;
        if (s.x > 1.35) s.x -= 2.7;
        if (s.y < -1.15) s.y += 2.3;
        if (s.y > 1.15) s.y -= 2.3;
      }
    }

    const sel = state.selected;
    let matches = null;
    if (sel) {
      matches = [];
      for (let i = 0; i < sites.length; i++) {
        const s = sites[i];
        const sig = signature(s.x * s.k, s.y * s.k, tt, seed);
        const d = dist2(sig, sel.sig);
        matches.push({ i, d });
      }
      matches.sort((a, b) => a.d - b.d);
      matches.length = Math.min(14, matches.length);
    }

    if (matches && matches.length) {
      const src = screenFromWorld(sel.x, sel.y);
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = Math.max(1, 1.25 * state.dpr);
      for (let k = 0; k < matches.length; k++) {
        const m = matches[k];
        const s = sites[m.i];
        const dst = screenFromWorld(s.x, s.y);
        const w = smoothstep(2.2, 0, Math.sqrt(m.d)) * 0.85;
        const g = ctx.createLinearGradient(src.x, src.y, dst.x, dst.y);
        g.addColorStop(0, `rgba(240, 240, 255, ${0.1 + 0.35 * w})`);
        g.addColorStop(1, `rgba(120, 170, 255, ${0.06 + 0.32 * w})`);
        ctx.strokeStyle = g;
        ctx.beginPath();
        ctx.moveTo(src.x, src.y);
        ctx.lineTo(dst.x, dst.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      const p = screenFromWorld(s.x, s.y);
      const sig = signature(s.x * s.k, s.y * s.k, tt, seed);
      const hue = 210 + 95 * Math.tanh(sig[2] * 0.6);
      const alpha = 0.5 + 0.45 * smoothstep(-1.6, 1.6, sig[6]);
      const r = (0.9 + 2.7 * smoothstep(0, 2.6, Math.abs(sig[1]))) * state.dpr;

      ctx.fillStyle = `hsla(${hue}, 72%, 64%, ${0.09 + 0.18 * alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `hsla(${hue}, 85%, 74%, ${0.17 + 0.33 * alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (sel) {
      const p = screenFromWorld(sel.x, sel.y);
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
      ctx.lineWidth = Math.max(1, 1.5 * state.dpr);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10 * state.dpr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.font = `${12 * state.dpr}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
    for (const c of state.constants) {
      const p = screenFromWorld(c.x, c.y);
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.strokeStyle = `rgba(220, 240, 255, 0.55)`;
      ctx.lineWidth = Math.max(1, 1.1 * state.dpr);
      ctx.arc(p.x, p.y, 7.5 * state.dpr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.92;
      ctx.fillText(c.name, p.x + 10 * state.dpr, p.y);
    }
    ctx.restore();

    if (state.pointer.inside) {
      const p = screenFromWorld(state.probe.x, state.probe.y);
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
      ctx.lineWidth = Math.max(1, 1 * state.dpr);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.5 * state.dpr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    probeEl.textContent = `(${state.probe.x.toFixed(3)}, ${state.probe.y.toFixed(3)})`;
    namedEl.textContent = String(state.constants.length);
    modeEl.textContent = state.paused ? "frozen" : "live";
  }

  function setSelected(x, y, t) {
    const tt = t * 0.0006;
    state.selected = {
      x,
      y,
      sig: signature(x, y, tt, baseSeed),
    };
  }

  function addConstant(x, y, t) {
    const name = `c${state.constants.length}`;
    const tt = t * 0.0006;
    const sig = signature(x, y, tt, baseSeed);
    state.constants.push({ name, x, y, sig, at: t });
    playChord(sig);
  }

  function reset() {
    state.constants.length = 0;
    state.selected = null;
  }

  function tick(t) {
    if (!state.paused) state.t0 = t;
    draw(t);
    requestAnimationFrame(tick);
  }

  function setUiVisible(v) {
    state.ui = v;
    ui.style.display = v ? "" : "none";
  }

  window.addEventListener("resize", resize, { passive: true });

  window.addEventListener(
    "pointermove",
    (e) => {
      state.pointer.inside = true;
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * state.dpr;
      const y = (e.clientY - rect.top) * state.dpr;
      const w = worldFromScreen(x, y);
      state.probe.x = w.x;
      state.probe.y = w.y;
    },
    { passive: true },
  );

  window.addEventListener(
    "pointerleave",
    () => {
      state.pointer.inside = false;
    },
    { passive: true },
  );

  window.addEventListener("pointerdown", (e) => {
    const t = performance.now();
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * state.dpr;
    const y = (e.clientY - rect.top) * state.dpr;
    const w = worldFromScreen(x, y);
    setSelected(w.x, w.y, state.paused ? state.t0 : t);
    if (!e.shiftKey) addConstant(w.x, w.y, state.paused ? state.t0 : t);
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      state.paused = !state.paused;
      return;
    }
    if (e.key === "s" || e.key === "S") {
      state.sound = !state.sound;
      return;
    }
    if (e.key === "h" || e.key === "H") {
      setUiVisible(!state.ui);
      return;
    }
    if (e.key === "r" || e.key === "R") {
      reset();
      return;
    }
    if (e.key === "Backspace") {
      state.constants.pop();
      if (state.constants.length === 0) state.selected = null;
    }
  });

  resize();
  setUiVisible(true);
  requestAnimationFrame(tick);
})();
