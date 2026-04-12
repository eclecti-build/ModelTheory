(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const canvas = $("c");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });

  const ui = {
    mass: $("mass"),
    trails: $("trails"),
    pause: $("pause"),
    seed: $("seed"),
    clear: $("clear"),
    help: $("help"),
    helpBox: $("helpBox"),
    hud: $("hud"),
    cap: $("cap"),
  };

  const CAP = 40;
  ui.cap.textContent = String(CAP);

  const palette = [
    "#7CF6D4",
    "#9FA8FF",
    "#FFD68A",
    "#FF7DA7",
    "#9BFF93",
    "#B9A7FF",
  ];

  const state = {
    bodies: [],
    w: 1,
    h: 1,
    dpr: 1,
    pointer: {
      down: false,
      startX: 0,
      startY: 0,
      x: 0,
      y: 0,
      moved: false,
    },
    lastT: performance.now(),
    paused: false,
    trails: true,
    message: "",
    msgUntil: 0,
    clears: 0,
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function rand(a = 0, b = 1) {
    return a + Math.random() * (b - a);
  }

  function pick(arr) {
    return arr[(Math.random() * arr.length) | 0];
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    if (!state.trails) ctx.clearRect(0, 0, state.w, state.h);
  }

  window.addEventListener("resize", resize, { passive: true });

  function makeBody(x, y, mass, vx, vy, pinned = false) {
    const m = clamp(mass, 1, 60);
    const r = 2 + Math.sqrt(m) * 1.35;
    return {
      id: (Math.random().toString(16).slice(2) + Date.now().toString(16)).slice(0, 12),
      x,
      y,
      vx,
      vy,
      ax: 0,
      ay: 0,
      m,
      r,
      pinned,
      color: pick(palette),
      t: 0,
    };
  }

  function centerMass() {
    let mx = 0;
    let my = 0;
    let tm = 0;
    for (const b of state.bodies) {
      tm += b.m;
      mx += b.x * b.m;
      my += b.y * b.m;
    }
    if (!tm) return { x: state.w / 2, y: state.h / 2, m: 0 };
    return { x: mx / tm, y: my / tm, m: tm };
  }

  function softWrap(b) {
    const pad = Math.max(60, b.r * 6);
    if (b.x < -pad) b.x = state.w + pad;
    if (b.x > state.w + pad) b.x = -pad;
    if (b.y < -pad) b.y = state.h + pad;
    if (b.y > state.h + pad) b.y = -pad;
  }

  function step(dt) {
    const bodies = state.bodies;
    const n = bodies.length;
    if (n === 0) return;

    const G = 420; // tuned for pixels
    const soft = 28; // softening length
    const soft2 = soft * soft;

    for (let i = 0; i < n; i++) {
      const bi = bodies[i];
      bi.ax = 0;
      bi.ay = 0;
    }

    for (let i = 0; i < n; i++) {
      const bi = bodies[i];
      for (let j = i + 1; j < n; j++) {
        const bj = bodies[j];
        const dx = bj.x - bi.x;
        const dy = bj.y - bi.y;
        const d2 = dx * dx + dy * dy + soft2;
        const invD = 1 / Math.sqrt(d2);
        const invD3 = invD * invD * invD;
        const f = G * invD3;

        const ax = dx * f * bj.m;
        const ay = dy * f * bj.m;
        const bx = -dx * f * bi.m;
        const by = -dy * f * bi.m;

        if (!bi.pinned) {
          bi.ax += ax;
          bi.ay += ay;
        }
        if (!bj.pinned) {
          bj.ax += bx;
          bj.ay += by;
        }
      }
    }

    const damp = 0.999;
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      b.t += dt;
      if (b.pinned) continue;
      b.vx = (b.vx + b.ax * dt) * damp;
      b.vy = (b.vy + b.ay * dt) * damp;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      softWrap(b);
    }

    mergeClosePairs();
  }

  function mergeClosePairs() {
    const bodies = state.bodies;
    if (bodies.length < 2) return;

    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (a.pinned) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (b.pinned) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const rr = (a.r + b.r) * 0.68;
        if (dx * dx + dy * dy > rr * rr) continue;

        const m = a.m + b.m;
        const x = (a.x * a.m + b.x * b.m) / m;
        const y = (a.y * a.m + b.y * b.m) / m;
        const vx = (a.vx * a.m + b.vx * b.m) / m;
        const vy = (a.vy * a.m + b.vy * b.m) / m;

        const keep = a.m >= b.m ? a : b;
        const dropIdx = keep === a ? j : i;
        keep.x = x;
        keep.y = y;
        keep.vx = vx * 0.98;
        keep.vy = vy * 0.98;
        keep.m = m;
        keep.r = 2 + Math.sqrt(m) * 1.35;
        keep.color = keep.color;

        bodies.splice(dropIdx, 1);
        if (dropIdx <= i) i--;
        j--;
      }
    }
  }

  function clearAll() {
    state.bodies = [];
    state.clears++;
    if (!state.trails) ctx.clearRect(0, 0, state.w, state.h);
    flash("Cleared.");
    save();
  }

  function sprinkle() {
    if (state.bodies.length >= CAP) {
      flash(`Max bodies reached (${CAP}). Clear first.`);
      return;
    }
    const count = clamp(4 + (Math.random() * 7) | 0, 3, 10);
    const cm = centerMass();
    const cx = cm.m ? cm.x : state.w / 2;
    const cy = cm.m ? cm.y : state.h / 2;

    for (let i = 0; i < count; i++) {
      if (state.bodies.length >= CAP) break;
      const r = rand(40, Math.min(state.w, state.h) * 0.32);
      const ang = rand(0, Math.PI * 2);
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      const m = rand(2, 18);
      const speed = rand(40, 140) / Math.sqrt(Math.max(1, r / 80));
      const vx = -Math.sin(ang) * speed + rand(-20, 20);
      const vy = Math.cos(ang) * speed + rand(-20, 20);
      state.bodies.push(makeBody(x, y, m, vx, vy));
    }
    flash("Sprinkled.");
    save();
  }

  function flash(msg, ms = 1400) {
    state.message = msg;
    state.msgUntil = performance.now() + ms;
  }

  function fmt(n) {
    return n.toFixed(0);
  }

  function draw(t) {
    const now = t;
    const dt = clamp((now - state.lastT) / 1000, 0, 1 / 20);
    state.lastT = now;

    state.paused = !!ui.pause.checked;
    state.trails = !!ui.trails.checked;

    if (!state.trails) {
      ctx.clearRect(0, 0, state.w, state.h);
    } else {
      ctx.fillStyle = "rgba(7,10,18,0.08)";
      ctx.fillRect(0, 0, state.w, state.h);
    }

    if (!state.paused) step(dt);

    const cm = centerMass();
    drawFieldHint(cm);
    drawBodies();
    drawDragVector();
    drawHud(cm);

    requestAnimationFrame(draw);
  }

  function drawFieldHint(cm) {
    if (state.bodies.length < 2) return;
    const x = cm.x;
    const y = cm.y;
    const r = clamp(Math.sqrt(cm.m) * 2.2, 20, 180);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(124,246,212,0.10)");
    g.addColorStop(1, "rgba(124,246,212,0.00)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBodies() {
    for (const b of state.bodies) {
      const pulse = 0.45 + 0.55 * Math.sin(b.t * 1.1);
      const glow = clamp(b.r * 2.2, 10, 44);

      const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, glow);
      g.addColorStop(0, `${b.color}55`);
      g.addColorStop(1, `${b.color}00`);

      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, glow, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(255,255,255,0.10)";
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 1.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * (0.92 + 0.04 * pulse), 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.22, b.y - b.r * 0.22, b.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawDragVector() {
    if (!state.pointer.down) return;
    const { startX, startY, x, y } = state.pointer;
    const dx = x - startX;
    const dy = y - startY;
    const mag = Math.hypot(dx, dy);
    if (mag < 2) return;

    const k = 0.9;
    const ax = startX;
    const ay = startY;
    const bx = startX + dx * k;
    const by = startY + dy * k;

    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();

    const ang = Math.atan2(by - ay, bx - ax);
    const head = 10;
    ctx.fillStyle = "rgba(255,255,255,0.70)";
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - Math.cos(ang - 0.5) * head, by - Math.sin(ang - 0.5) * head);
    ctx.lineTo(bx - Math.cos(ang + 0.5) * head, by - Math.sin(ang + 0.5) * head);
    ctx.closePath();
    ctx.fill();

    const speed = mag * 1.35;
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial";
    ctx.fillText(`speed ${fmt(speed)}`, bx + 10, by + 4);
  }

  function drawHud(cm) {
    const n = state.bodies.length;
    const paused = state.paused ? "Paused" : "Running";
    const msg = performance.now() < state.msgUntil ? ` ${state.message}` : "";
    const hint =
      n === 0
        ? "Click and drag to launch."
        : n === 1
          ? "Add another. Two can orbit."
          : "Try small drags near the center.";
    ui.hud.textContent = `${paused}. Bodies: ${n}/${CAP}. ${hint}${msg}`;

    if (n > 0 && state.clears === 0) {
      const near =
        Math.hypot(cm.x - state.w / 2, cm.y - state.h / 2) < Math.min(state.w, state.h) * 0.12;
      if (!near && n >= 10) flash("If it drifts off, clear and start gentler.", 1800);
    }
  }

  function toCanvasXY(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left);
    const y = (ev.clientY - rect.top);
    return { x, y };
  }

  function onDown(ev) {
    if (ev.button !== undefined && ev.button !== 0) return;
    const p = toCanvasXY(ev);
    state.pointer.down = true;
    state.pointer.moved = false;
    state.pointer.startX = p.x;
    state.pointer.startY = p.y;
    state.pointer.x = p.x;
    state.pointer.y = p.y;
  }

  function onMove(ev) {
    if (!state.pointer.down) return;
    const p = toCanvasXY(ev);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    if (Math.hypot(p.x - state.pointer.startX, p.y - state.pointer.startY) > 3) {
      state.pointer.moved = true;
    }
  }

  function onUp(ev) {
    if (!state.pointer.down) return;
    state.pointer.down = false;
    const p = toCanvasXY(ev);
    state.pointer.x = p.x;
    state.pointer.y = p.y;

    const dx = state.pointer.x - state.pointer.startX;
    const dy = state.pointer.y - state.pointer.startY;
    const mag = Math.hypot(dx, dy);
    if (mag < 2) {
      if (state.bodies.length === 0) flash("Drag a bit to launch.", 1400);
      return;
    }

    if (state.bodies.length >= CAP) {
      flash(`Max bodies reached (${CAP}). Clear first.`, 1600);
      return;
    }

    const mass = Number(ui.mass.value || 10);
    const speed = mag * 1.35;
    const ang = Math.atan2(dy, dx);
    const vx = Math.cos(ang) * speed;
    const vy = Math.sin(ang) * speed;

    // Throw opposite of drag for a slingshot feel
    const b = makeBody(state.pointer.startX, state.pointer.startY, mass, -vx, -vy);
    state.bodies.push(b);
    save();
  }

  function toggleHelp(force) {
    const open = force ?? ui.helpBox.hidden;
    ui.helpBox.hidden = !open;
    ui.help.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function save() {
    try {
      const slim = state.bodies.map((b) => ({
        x: b.x,
        y: b.y,
        vx: b.vx,
        vy: b.vy,
        m: b.m,
        color: b.color,
        t: b.t,
      }));
      localStorage.setItem("ytm-qde.orbitSketch.v1", JSON.stringify({ bodies: slim }));
    } catch {
      // ignore
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem("ytm-qde.orbitSketch.v1");
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.bodies)) return;
      state.bodies = parsed.bodies
        .slice(0, CAP)
        .map((b) => makeBody(b.x, b.y, b.m, b.vx, b.vy, false));
      for (let i = 0; i < state.bodies.length; i++) {
        const bb = state.bodies[i];
        const src = parsed.bodies[i];
        if (src && typeof src.color === "string") bb.color = src.color;
        if (src && typeof src.t === "number") bb.t = src.t;
      }
      if (state.bodies.length) flash("Loaded last session.", 1200);
    } catch {
      // ignore
    }
  }

  function key(ev) {
    if (ev.key === "h" || ev.key === "H") toggleHelp();
    if (ev.key === "c" || ev.key === "C") clearAll();
    if (ev.key === "p" || ev.key === "P") {
      ui.pause.checked = !ui.pause.checked;
    }
    if (ev.key === "t" || ev.key === "T") {
      ui.trails.checked = !ui.trails.checked;
    }
  }

  // Bind UI
  ui.seed.addEventListener("click", sprinkle);
  ui.clear.addEventListener("click", clearAll);
  ui.help.addEventListener("click", () => toggleHelp());
  ui.helpBox.addEventListener("click", (ev) => {
    if (ev.target === ui.helpBox) toggleHelp(false);
  });
  window.addEventListener("keydown", key);

  // Pointer
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", () => (state.pointer.down = false));
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  resize();
  load();
  requestAnimationFrame(draw);
})();
