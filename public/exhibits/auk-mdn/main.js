(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const statusEl = $("#status");
  const hintEl = $("#hint");
  const btnReset = $("#btnReset");
  const btnMute = $("#btnMute");
  const btnBookmark = $("#btnBookmark");
  const btnClear = $("#btnClear");
  const mood = $("#mood");
  const ink = $("#ink");
  const moodVal = $("#moodVal");
  const inkVal = $("#inkVal");
  const bmList = $("#bmList");
  const bmEmpty = $("#bmEmpty");

  const reducedMotion =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const fmt2 = (x) => Number(x).toFixed(2);
  const now = () => performance.now();

  const PALETTES = [
    {
      name: "night",
      bg: "#070a10",
      a: "#6cb5ff",
      b: "#d07bff",
      c: "#ffcc66",
      ink: "rgba(231,238,252,0.9)",
    },
    {
      name: "salt",
      bg: "#0b0f14",
      a: "#9be7ff",
      b: "#b8ffa8",
      c: "#ffd1a6",
      ink: "rgba(245,247,252,0.92)",
    },
    {
      name: "deep",
      bg: "#050814",
      a: "#7aa1ff",
      b: "#ff7bd5",
      c: "#6dffd9",
      ink: "rgba(231,238,252,0.9)",
    },
  ];

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hslToRgb(h, s, l) {
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0,
      g = 0,
      b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return [
      Math.round((r + m) * 255),
      Math.round((g + m) * 255),
      Math.round((b + m) * 255),
    ];
  }

  function mixColor(hexA, hexB, t) {
    const a = hexA.replace("#", "");
    const b = hexB.replace("#", "");
    const ar = parseInt(a.slice(0, 2), 16);
    const ag = parseInt(a.slice(2, 4), 16);
    const ab = parseInt(a.slice(4, 6), 16);
    const br = parseInt(b.slice(0, 2), 16);
    const bg = parseInt(b.slice(2, 4), 16);
    const bb = parseInt(b.slice(4, 6), 16);
    const rr = Math.round(ar + (br - ar) * t);
    const rg = Math.round(ag + (bg - ag) * t);
    const rb = Math.round(ab + (bb - ab) * t);
    return `rgb(${rr},${rg},${rb})`;
  }

  function hexToRgba(hex, a) {
    const h = String(hex || "#000000").replace("#", "");
    const r = parseInt(h.slice(0, 2) || "00", 16);
    const g = parseInt(h.slice(2, 4) || "00", 16);
    const b = parseInt(h.slice(4, 6) || "00", 16);
    return `rgba(${r},${g},${b},${a})`;
  }

  function setStatus(text) {
    statusEl.textContent = text;
  }

  let DPR = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  let W = 0;
  let H = 0;
  function resize() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.floor(r.width));
    H = Math.max(1, Math.floor(r.height));
    DPR = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    drawBase();
  }
  window.addEventListener("resize", resize, { passive: true });

  const state = {
    seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0,
    paletteIndex: 0,
    mood: Number(mood.value),
    ink: Number(ink.value),
    paused: false,
    soundOn: false,
  };

  const pointer = {
    down: false,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    t: 0,
    v: 0,
    a: 0,
  };

  const particles = [];
  const MAX_PARTICLES = reducedMotion ? 900 : 2200;

  function pickPalette(i) {
    const p = PALETTES[i % PALETTES.length];
    document.documentElement.style.background = p.bg;
    document.body.style.background = p.bg;
    return p;
  }

  function drawBase() {
    const p = pickPalette(state.paletteIndex);
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, W, H);
    const g1 = ctx.createRadialGradient(
      W * 0.3,
      H * 0.2,
      0,
      W * 0.3,
      H * 0.2,
      Math.max(W, H) * 0.9
    );
    g1.addColorStop(0, "rgba(108,181,255,0.12)");
    g1.addColorStop(1, "rgba(0,0,0,0)");
    const g2 = ctx.createRadialGradient(
      W * 0.72,
      H * 0.85,
      0,
      W * 0.72,
      H * 0.85,
      Math.max(W, H) * 0.9
    );
    g2.addColorStop(0, "rgba(208,123,255,0.10)");
    g2.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);
  }

  function spawn(x, y, n, speed) {
    const rng = mulberry32((state.seed + (x * 97 + y * 131)) >>> 0);
    const p = pickPalette(state.paletteIndex);
    const moodT = clamp01(state.mood);
    const inkT = clamp01(state.ink);

    for (let i = 0; i < n; i++) {
      if (particles.length >= MAX_PARTICLES) break;
      const t = rng();
      const ang = pointer.a + (rng() - 0.5) * (1.2 - moodT * 0.8);
      const mag =
        (0.7 + rng() * 1.6) *
        (0.2 + speed * 0.9) *
        (0.35 + moodT);
      const vx = Math.cos(ang) * mag;
      const vy = Math.sin(ang) * mag;
      const size = (0.8 + rng() * 2.2) * (0.6 + inkT * 1.4);
      const life = (2200 + rng() * 2800) * (0.55 + (1 - moodT) * 0.65);

      const colMix = rng();
      const col = colMix < 0.5 ? mixColor(p.a, p.b, t) : mixColor(p.b, p.c, t);
      particles.push({
        x: x + (rng() - 0.5) * 6,
        y: y + (rng() - 0.5) * 6,
        vx,
        vy,
        s: size,
        o: 0.05 + rng() * 0.22,
        col,
        born: now(),
        life,
        wob: rng() * Math.PI * 2,
      });
    }
  }

  function field(x, y, t) {
    const s = 0.0022 + state.mood * 0.0016;
    const nx = (x - W * 0.5) * s;
    const ny = (y - H * 0.5) * s;
    const a =
      Math.sin(nx * 2.1 + t * 0.0005) +
      Math.cos(ny * 2.7 - t * 0.00035) +
      Math.sin((nx + ny) * 1.3 + t * 0.00022);
    const b =
      Math.cos(nx * 2.4 - t * 0.00041) +
      Math.sin(ny * 2.2 + t * 0.00029) +
      Math.cos((nx - ny) * 1.4 - t * 0.0002);
    return { fx: a * 0.55, fy: b * 0.55 };
  }

  function step(t) {
    if (!state.paused) {
      const p = pickPalette(state.paletteIndex);
      const fade = 0.06 + (1 - state.ink) * 0.12;
      ctx.fillStyle = hexToRgba(p.bg, fade);
      ctx.fillRect(0, 0, W, H);
      const trail = 0.18 + state.ink * 0.25;
      ctx.globalCompositeOperation = "lighter";

      const wind = 0.018 + state.mood * 0.04;
      for (let i = particles.length - 1; i >= 0; i--) {
        const q = particles[i];
        const age = t - q.born;
        if (age > q.life) {
          particles.splice(i, 1);
          continue;
        }
        const k = 1 - age / q.life;
        const f = field(q.x, q.y, t);
        q.vx += f.fx * wind;
        q.vy += f.fy * wind;
        q.vx *= 0.985;
        q.vy *= 0.985;
        q.x += q.vx;
        q.y += q.vy;
        q.wob += 0.02 + state.mood * 0.03;

        const wobx = Math.cos(q.wob) * 0.9;
        const woby = Math.sin(q.wob) * 0.9;
        const sx = q.x + wobx;
        const sy = q.y + woby;

        if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) {
          particles.splice(i, 1);
          continue;
        }

        const alpha = q.o * (0.45 + trail) * k;
        ctx.fillStyle = q.col.replace("rgb(", "rgba(").replace(")", `,${alpha})`);
        const s = q.s * (0.7 + k * 0.6);
        ctx.beginPath();
        ctx.ellipse(sx, sy, s * 1.1, s * 0.8, q.wob, 0, Math.PI * 2);
        ctx.fill();

        if (state.mood > 0.7 && i % 13 === 0) {
          ctx.strokeStyle = `rgba(231,238,252,${alpha * 0.55})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx - q.vx * 2.8, sy - q.vy * 2.8);
          ctx.stroke();
        }
      }

      ctx.globalCompositeOperation = "source-over";

      if (pointer.down) {
        const rate = reducedMotion ? 1 : 1.8 + state.ink * 1.2;
        const count = Math.floor(rate + pointer.v * 2.2);
        spawn(pointer.x, pointer.y, count, pointer.v);
      }

      if (!reducedMotion) {
        ctx.fillStyle = mixColor(p.a, p.b, 0.45);
        ctx.globalAlpha = 0.08;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 22 + pointer.v * 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    requestAnimationFrame(step);
  }

  let audio = null;
  function ensureAudio() {
    if (audio) return audio;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    const ac = new AudioCtx();
    const master = ac.createGain();
    master.gain.value = 0.0001;
    master.connect(ac.destination);
    audio = { ac, master, lastNoteAt: 0 };
    return audio;
  }

  function setSound(on) {
    state.soundOn = !!on;
    btnMute.textContent = `Sound: ${state.soundOn ? "On" : "Off"}`;
    const a = ensureAudio();
    if (!a) {
      if (state.soundOn) setStatus("Sound not supported here.");
      state.soundOn = false;
      btnMute.textContent = "Sound: Off";
      return;
    }
    const t = a.ac.currentTime;
    a.master.gain.cancelScheduledValues(t);
    a.master.gain.setValueAtTime(a.master.gain.value, t);
    a.master.gain.linearRampToValueAtTime(state.soundOn ? 0.16 : 0.0001, t + 0.08);
    if (a.ac.state === "suspended" && state.soundOn) a.ac.resume().catch(() => {});
  }

  function chirp(speed, angle) {
    if (!state.soundOn) return;
    const a = ensureAudio();
    if (!a) return;
    const tNow = now();
    if (tNow - a.lastNoteAt < (reducedMotion ? 120 : 65)) return;
    a.lastNoteAt = tNow;

    const ac = a.ac;
    const t = ac.currentTime;
    const base = 140 + speed * 620;
    const spin = (Math.sin(angle) + 1) * 0.5;
    const f0 = base * (0.85 + spin * 0.5);
    const f1 = f0 * (1.3 + state.mood * 0.9);

    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const filt = ac.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.value = 700 + state.mood * 1800;
    filt.Q.value = 4 + state.ink * 8;
    osc.type = state.mood < 0.45 ? "sine" : state.mood < 0.75 ? "triangle" : "sawtooth";

    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + 0.06);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, f0 * 0.7), t + 0.16);

    const vol = 0.02 + clamp01(speed) * 0.08;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);

    osc.connect(filt);
    filt.connect(gain);
    gain.connect(a.master);
    osc.start(t);
    osc.stop(t + 0.22);
  }

  function pointerFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * (W / Math.max(1, r.width));
    const y = (e.clientY - r.top) * (H / Math.max(1, r.height));
    return { x, y };
  }

  function updatePointer(e) {
    const t = now();
    const { x, y } = pointerFromEvent(e);
    pointer.px = pointer.x;
    pointer.py = pointer.y;
    pointer.x = x;
    pointer.y = y;
    const dt = Math.max(1, t - (pointer.t || t));
    const dx = pointer.x - pointer.px;
    const dy = pointer.y - pointer.py;
    const v = Math.min(1, Math.hypot(dx, dy) / (dt * 0.9));
    pointer.v = 0.75 * pointer.v + 0.25 * v;
    pointer.a = Math.atan2(dy, dx);
    pointer.t = t;
  }

  function hideHint() {
    if (!hintEl) return;
    hintEl.style.display = "none";
  }

  function softReset(seed) {
    state.seed = (seed >>> 0) || ((Date.now() ^ (Math.random() * 1e9)) >>> 0);
    state.paletteIndex = (state.paletteIndex + 1) % PALETTES.length;
    particles.length = 0;
    drawBase();
    setStatus("Reset.");
  }

  const STORAGE_KEY = "auk-mdn.bookmarks.v1";
  function loadBookmarks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.slice(0, 24);
    } catch {
      return [];
    }
  }
  function saveBookmarks(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 24)));
    } catch {
      /* ignore */
    }
  }
  let bookmarks = loadBookmarks();

  function renderBookmarks() {
    bmList.innerHTML = "";
    bmEmpty.style.display = bookmarks.length ? "none" : "block";
    for (const bm of bookmarks) {
      const li = document.createElement("li");
      li.className = "bmItem";

      const meta = document.createElement("div");
      meta.className = "bmMeta";
      const t = document.createElement("div");
      t.className = "bmTitle";
      t.textContent = bm.title || "Bookmark";
      const sub = document.createElement("div");
      sub.className = "bmSub";
      sub.textContent = `${new Date(bm.at).toLocaleString()} · mood ${fmt2(
        bm.mood
      )} · ink ${fmt2(bm.ink)}`;
      meta.appendChild(t);
      meta.appendChild(sub);

      const btn = document.createElement("button");
      btn.className = "bmBtn";
      btn.type = "button";
      btn.textContent = "Load";
      btn.addEventListener("click", () => {
        state.seed = bm.seed >>> 0;
        state.paletteIndex = bm.paletteIndex >>> 0;
        state.mood = clamp01(Number(bm.mood));
        state.ink = clamp01(Number(bm.ink));
        mood.value = String(state.mood);
        ink.value = String(state.ink);
        moodVal.textContent = fmt2(state.mood);
        inkVal.textContent = fmt2(state.ink);
        particles.length = 0;
        drawBase();
        setStatus("Loaded bookmark.");
      });

      li.appendChild(meta);
      li.appendChild(btn);
      bmList.appendChild(li);
    }
  }

  function makeBookmark() {
    const title = `Bookmark ${bookmarks.length + 1}`;
    const bm = {
      title,
      at: Date.now(),
      seed: state.seed >>> 0,
      paletteIndex: state.paletteIndex >>> 0,
      mood: Number(state.mood),
      ink: Number(state.ink),
    };
    bookmarks = [bm, ...bookmarks].slice(0, 12);
    saveBookmarks(bookmarks);
    renderBookmarks();
    setStatus("Bookmarked.");
  }

  function clearAll() {
    particles.length = 0;
    drawBase();
    setStatus("Cleared.");
  }

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      hideHint();
      canvas.setPointerCapture(e.pointerId);
      updatePointer(e);
      pointer.down = true;
      if (!state.soundOn && !reducedMotion) {
        setSound(true);
      } else {
        const a = ensureAudio();
        if (a && a.ac.state === "suspended") a.ac.resume().catch(() => {});
      }
      chirp(0.4, pointer.a);
    },
    { passive: true }
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      updatePointer(e);
      if (pointer.down) chirp(pointer.v, pointer.a);
    },
    { passive: true }
  );
  canvas.addEventListener(
    "pointerup",
    (e) => {
      updatePointer(e);
      pointer.down = false;
      setStatus("Up.");
    },
    { passive: true }
  );
  canvas.addEventListener(
    "pointercancel",
    () => {
      pointer.down = false;
    },
    { passive: true }
  );

  mood.addEventListener(
    "input",
    () => {
      state.mood = clamp01(Number(mood.value));
      moodVal.textContent = fmt2(state.mood);
    },
    { passive: true }
  );
  ink.addEventListener(
    "input",
    () => {
      state.ink = clamp01(Number(ink.value));
      inkVal.textContent = fmt2(state.ink);
    },
    { passive: true }
  );

  btnReset.addEventListener("click", () => softReset(), { passive: true });
  btnMute.addEventListener(
    "click",
    () => setSound(!state.soundOn),
    { passive: true }
  );
  btnBookmark.addEventListener("click", makeBookmark, { passive: true });
  btnClear.addEventListener("click", clearAll, { passive: true });

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      state.paused = !state.paused;
      setStatus(state.paused ? "Paused." : "Running.");
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "b") makeBookmark();
    if (k === "c") clearAll();
    if (k === "m") setSound(!state.soundOn);
    if (k === "r") softReset();
  });

  function boot() {
    moodVal.textContent = fmt2(state.mood);
    inkVal.textContent = fmt2(state.ink);
    renderBookmarks();
    resize();
    drawBase();
    setStatus(reducedMotion ? "Reduced motion is on." : "Ready.");
    requestAnimationFrame(step);
  }

  boot();
})();
