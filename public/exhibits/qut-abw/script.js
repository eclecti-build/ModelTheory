(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const hud = document.getElementById("hud");
  const toastEl = document.getElementById("toast");
  const btnClear = document.getElementById("btnClear");
  const btnSave = document.getElementById("btnSave");
  const btnLoad = document.getElementById("btnLoad");

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const state = {
    w: 0,
    h: 0,
    dpr: Math.min(2, window.devicePixelRatio || 1),
    t: 0,
    stamps: [],
    pointerDown: false,
    pointerId: null,
    last: { x: 0, y: 0 },
    flow: { a: 0.0, b: 0.0 },
  };

  const WORDS = [
    "ash",
    "salt",
    "paper",
    "cloud",
    "loop",
    "crisp",
    "hinge",
    "quiet",
    "cipher",
    "pollen",
    "glint",
    "thread",
    "brass",
    "silt",
    "soft",
    "pulse",
    "drift",
    "moss",
    "ink",
    "flare",
    "grain",
    "blue",
    "echo",
    "night",
    "knit",
    "spark",
  ];

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    window.clearTimeout(toast._t);
    toast._t = window.setTimeout(() => toastEl.classList.remove("show"), 1100);
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function hash2(x, y) {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function flowAngle(x, y, t) {
    const nx = x * 0.003 + state.flow.a;
    const ny = y * 0.003 + state.flow.b;
    const h = hash2(Math.floor(nx * 10), Math.floor(ny * 10));
    return (h * Math.PI * 2 + Math.sin(t * 0.0009 + nx) * 0.6) % (Math.PI * 2);
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    state.dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.floor(r.width * state.dpr));
    const h = Math.max(1, Math.floor(r.height * state.dpr));
    if (w === state.w && h === state.h) return;
    state.w = w;
    state.h = h;
    canvas.width = w;
    canvas.height = h;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    paintBackground();
  }

  function paintBackground() {
    const g = ctx.createLinearGradient(0, 0, state.w, state.h);
    g.addColorStop(0, "#0a0c14");
    g.addColorStop(1, "#06070b");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function stamp(x, y, strength = 1) {
    const word = WORDS[(Math.random() * WORDS.length) | 0];
    const size = clamp(18 + Math.random() * 34, 16, 52) * state.dpr;
    const rot = (Math.random() - 0.5) * 0.65;
    const hue = (200 + Math.random() * 160) % 360;
    const sat = 60 + Math.random() * 25;
    const lum = 65 + Math.random() * 18;
    state.stamps.push({
      x,
      y,
      word,
      size,
      rot,
      hue,
      sat,
      lum,
      life: 1.0,
      strength,
    });

    state.flow.a += (Math.random() - 0.5) * 0.12;
    state.flow.b += (Math.random() - 0.5) * 0.12;
  }

  function step(dt) {
    state.t += dt;

    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(6, 7, 11, 0.08)";
    ctx.fillRect(0, 0, state.w, state.h);

    ctx.globalCompositeOperation = "lighter";
    for (const s of state.stamps) {
      s.life *= 0.996;
      const a = flowAngle(s.x, s.y, state.t);
      s.x += Math.cos(a) * 0.55 * state.dpr * s.strength;
      s.y += Math.sin(a) * 0.55 * state.dpr * s.strength;

      const alpha = clamp((s.life - 0.15) / 0.85, 0, 1) * 0.95;

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.font = `${Math.floor(s.size)}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      ctx.shadowColor = `hsla(${s.hue}, ${s.sat}%, ${s.lum}%, ${alpha})`;
      ctx.shadowBlur = 18 * state.dpr;

      ctx.fillStyle = `hsla(${s.hue}, ${s.sat}%, ${s.lum}%, ${alpha})`;
      ctx.fillText(s.word, 0, 0);
      ctx.restore();
    }

    state.stamps = state.stamps.filter(
      (s) =>
        s.life > 0.18 &&
        s.x > -120 * state.dpr &&
        s.x < state.w + 120 * state.dpr &&
        s.y > -120 * state.dpr &&
        s.y < state.h + 120 * state.dpr,
    );
  }

  function getCanvasPoint(e) {
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * state.w;
    const y = ((e.clientY - r.top) / r.height) * state.h;
    return { x, y };
  }

  function clearAll() {
    state.stamps.length = 0;
    paintBackground();
    toast("Cleared");
  }

  function save() {
    try {
      const dataUrl = canvas.toDataURL("image/png");
      const payload = {
        v: 1,
        savedAt: new Date().toISOString(),
        dataUrl,
      };
      localStorage.setItem("qut-abw-stamp-weather", JSON.stringify(payload));
      toast("Saved");
    } catch {
      toast("Save failed");
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem("qut-abw-stamp-weather");
      if (!raw) {
        toast("Nothing saved");
        return;
      }
      const payload = JSON.parse(raw);
      if (!payload?.dataUrl) {
        toast("Nothing saved");
        return;
      }
      const img = new Image();
      img.onload = () => {
        ctx.globalCompositeOperation = "source-over";
        ctx.drawImage(img, 0, 0, state.w, state.h);
        toast("Loaded");
      };
      img.src = payload.dataUrl;
    } catch {
      toast("Load failed");
    }
  }

  btnClear.addEventListener("click", clearAll);
  btnSave.addEventListener("click", save);
  btnLoad.addEventListener("click", load);

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    state.pointerDown = true;
    state.pointerId = e.pointerId;
    const p = getCanvasPoint(e);
    state.last = p;
    stamp(p.x, p.y, 1);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!state.pointerDown || state.pointerId !== e.pointerId) return;
    const p = getCanvasPoint(e);
    const dx = p.x - state.last.x;
    const dy = p.y - state.last.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 10 * state.dpr) {
      stamp(p.x, p.y, clamp(dist / (26 * state.dpr), 0.6, 2.2));
      state.last = p;
    }
  });

  function pointerEnd(e) {
    if (state.pointerId !== e.pointerId) return;
    state.pointerDown = false;
    state.pointerId = null;
  }
  canvas.addEventListener("pointerup", pointerEnd);
  canvas.addEventListener("pointercancel", pointerEnd);

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === "c") clearAll();
    if (k === "s") save();
    if (k === "l") load();
    if (k === "h") {
      const hidden = hud.style.display === "none";
      hud.style.display = hidden ? "" : "none";
    }
  });

  let lastTs = performance.now();
  function raf(ts) {
    const dt = clamp(ts - lastTs, 0, 40);
    lastTs = ts;
    step(dt);
    requestAnimationFrame(raf);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();
  requestAnimationFrame(raf);
})();
