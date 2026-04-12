(() => {
  const canvas = document.getElementById("stage");
  const undoBtn = document.getElementById("undoBtn");
  const clearBtn = document.getElementById("clearBtn");
  const sleepBtn = document.getElementById("sleepBtn");
  const metaText = document.getElementById("metaText");

  if (!(canvas instanceof HTMLCanvasElement)) return;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const DPR = Math.min(2, window.devicePixelRatio || 1);
  const KEY = "q4z-hgl_gesture_fossils_v2";

  const st = {
    w: 0,
    h: 0,
    t0: performance.now(),
    down: false,
    points: [],
    fossils: [],
    dreamOn: true,
    lastInputAt: performance.now(),
    idleGhost: null,
    msg: "",
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hash32(n) {
    let x = n | 0;
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b);
    x ^= x >>> 16;
    return x >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function fit() {
    const r = canvas.getBoundingClientRect();
    st.w = Math.max(1, Math.floor(r.width));
    st.h = Math.max(1, Math.floor(r.height));
    canvas.width = Math.floor(st.w * DPR);
    canvas.height = Math.floor(st.h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function toNorm(p) {
    return { x: p.x / st.w, y: p.y / st.h, t: p.t };
  }

  function fromNorm(p) {
    return { x: p.x * st.w, y: p.y * st.h, t: p.t };
  }

  function dist(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.hypot(dx, dy);
  }

  function simplify(pts, minDistPx) {
    if (pts.length <= 2) return pts.slice();
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      if (dist(pts[i], out[out.length - 1]) >= minDistPx) out.push(pts[i]);
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  function safeLoad() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((f) => f && Array.isArray(f.pts) && typeof f.t === "number")
        .slice(-28);
    } catch {
      return [];
    }
  }

  function safeSave(list) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list.slice(-28)));
      return true;
    } catch {
      return false;
    }
  }

  function setMsg(s) {
    st.msg = s;
    if (metaText) metaText.textContent = s;
  }

  function fossilColor(f) {
    const hue = typeof f.h === "number" ? f.h : (hash32(f.t | 0) % 360);
    const sat = 72;
    const lit = 62;
    return `hsl(${hue} ${sat}% ${lit}%)`;
  }

  function fossilWidth(f) {
    const w = typeof f.w === "number" ? f.w : 1.6;
    return clamp(w, 0.9, 3.0);
  }

  function makeFossil(pointsPx) {
    const now = Date.now();
    const h = (hash32(now) % 360) | 0;
    const w = lerp(1.2, 2.6, (hash32(now + 77) % 1000) / 1000);
    const pts = pointsPx.map(toNorm);
    return { t: now, h, w, pts };
  }

  function undo() {
    if (!st.fossils.length) return;
    st.fossils.pop();
    safeSave(st.fossils);
    setMsg(st.fossils.length ? "Undone." : "Nothing left in the archive.");
  }

  function clearAll() {
    st.fossils = [];
    safeSave(st.fossils);
    setMsg("Archive cleared.");
  }

  function toggleDream() {
    st.dreamOn = !st.dreamOn;
    if (sleepBtn) sleepBtn.textContent = st.dreamOn ? "Dream: On" : "Dream: Off";
    st.idleGhost = null;
    setMsg(st.dreamOn ? "It drifts when you stop." : "Stillness stays still.");
  }

  function buildGhost(now) {
    if (st.fossils.length < 2) return null;
    const seed = hash32((now / 1000) | 0) ^ hash32(st.fossils.length * 999);
    const rnd = mulberry32(seed);
    const a = st.fossils[(rnd() * st.fossils.length) | 0];
    const b = st.fossils[(rnd() * st.fossils.length) | 0];
    const pa = a.pts.map(fromNorm);
    const pb = b.pts.map(fromNorm);
    const n = clamp(Math.floor(lerp(60, 160, rnd())), 40, 200);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const ia = Math.floor(t * (pa.length - 1));
      const ib = Math.floor(t * (pb.length - 1));
      const ra = pa[clamp(ia, 0, pa.length - 1)];
      const rb = pb[clamp(ib, 0, pb.length - 1)];
      const mix = 0.35 + 0.5 * rnd();
      const x = lerp(ra.x, rb.x, mix) + (rnd() - 0.5) * st.w * 0.02;
      const y = lerp(ra.y, rb.y, 1 - mix) + (rnd() - 0.5) * st.h * 0.02;
      pts.push({ x, y, t: now });
    }
    const hue = (hash32(seed) % 360) | 0;
    return { bornAt: now, hue, pts };
  }

  function drawStroke(pts, strokeStyle, width, alpha, dash) {
    if (pts.length < 2) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.restore();
  }

  function background() {
    ctx.fillStyle = "rgb(11 10 15)";
    ctx.fillRect(0, 0, st.w, st.h);

    // A faint vignette for depth
    const g = ctx.createRadialGradient(st.w * 0.5, st.h * 0.45, 10, st.w * 0.5, st.h * 0.45, Math.max(st.w, st.h) * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.45)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, st.w, st.h);
  }

  function render(now) {
    background();

    // Archive
    const depth = st.fossils.length;
    for (let i = 0; i < depth; i++) {
      const f = st.fossils[i];
      const pts = f.pts.map(fromNorm);
      const age = (now - st.t0) * 0.001 + i * 0.17;
      const driftX = Math.sin(age * 0.23 + i * 0.9) * st.w * 0.004;
      const driftY = Math.cos(age * 0.19 + i * 1.1) * st.h * 0.004;
      const shifted = pts.map((p) => ({ x: p.x + driftX, y: p.y + driftY, t: p.t }));
      const a = clamp(0.10 + (i / Math.max(1, depth - 1)) * 0.16, 0.10, 0.26);
      drawStroke(shifted, fossilColor(f), fossilWidth(f), a, null);
    }

    // Current live stroke
    if (st.points.length >= 2) {
      const hot = `hsl(${(hash32(st.points[0].t | 0) % 360) | 0} 82% 70%)`;
      drawStroke(st.points, hot, 2.6, 0.95, null);
      drawStroke(st.points, "rgba(255,255,255,0.20)", 6.8, 0.16, null);
    }

    // Idle dream ghost
    if (st.idleGhost && st.dreamOn) {
      const life = (now - st.idleGhost.bornAt) / 1000;
      const alpha = clamp(0.26 - life * 0.05, 0, 0.26);
      const col = `hsl(${st.idleGhost.hue} 80% 70%)`;
      drawStroke(st.idleGhost.pts, col, 1.8, alpha, [3, 7]);
      if (life > 6) st.idleGhost = null;
    }

    // Meta
    if (metaText) {
      const n = st.fossils.length;
      const idle = (now - st.lastInputAt) / 1000;
      const cap = 28;
      const extra = st.msg ? ` ${st.msg}` : "";
      metaText.textContent = `${n} fossil${n === 1 ? "" : "s"} (max ${cap}). Idle ${idle.toFixed(1)}s.${extra}`;
    }
  }

  function pointerPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() };
  }

  function onDown(e) {
    st.down = true;
    st.lastInputAt = performance.now();
    st.idleGhost = null;
    st.points = [];
    const p = pointerPos(e);
    st.points.push(p);
    canvas.setPointerCapture?.(e.pointerId);
    setMsg("");
  }

  function onMove(e) {
    st.lastInputAt = performance.now();
    if (!st.down) return;
    const p = pointerPos(e);
    const last = st.points[st.points.length - 1];
    if (!last || dist(p, last) >= 1.5) st.points.push(p);
  }

  function onUp(e) {
    st.lastInputAt = performance.now();
    if (!st.down) return;
    st.down = false;
    const pts = simplify(st.points, 2.6);
    st.points = [];
    if (pts.length < 8) {
      setMsg("Too small. Try a longer line.");
      return;
    }
    const f = makeFossil(pts);
    st.fossils.push(f);
    st.fossils = st.fossils.slice(-28);
    const ok = safeSave(st.fossils);
    setMsg(ok ? "Saved." : "Saved for now. Storage is blocked.");
  }

  function maybeDream(now) {
    if (!st.dreamOn) return;
    if (st.down) return;
    const idle = now - st.lastInputAt;
    if (idle < 1800) return;
    if (st.idleGhost) return;
    st.idleGhost = buildGhost(now);
    if (st.idleGhost) setMsg("It tries to remember you.");
  }

  function bindUI() {
    undoBtn?.addEventListener("click", undo);
    clearBtn?.addEventListener("click", clearAll);
    sleepBtn?.addEventListener("click", toggleDream);

    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (k === "z") undo();
      else if (k === "c") clearAll();
      else if (k === "s") toggleDream();
    });
  }

  function boot() {
    fit();
    st.fossils = safeLoad();
    bindUI();

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);

    window.addEventListener("resize", () => {
      fit();
      st.idleGhost = null;
    });

    setMsg(st.fossils.length ? "Loaded." : "Start drawing.");
    const loop = (now) => {
      maybeDream(now);
      render(now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  boot();
})();

