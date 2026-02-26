(() => {
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });

  const $k = document.getElementById("k");
  const $n = document.getElementById("n");
  const $d = document.getElementById("d");
  const $list = document.getElementById("list");
  const $toast = document.getElementById("toast");

  const $add = document.getElementById("add");
  const $undo = document.getElementById("undo");
  const $reset = document.getElementById("reset");
  const $sound = document.getElementById("sound");

  const TAU = Math.PI * 2;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);

  const fmt = (x) => {
    const ax = Math.abs(x);
    if (ax < 1e-4) return "0";
    const s = x.toFixed(ax < 1 ? 3 : 2);
    return s.replace(/\.?0+$/, "");
  };

  let toastTimer = 0;
  const toast = (msg) => {
    if (!$toast) return;
    $toast.textContent = msg;
    $toast.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => $toast.classList.remove("is-on"), 1600);
  };

  const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  let w = 0,
    h = 0,
    dpr = 1;

  const view = {
    cx: 0,
    cy: 0,
    zoom: 520,
  };

  const resize = () => {
    dpr = DPR();
    w = Math.floor(window.innerWidth);
    h = Math.floor(window.innerHeight);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  window.addEventListener("resize", resize, { passive: true });
  resize();

  const worldToScreen = (p) => {
    return {
      x: (p.x - view.cx) * view.zoom + w * 0.5,
      y: (p.y - view.cy) * view.zoom + h * 0.5,
    };
  };
  const screenToWorld = (p) => {
    return {
      x: (p.x - w * 0.5) / view.zoom + view.cx,
      y: (p.y - h * 0.5) / view.zoom + view.cy,
    };
  };

  const rng = (() => {
    let s = 0x9e3779b9 ^ (Math.random() * 2 ** 32);
    const u32 = () => {
      s |= 0;
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 2 ** 32;
    };
    const n = () => {
      const a = u32() || 1e-9;
      const b = u32() || 1e-9;
      return Math.sqrt(-2 * Math.log(a)) * Math.cos(TAU * b);
    };
    return { u32, n };
  })();

  const bounds = 2.25;
  const POINTS = 3200;

  const points = Array.from({ length: POINTS }, () => {
    const x = (rng.u32() * 2 - 1) * bounds;
    const y = (rng.u32() * 2 - 1) * bounds;
    const jitter = rng.u32();
    return {
      x,
      y,
      a: 1,
      at: 1,
      m: 0,
      j: jitter,
    };
  });

  const constraints = [];
  let lastPointer = { x: 0, y: 0 };

  const dot = (a, b) => a.x * b.x + a.y * b.y;

  const recompute = () => {
    let alive = 0;
    for (const p of points) {
      let ok = true;
      let mm = Infinity;
      for (const c of constraints) {
        const m = p.x * c.nx + p.y * c.ny - c.t;
        mm = Math.min(mm, m);
        if (m < 0) ok = false;
      }
      p.m = mm === Infinity ? 0 : mm;
      p.at = ok ? 1 : 0;
      alive += ok ? 1 : 0;
    }
    updateUI(alive);
    witness = findWitness();
  };

  const updateUI = (alive) => {
    if ($k) $k.textContent = String(constraints.length);
    if ($n) $n.textContent = String(alive);
    if ($d) $d.textContent = `${Math.round((alive / POINTS) * 100)}%`;

    if (!$list) return;
    $list.replaceChildren(
      ...constraints.map((c, i) => {
        const li = document.createElement("li");
        const ax = fmt(c.nx);
        const ay = fmt(c.ny);
        const t = fmt(c.t);
        const sign = c.ny >= 0 ? "+" : "-";
        const aby = fmt(Math.abs(c.ny));
        li.innerHTML = `<code>φ${i + 1}(x,y): ${ax}·x ${sign} ${aby}·y ≥ ${t}</code>`;
        return li;
      })
    );
  };

  const addConstraint = (opts = {}) => {
    const anchor = opts.anchor || lastPointer || { x: view.cx, y: view.cy };
    const theta = rng.u32() * TAU;
    let nx = Math.cos(theta);
    let ny = Math.sin(theta);

    const keep = opts.keep ?? rng.u32() > 0.18;
    const slack = (0.04 + 0.28 * rng.u32()) * (1 + 0.06 * constraints.length);
    const base = anchor.x * nx + anchor.y * ny;
    const t = keep ? base - slack : base + slack;

    const c = { nx, ny, t, theta, keep };
    constraints.push(c);
    recompute();

    if (keep) toast("Constraint added.");
    else toast("Constraint added (it might contradict).");

    audio.pluck(theta, constraints.length, density());
  };

  const undo = () => {
    if (!constraints.length) return;
    constraints.pop();
    recompute();
    toast("Undone.");
    audio.pluck(rng.u32() * TAU, constraints.length + 1, density());
  };

  const reset = () => {
    constraints.length = 0;
    for (const p of points) p.at = 1;
    recompute();
    toast("Reset.");
    audio.pluck(TAU * 0.15, 0, 1);
  };

  const density = () => {
    let alive = 0;
    for (const p of points) alive += p.at > 0.5 ? 1 : 0;
    return alive / POINTS;
  };

  let witness = null;

  const satisfy = (p) => {
    for (const c of constraints) {
      if (p.x * c.nx + p.y * c.ny < c.t - 1e-6) return false;
    }
    return true;
  };

  const findWitness = () => {
    if (!constraints.length) return null;
    const start = lastPointer || { x: view.cx, y: view.cy };
    let p = { x: clamp(start.x, -bounds, bounds), y: clamp(start.y, -bounds, bounds) };
    for (let it = 0; it < 24; it++) {
      let moved = false;
      for (const c of constraints) {
        const v = p.x * c.nx + p.y * c.ny;
        const need = c.t - v;
        if (need > 0) {
          p.x += c.nx * (need + 1e-4);
          p.y += c.ny * (need + 1e-4);
          p.x = clamp(p.x, -bounds, bounds);
          p.y = clamp(p.y, -bounds, bounds);
          moved = true;
        }
      }
      if (!moved) break;
    }
    if (satisfy(p)) return p;

    for (let tries = 0; tries < 36; tries++) {
      p = {
        x: (rng.u32() * 2 - 1) * bounds,
        y: (rng.u32() * 2 - 1) * bounds,
      };
      for (let it = 0; it < 16; it++) {
        for (const c of constraints) {
          const v = p.x * c.nx + p.y * c.ny;
          const need = c.t - v;
          if (need > 0) {
            p.x += c.nx * (need + 6e-4);
            p.y += c.ny * (need + 6e-4);
          }
        }
        p.x = clamp(p.x, -bounds, bounds);
        p.y = clamp(p.y, -bounds, bounds);
      }
      if (satisfy(p)) return p;
    }
    return null;
  };

  const input = {
    down: false,
    id: -1,
    px: 0,
    py: 0,
    vx: 0,
    vy: 0,
  };

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      canvas.setPointerCapture(e.pointerId);
      input.down = true;
      input.id = e.pointerId;
      input.px = e.clientX;
      input.py = e.clientY;
      input.vx = view.cx;
      input.vy = view.cy;

      lastPointer = screenToWorld({ x: e.clientX, y: e.clientY });
      audio.armFromGesture();
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointermove",
    (e) => {
      lastPointer = screenToWorld({ x: e.clientX, y: e.clientY });
      if (!input.down || e.pointerId !== input.id) return;
      const dx = e.clientX - input.px;
      const dy = e.clientY - input.py;
      view.cx = input.vx - dx / view.zoom;
      view.cy = input.vy - dy / view.zoom;
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (e.pointerId === input.id) input.down = false;
    },
    { passive: true }
  );

  canvas.addEventListener(
    "wheel",
    (e) => {
      const p = { x: e.clientX, y: e.clientY };
      const before = screenToWorld(p);
      const z = Math.exp(-e.deltaY * 0.0012);
      view.zoom = clamp(view.zoom * z, 120, 1800);
      const after = screenToWorld(p);
      view.cx += before.x - after.x;
      view.cy += before.y - after.y;
      lastPointer = screenToWorld(p);
    },
    { passive: true }
  );

  const onKey = (e) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === "a") addConstraint();
    if (k === "z") undo();
    if (k === "r") reset();
    if (k === "s") audio.toggle();
  };
  window.addEventListener("keydown", onKey);

  $add?.addEventListener("click", () => addConstraint());
  $undo?.addEventListener("click", () => undo());
  $reset?.addEventListener("click", () => reset());
  $sound?.addEventListener("click", () => audio.toggle());

  const audio = (() => {
    let ctxA = null;
    let master = null;
    let droneG = null;
    let enabled = false;
    let supported = true;

    const updateButton = () => {
      if (!$sound) return;
      $sound.setAttribute("aria-pressed", enabled ? "true" : "false");
      $sound.textContent = enabled ? "Sound on" : "Sound off";
    };

    const ensure = () => {
      if (ctxA) return true;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) throw new Error("no AudioContext");
        ctxA = new AC();

        master = ctxA.createGain();
        master.gain.value = 0.0;
        master.connect(ctxA.destination);

        const filt = ctxA.createBiquadFilter();
        filt.type = "lowpass";
        filt.frequency.value = 900;
        filt.Q.value = 0.7;
        filt.connect(master);

        droneG = ctxA.createGain();
        droneG.gain.value = 0.0;
        droneG.connect(filt);

        const o1 = ctxA.createOscillator();
        o1.type = "sine";
        o1.frequency.value = 55;
        const o2 = ctxA.createOscillator();
        o2.type = "triangle";
        o2.frequency.value = 55.12;

        const det = ctxA.createGain();
        det.gain.value = 0.55;
        o1.connect(det);
        o2.connect(det);
        det.connect(droneG);
        o1.start();
        o2.start();

        updateButton();
        return true;
      } catch {
        supported = false;
        enabled = false;
        updateButton();
        toast("Sound is unavailable here.");
        if ($sound) $sound.disabled = true;
        return false;
      }
    };

    const armFromGesture = async () => {
      if (!supported) return;
      if (!ensure()) return;
      try {
        if (ctxA.state !== "running") await ctxA.resume();
        if (!enabled) {
          enabled = true;
          updateButton();
          toast("Sound on.");
        }
      } catch {
        /* ignore */
      }
    };

    const scale = [0, 3, 5, 7, 10];
    const pluck = (theta, depth, dens) => {
      if (!enabled || !ensure()) return;
      const now = ctxA.currentTime;
      const idx = Math.floor(((theta % TAU) / TAU) * scale.length);
      const semi = scale[clamp(idx, 0, scale.length - 1)];
      const oct = 2 + Math.floor(depth / 4);
      const base = 110 * 2 ** (oct - 2);
      const f = base * 2 ** (semi / 12);

      const o = ctxA.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(f, now);
      o.frequency.exponentialRampToValueAtTime(f * (1.012 + 0.02 * (1 - dens)), now + 0.08);

      const g = ctxA.createGain();
      const v = 0.10 + 0.10 * (1 - dens);
      g.gain.setValueAtTime(0.0, now);
      g.gain.linearRampToValueAtTime(v, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

      o.connect(g);
      g.connect(master);
      o.start(now);
      o.stop(now + 0.32);

      const b = ctxA.createBuffer(1, Math.floor(ctxA.sampleRate * 0.06), ctxA.sampleRate);
      const ch = b.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = (rng.u32() * 2 - 1) * Math.exp(-i / (ch.length * 0.22));
      const n = ctxA.createBufferSource();
      n.buffer = b;
      const ng = ctxA.createGain();
      ng.gain.setValueAtTime(0.0, now);
      ng.gain.linearRampToValueAtTime(0.045, now + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      n.connect(ng);
      ng.connect(master);
      n.start(now);
      n.stop(now + 0.07);
    };

    const tick = (dens) => {
      if (!enabled || !ctxA) return;
      const now = ctxA.currentTime;
      const target = clamp(0.12 + 0.24 * (1 - dens), 0.08, 0.34);
      master.gain.setTargetAtTime(target, now, 0.06);
      const dt = clamp((1 - dens) * 0.95, 0.0, 1.0);
      droneG.gain.setTargetAtTime(0.07 + dt * 0.15, now, 0.09);
    };

    const toggle = () => {
      if (!supported) return;
      if (!ensure()) return;
      enabled = !enabled;
      updateButton();
      toast(enabled ? "Sound on." : "Sound off.");
      if (!enabled && master) master.gain.setTargetAtTime(0.0, ctxA.currentTime, 0.04);
    };

    updateButton();
    return { pluck, tick, toggle, armFromGesture };
  })();

  const drawGrid = (t) => {
    const step = 0.25;
    const r = Math.max(w, h);
    const left = view.cx - (w * 0.5) / view.zoom;
    const right = view.cx + (w * 0.5) / view.zoom;
    const top = view.cy - (h * 0.5) / view.zoom;
    const bottom = view.cy + (h * 0.5) / view.zoom;

    const gx0 = Math.floor(left / step) * step;
    const gx1 = Math.ceil(right / step) * step;
    const gy0 = Math.floor(top / step) * step;
    const gy1 = Math.ceil(bottom / step) * step;

    const fade = clamp((view.zoom - 180) / 520, 0, 1);
    const a = 0.06 * fade;
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(255,255,255,${a})`;
    ctx.beginPath();
    for (let x = gx0; x <= gx1; x += step) {
      const p0 = worldToScreen({ x, y: top });
      const p1 = worldToScreen({ x, y: bottom });
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
    }
    for (let y = gy0; y <= gy1; y += step) {
      const p0 = worldToScreen({ x: left, y });
      const p1 = worldToScreen({ x: right, y });
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
    }
    ctx.stroke();

    const s = Math.sin(t * 0.0007);
    const p = worldToScreen({ x: view.cx, y: view.cy });
    ctx.strokeStyle = `rgba(139,214,255,${0.10 + 0.05 * s})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12 + 2 * s, 0, TAU);
    ctx.stroke();
  };

  const drawConstraints = () => {
    if (!constraints.length) return;
    const L = (Math.max(w, h) / view.zoom) * 1.4;
    for (let i = 0; i < constraints.length; i++) {
      const c = constraints[i];
      const nx = c.nx;
      const ny = c.ny;
      const dx = -ny;
      const dy = nx;
      const base = { x: nx * c.t, y: ny * c.t };

      const a = base.x + dx * L;
      const b = base.y + dy * L;
      const c2 = base.x - dx * L;
      const d2 = base.y - dy * L;

      const p0 = worldToScreen({ x: a, y: b });
      const p1 = worldToScreen({ x: c2, y: d2 });

      const tt = i / Math.max(1, constraints.length - 1);
      const hue = lerp(205, 315, smooth(tt));
      const alpha = 0.30 - 0.18 * (i / (constraints.length + 3));

      ctx.lineWidth = 1.25;
      ctx.strokeStyle = `hsla(${hue}, 85%, 70%, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();

      const mid = worldToScreen(base);
      const tip = worldToScreen({ x: base.x + nx * 0.16, y: base.y + ny * 0.16 });
      ctx.strokeStyle = `hsla(${hue}, 85%, 70%, ${alpha * 0.7})`;
      ctx.beginPath();
      ctx.moveTo(mid.x, mid.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
    }
  };

  const drawPoints = (t) => {
    const pulse = 0.5 + 0.5 * Math.sin(t * 0.0011);
    const rBase = clamp(view.zoom / 520, 0.55, 1.35);
    for (const p of points) {
      p.a += (p.at - p.a) * 0.075;
      if (p.a < 0.02) continue;
      const sp = worldToScreen(p);
      if (sp.x < -20 || sp.y < -20 || sp.x > w + 20 || sp.y > h + 20) continue;

      const m = clamp(p.m, -1.15, 1.15);
      const u = (m + 1.15) / 2.3;
      const hue = 205 + 120 * u + 22 * Math.sin((p.j + t * 0.0004) * TAU);
      const lum = 60 + 10 * pulse;
      const alpha = 0.10 + 0.55 * p.a;

      const r = (1.0 + 1.6 * (1 - u)) * rBase;
      ctx.fillStyle = `hsla(${hue}, 85%, ${lum}%, ${alpha})`;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, TAU);
      ctx.fill();
    }
  };

  const drawWitness = (t) => {
    if (!witness) return;
    const sp = worldToScreen(witness);
    const glow = 0.5 + 0.5 * Math.sin(t * 0.002);
    ctx.fillStyle = `rgba(255,235,190,${0.55 + 0.18 * glow})`;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 5.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = `rgba(255,235,190,${0.25 + 0.12 * glow})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 12 + 2 * glow, 0, TAU);
    ctx.stroke();
  };

  const frame = (t) => {
    ctx.clearRect(0, 0, w, h);

    drawGrid(t);
    drawConstraints();
    drawPoints(t);
    drawWitness(t);

    audio.tick(density());
    requestAnimationFrame(frame);
  };

  recompute();
  toast("Press A to add a constraint.");
  requestAnimationFrame(frame);
})();
