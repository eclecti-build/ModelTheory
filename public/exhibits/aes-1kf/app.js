(() => {
  "use strict";

  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

  const canvas = /** @type {HTMLCanvasElement} */ ($("sky"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: true }));

  const elNewSky = /** @type {HTMLButtonElement} */ ($("newSky"));
  const elResetView = /** @type {HTMLButtonElement} */ ($("resetView"));
  const elConnect = /** @type {HTMLInputElement} */ ($("connectMode"));

  const elDensity = /** @type {HTMLInputElement} */ ($("density"));
  const elGlow = /** @type {HTMLInputElement} */ ($("glow"));
  const elTwinkle = /** @type {HTMLInputElement} */ ($("twinkle"));
  const elMeteors = /** @type {HTMLInputElement} */ ($("meteors"));

  const elHint = $("hint");
  const elNamePanel = $("namePanel");
  const elStarName = /** @type {HTMLInputElement} */ ($("starName"));
  const elSaveName = /** @type {HTMLButtonElement} */ ($("saveName"));
  const elCancelName = /** @type {HTMLButtonElement} */ ($("cancelName"));

  const STORAGE_KEY = "aes-1kf:pocket-planetarium:v1";

  /** @param {string} s */
  function clampText(s) {
    const t = s.replace(/\s+/g, " ").trim();
    return t.slice(0, 24);
  }

  /** @param {number} a */
  function clamp01(a) {
    return Math.max(0, Math.min(1, a));
  }

  /** @param {number} a @param {number} b @param {number} t */
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function makeSeed() {
    const u = new Uint32Array(2);
    crypto.getRandomValues(u);
    return (u[0] ^ (u[1] << 1)) >>> 0;
  }

  /** @param {number} a */
  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** @param {number} yaw @param {number} pitch @param {number} x @param {number} y @param {number} z */
  function rotateYawPitch(yaw, pitch, x, y, z) {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cx = Math.cos(pitch);
    const sx = Math.sin(pitch);

    // yaw around y
    const x1 = cy * x + sy * z;
    const y1 = y;
    const z1 = -sy * x + cy * z;

    // pitch around x
    const x2 = x1;
    const y2 = cx * y1 - sx * z1;
    const z2 = sx * y1 + cx * z1;

    return { x: x2, y: y2, z: z2 };
  }

  /** @param {number} r @param {number} g @param {number} b @param {number} a */
  function rgba(r, g, b, a) {
    return `rgba(${r|0},${g|0},${b|0},${a})`;
  }

  function readSaved() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== "object") return null;
      return obj;
    } catch {
      return null;
    }
  }

  /** @param {any} obj */
  function writeSaved(obj) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    } catch {
      // ignore
    }
  }

  const saved = readSaved() || {};

  const state = {
    seed: typeof saved.seed === "number" ? saved.seed >>> 0 : makeSeed(),
    density: typeof saved.density === "number" ? saved.density : 1100,
    glow: typeof saved.glow === "number" ? saved.glow : 60,
    twinkle: typeof saved.twinkle === "number" ? saved.twinkle : 55,
    meteors: typeof saved.meteors === "number" ? saved.meteors : 22,
    yaw: typeof saved.yaw === "number" ? saved.yaw : 0,
    pitch: typeof saved.pitch === "number" ? saved.pitch : 0,
    connectMode: !!saved.connectMode,
    names: (saved.names && typeof saved.names === "object") ? saved.names : {},
    path: Array.isArray(saved.path) ? saved.path : [],
  };

  elDensity.value = String(Math.max(250, Math.min(2200, state.density)));
  elGlow.value = String(Math.max(0, Math.min(100, state.glow)));
  elTwinkle.value = String(Math.max(0, Math.min(100, state.twinkle)));
  elMeteors.value = String(Math.max(0, Math.min(100, state.meteors)));
  elConnect.checked = state.connectMode;

  /** @type {{id:number, x:number, y:number, z:number, mag:number, tint:number, tw:number}[]} */
  let stars = [];
  /** @type {Map<number, {sx:number, sy:number, r:number, depth:number}>} */
  let projected = new Map();

  /** @type {{x:number,y:number,vx:number,vy:number,life:number,age:number,w:number}[]} */
  let streaks = [];

  let w = 0;
  let h = 0;
  let dpr = 1;
  let scale = 1;

  let lastT = performance.now();
  let needsRegen = true;
  let saveTimer = /** @type {number | null} */ (null);

  /** @type {number | null} */
  let namingId = null;

  function scheduleSave() {
    if (saveTimer != null) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      writeSaved({
        seed: state.seed,
        density: state.density,
        glow: state.glow,
        twinkle: state.twinkle,
        meteors: state.meteors,
        yaw: state.yaw,
        pitch: state.pitch,
        connectMode: state.connectMode,
        names: state.names,
        path: state.path,
      });
    }, 180);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, rect.width);
    h = Math.max(1, rect.height);
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = Math.min(w, h) * 0.52;
  }

  function regenStars() {
    const count = Math.max(250, Math.min(2200, Math.round(state.density)));
    const rng = mulberry32(state.seed);
    const out = [];
    for (let i = 0; i < count; i++) {
      const u = rng();
      const v = rng();
      const z = u * 2 - 1;
      const a = v * Math.PI * 2;
      const r = Math.sqrt(Math.max(0, 1 - z * z));
      const x = r * Math.cos(a);
      const y = r * Math.sin(a);

      const mag = Math.pow(rng(), 2.25);
      const tint = rng();
      const tw = rng() * Math.PI * 2;
      out.push({ id: i + 1, x, y, z, mag, tint, tw });
    }
    stars = out;
    needsRegen = false;
  }

  /** @param {number} t */
  function maybeSpawnMeteor(t) {
    const amt = clamp01(state.meteors / 100);
    if (amt <= 0) return;
    const dt = Math.min(0.05, (t - lastT) / 1000);
    const p = amt * dt * 2.8;
    if (Math.random() > p) return;

    const edge = Math.random();
    let x = 0, y = 0;
    if (edge < 0.25) { x = -20; y = Math.random() * h; }
    else if (edge < 0.5) { x = w + 20; y = Math.random() * h; }
    else if (edge < 0.75) { x = Math.random() * w; y = -20; }
    else { x = Math.random() * w; y = h + 20; }

    const ang = (Math.random() * 0.8 + 0.2) * Math.PI;
    const dir = (edge < 0.5) ? (edge < 0.25 ? 1 : -1) : (Math.random() < 0.5 ? 1 : -1);
    const vx = Math.cos(ang) * dir;
    const vy = Math.sin(ang) * (edge < 0.75 ? 1 : -1);

    const speed = lerp(700, 1400, Math.random());
    streaks.push({
      x,
      y,
      vx: vx * speed,
      vy: vy * speed,
      life: lerp(0.35, 0.8, Math.random()),
      age: 0,
      w: lerp(1.2, 2.6, Math.random()),
    });
    if (streaks.length > 12) streaks.shift();
  }

  function drawBackground() {
    ctx.clearRect(0, 0, w, h);

    const g = ctx.createRadialGradient(w * 0.22, h * 0.18, 10, w * 0.22, h * 0.18, Math.max(w, h) * 0.9);
    g.addColorStop(0, "rgba(120,135,255,.07)");
    g.addColorStop(0.45, "rgba(110,90,255,.05)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const g2 = ctx.createRadialGradient(w * 0.86, h * 0.72, 10, w * 0.86, h * 0.72, Math.max(w, h) * 0.9);
    g2.addColorStop(0, "rgba(210,120,255,.055)");
    g2.addColorStop(0.55, "rgba(120,120,255,.03)");
    g2.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);
  }

  /** @param {number} t */
  function drawStars(t) {
    projected.clear();
    const cx = w / 2;
    const cy = h / 2;

    const glowAmt = clamp01(state.glow / 100);
    const twAmt = clamp01(state.twinkle / 100);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    for (const s of stars) {
      const v = rotateYawPitch(state.yaw, state.pitch, s.x, s.y, s.z);

      // Depth in [0.2..2.2] roughly. Closer means larger.
      const depth = v.z + 1.2;
      if (depth <= 0.18) continue;

      const persp = 1 / depth;
      const sx = cx + v.x * scale * persp;
      const sy = cy + v.y * scale * persp;

      if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;

      const bright = 1 - s.mag;
      const tw = (1 - twAmt) + twAmt * (0.72 + 0.28 * Math.sin(t * 0.0018 + s.tw));
      const a = clamp01((0.08 + 0.92 * bright) * tw);

      const size = (0.55 + 2.35 * Math.pow(bright, 1.7)) * (0.55 + 0.75 * persp);
      const r = size;

      const warm = s.tint;
      const cr = lerp(190, 255, warm);
      const cg = lerp(215, 240, warm);
      const cb = lerp(255, 205, warm);

      // core
      ctx.fillStyle = rgba(cr, cg, cb, a);
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();

      if (glowAmt > 0.02) {
        const gr = r * lerp(2.2, 5.6, glowAmt) * (0.7 + 0.5 * bright);
        const gg = ctx.createRadialGradient(sx, sy, 0, sx, sy, gr);
        gg.addColorStop(0, rgba(cr, cg, cb, a * lerp(0.35, 0.7, glowAmt)));
        gg.addColorStop(0.6, rgba(cr, cg, cb, a * lerp(0.06, 0.14, glowAmt)));
        gg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.arc(sx, sy, gr, 0, Math.PI * 2);
        ctx.fill();
      }

      projected.set(s.id, { sx, sy, r: Math.max(4, r * 2.2), depth });
    }

    ctx.restore();
  }

  function drawConstellation() {
    const path = state.path;
    if (!Array.isArray(path) || path.length < 2) return;

    ctx.save();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "rgba(210,220,255,.42)";
    ctx.shadowColor = "rgba(170,190,255,.25)";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    let moved = false;
    for (let i = 0; i < path.length; i++) {
      const p = projected.get(path[i]);
      if (!p) continue;
      if (!moved) {
        ctx.moveTo(p.sx, p.sy);
        moved = true;
      } else {
        ctx.lineTo(p.sx, p.sy);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawNames() {
    const keys = Object.keys(state.names || {});
    if (keys.length === 0) return;

    ctx.save();
    ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, IBM Plex Sans, Arial, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(245,246,255,.92)";

    for (const k of keys) {
      const id = Number(k);
      if (!Number.isFinite(id)) continue;
      const name = String(state.names[k] || "").trim();
      if (!name) continue;
      const p = projected.get(id);
      if (!p) continue;

      const pad = 5;
      const x = p.sx + 10;
      const y = p.sy - 12;
      const metrics = ctx.measureText(name);
      const bw = Math.ceil(metrics.width + pad * 2);
      const bh = 18;

      ctx.fillStyle = "rgba(10,12,28,.62)";
      ctx.strokeStyle = "rgba(255,255,255,.10)";
      ctx.lineWidth = 1;
      roundRect(ctx, x, y, bw, bh, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "rgba(245,246,255,.92)";
      ctx.fillText(name, x + pad, y + bh / 2);
    }

    ctx.restore();
  }

  /** @param {CanvasRenderingContext2D} c @param {number} x @param {number} y @param {number} w @param {number} h @param {number} r */
  function roundRect(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  /** @param {number} t */
  function drawMeteors(t) {
    if (streaks.length === 0) return;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    const next = [];
    for (const m of streaks) {
      const dt = Math.min(0.05, (t - lastT) / 1000);
      const age = m.age + dt;
      if (age > m.life) continue;

      const x2 = m.x + m.vx * age;
      const y2 = m.y + m.vy * age;

      const tail = lerp(90, 180, clamp01((m.life - age) / m.life));
      const len = Math.hypot(m.vx, m.vy) || 1;
      const tx = (m.vx / len) * tail;
      const ty = (m.vy / len) * tail;

      const fade = clamp01(1 - age / m.life);
      const g = ctx.createLinearGradient(x2 - tx, y2 - ty, x2, y2);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(0.55, `rgba(220,230,255,${0.07 * fade})`);
      g.addColorStop(1, `rgba(250,252,255,${0.38 * fade})`);
      ctx.strokeStyle = g;
      ctx.lineWidth = m.w;
      ctx.beginPath();
      ctx.moveTo(x2 - tx, y2 - ty);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      next.push({ ...m, age });
    }

    streaks = next;
    ctx.restore();
  }

  function setHint(text) {
    if (!elHint) return;
    elHint.textContent = text;
  }

  function openNamePanel(id) {
    namingId = id;
    const existing = clampText(String(state.names[String(id)] || ""));
    elStarName.value = existing;
    elNamePanel.hidden = false;
    elStarName.focus();
    elStarName.select();
    setHint("Type a name, then press Save.");
  }

  function closeNamePanel() {
    namingId = null;
    elNamePanel.hidden = true;
    elStarName.value = "";
    setHint(elConnect.checked ? "Tip: Click a few stars to draw a constellation." : "Tip: Click a star to name it.");
  }

  function saveName() {
    if (namingId == null) return;
    const name = clampText(elStarName.value);
    const key = String(namingId);
    if (name) state.names[key] = name;
    else delete state.names[key];
    scheduleSave();
    closeNamePanel();
  }

  function clearPathIfTooLong() {
    if (state.path.length > 24) state.path = state.path.slice(-24);
  }

  /** @param {number} x @param {number} y */
  function pickStar(x, y) {
    let best = { id: 0, d2: Infinity };
    for (const [id, p] of projected.entries()) {
      const dx = x - p.sx;
      const dy = y - p.sy;
      const d2 = dx * dx + dy * dy;
      const hit = Math.max(10, p.r);
      if (d2 < hit * hit && d2 < best.d2) best = { id, d2 };
    }
    return best.id || null;
  }

  function connectToggleHint() {
    setHint(elConnect.checked ? "Tip: Click a few stars to draw a constellation." : "Tip: Click a star to name it.");
  }

  // Events
  elNewSky.addEventListener("click", () => {
    state.seed = makeSeed();
    state.names = {};
    state.path = [];
    needsRegen = true;
    scheduleSave();
    setHint("New sky. Drag to look around.");
  });

  elResetView.addEventListener("click", () => {
    state.yaw = 0;
    state.pitch = 0;
    scheduleSave();
  });

  elConnect.addEventListener("change", () => {
    state.connectMode = elConnect.checked;
    if (!state.connectMode) state.path = [];
    scheduleSave();
    connectToggleHint();
  });

  elDensity.addEventListener("input", () => {
    state.density = Number(elDensity.value);
    needsRegen = true;
    scheduleSave();
  });
  elGlow.addEventListener("input", () => {
    state.glow = Number(elGlow.value);
    scheduleSave();
  });
  elTwinkle.addEventListener("input", () => {
    state.twinkle = Number(elTwinkle.value);
    scheduleSave();
  });
  elMeteors.addEventListener("input", () => {
    state.meteors = Number(elMeteors.value);
    scheduleSave();
  });

  elSaveName.addEventListener("click", saveName);
  elCancelName.addEventListener("click", closeNamePanel);
  elStarName.addEventListener("keydown", (e) => {
    if (e.key === "Enter") saveName();
    if (e.key === "Escape") closeNamePanel();
  });

  let drag = {
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
  };

  canvas.addEventListener("pointerdown", (e) => {
    if (!canvas.isConnected) return;
    if (e.button !== 0) return;
    if (!elNamePanel.hidden) closeNamePanel();
    drag.active = true;
    drag.moved = false;
    drag.startX = e.clientX;
    drag.startY = e.clientY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!drag.active) return;
    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    if (Math.abs(e.clientX - drag.startX) + Math.abs(e.clientY - drag.startY) > 3) drag.moved = true;

    const speed = 0.0042;
    state.yaw += dx * speed;
    state.pitch += dy * speed;
    state.pitch = Math.max(-1.25, Math.min(1.25, state.pitch));
  });

  canvas.addEventListener("pointerup", (e) => {
    if (!drag.active) return;
    drag.active = false;
    canvas.releasePointerCapture(e.pointerId);
    scheduleSave();

    if (drag.moved) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const id = pickStar(x, y);
    if (id == null) return;

    if (state.connectMode) {
      if (state.path.length > 0 && state.path[state.path.length - 1] === id) {
        state.path = [];
        setHint("Cleared. Pick a new first star.");
      } else {
        state.path.push(id);
        clearPathIfTooLong();
        setHint(`Connected ${state.path.length} star${state.path.length === 1 ? "" : "s"}.`);
      }
      scheduleSave();
      return;
    }

    openNamePanel(id);
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !elNamePanel.hidden) closeNamePanel();
    if (e.key.toLowerCase() === "c" && (e.ctrlKey || e.metaKey)) return;
    if (e.key.toLowerCase() === "c" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      elConnect.checked = !elConnect.checked;
      state.connectMode = elConnect.checked;
      if (!state.connectMode) state.path = [];
      scheduleSave();
      connectToggleHint();
    }
  });

  // Resize
  const ro = new ResizeObserver(() => resize());
  ro.observe(document.body);
  resize();

  // Main loop
  function frame(t) {
    if (needsRegen) regenStars();

    drawBackground();
    maybeSpawnMeteor(t);
    drawStars(t);
    drawConstellation();
    drawNames();
    drawMeteors(t);

    lastT = t;
    requestAnimationFrame(frame);
  }

  connectToggleHint();
  requestAnimationFrame(frame);
})();

