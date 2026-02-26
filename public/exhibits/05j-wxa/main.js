(() => {
  "use strict";

  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("c"));
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) return;

  const helpBtn = /** @type {HTMLButtonElement} */ (document.getElementById("helpBtn"));
  const helpPanel = /** @type {HTMLDivElement} */ (document.getElementById("help"));
  const modePill = /** @type {HTMLButtonElement} */ (document.getElementById("modePill"));
  const soundPill = /** @type {HTMLButtonElement} */ (document.getElementById("soundPill"));
  const countPill = /** @type {HTMLDivElement} */ (document.getElementById("countPill"));
  const toastEl = /** @type {HTMLDivElement} */ (document.getElementById("toast"));

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist2 = (ax, ay, bx, by) => {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  };

  /** @type {"weave" | "skeptic"} */
  let mode = "weave";
  let paused = false;

  let w = 1;
  let h = 1;
  let dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  function resize() {
    dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const r = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(r.width));
    h = Math.max(1, Math.floor(r.height));
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    hardClear();
  }

  function hardClear() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(0,0,0,0)";
    ctx.clearRect(0, 0, w, h);
  }

  /** @type {{ pts: {x:number,y:number,tx:number,ty:number}[] }[]} */
  let axioms = [];

  /** @type {{ x:number,y:number,tx:number,ty:number, ax:number, i:number }[]} */
  let fieldPoints = [];

  const cellSize = 96;
  /** @type {Map<string, number[]>} */
  let grid = new Map();

  function rebuildField() {
    fieldPoints = [];
    grid = new Map();
    let idx = 0;
    for (let ax = 0; ax < axioms.length; ax++) {
      const pts = axioms[ax].pts;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        fieldPoints.push({ x: p.x, y: p.y, tx: p.tx, ty: p.ty, ax, i: idx });
        idx++;
      }
    }
    for (let i = 0; i < fieldPoints.length; i++) {
      const p = fieldPoints[i];
      const gx = Math.floor(p.x / cellSize);
      const gy = Math.floor(p.y / cellSize);
      const key = `${gx},${gy}`;
      const bucket = grid.get(key);
      if (bucket) bucket.push(i);
      else grid.set(key, [i]);
    }
    updateHUD();
  }

  function updateHUD() {
    modePill.textContent = `mode: ${mode}`;
    countPill.textContent = `${axioms.length} axioms, ${links.length} links`;
  }

  let toastTimer = 0;
  function toast(msg) {
    window.clearTimeout(toastTimer);
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    toastTimer = window.setTimeout(() => toastEl.classList.remove("show"), 1600);
  }

  function toggleHelp() {
    const open = !helpPanel.hasAttribute("hidden");
    if (open) {
      helpPanel.setAttribute("hidden", "");
      helpBtn.setAttribute("aria-expanded", "false");
    } else {
      helpPanel.removeAttribute("hidden");
      helpBtn.setAttribute("aria-expanded", "true");
    }
  }

  helpBtn.addEventListener("click", toggleHelp);

  function toggleMode() {
    mode = mode === "weave" ? "skeptic" : "weave";
    updateHUD();
    toast(mode === "weave" ? "Mode: weave" : "Mode: skeptic");
  }

  modePill.addEventListener("click", toggleMode);

  // Audio (optional)
  let soundOn = false;
  /** @type {AudioContext | null} */
  let ac = null;
  /** @type {GainNode | null} */
  let master = null;

  function updateSoundPill() {
    soundPill.textContent = soundOn ? "sound: on" : "sound: off";
  }

  function ensureAudio() {
    if (ac) return true;
    try {
      // @ts-ignore
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain();
      master.gain.value = 0.12;
      master.connect(ac.destination);
      return true;
    } catch {
      return false;
    }
  }

  function beep(seed, strength) {
    if (!soundOn) return;
    if (!ensureAudio() || !ac || !master) return;
    if (ac.state === "suspended") ac.resume().catch(() => {});

    const now = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();

    const base = 180 + (seed % 17) * 26;
    const detune = ((seed * 97) % 23) - 11;
    const freq = base * (mode === "skeptic" ? 0.88 : 1.0);

    o.type = "sine";
    o.frequency.setValueAtTime(freq, now);
    o.detune.setValueAtTime(detune, now);

    const a = clamp(0.04 + strength * 0.12, 0.04, 0.16);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(a, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    o.connect(g);
    g.connect(master);

    o.start(now);
    o.stop(now + 0.22);
  }

  soundPill.addEventListener("click", () => {
    soundOn = !soundOn;
    if (soundOn) {
      const ok = ensureAudio();
      if (!ok) {
        soundOn = false;
        toast("Audio not available here.");
      } else {
        toast("Sound on");
      }
    } else {
      toast("Sound off");
    }
    updateSoundPill();
  });

  updateSoundPill();

  // Links
  /** @type {{ a:number, b:number, s:number }[]} */
  let links = [];
  /** @type {Map<string, number>} */
  let linkMap = new Map();

  function keyFor(a, b) {
    return a < b ? `${a}-${b}` : `${b}-${a}`;
  }

  function addLink(a, b, seed) {
    if (a === b) return;
    const k = keyFor(a, b);
    const idx = linkMap.get(k);
    if (idx !== undefined) {
      links[idx].s = clamp(links[idx].s + 0.24, 0, 1);
      return;
    }
    const li = links.length;
    linkMap.set(k, li);
    links.push({ a, b, s: 0.62 });
    beep(seed, 0.62);
  }

  function decayLinks() {
    const decay = mode === "skeptic" ? 0.968 : 0.985;
    for (let i = links.length - 1; i >= 0; i--) {
      const L = links[i];
      L.s *= decay;
      if (L.s < 0.02) {
        const k = keyFor(L.a, L.b);
        linkMap.delete(k);
        const last = links.length - 1;
        if (i !== last) {
          const moved = links[last];
          links[i] = moved;
          linkMap.set(keyFor(moved.a, moved.b), i);
        }
        links.pop();
      }
    }
  }

  // Particles
  const N = 1100;
  /** @type {{x:number,y:number,px:number,py:number,vx:number,vy:number,lastHit:number,lastHitT:number,seed:number}[]} */
  const particles = [];

  function randSeed(i) {
    let x = (i + 1) * 0x9e3779b1;
    x ^= x >>> 16;
    x = Math.imul(x, 0x85ebca6b);
    x ^= x >>> 13;
    x = Math.imul(x, 0xc2b2ae35);
    x ^= x >>> 16;
    return x >>> 0;
  }

  function resetParticles() {
    particles.length = 0;
    for (let i = 0; i < N; i++) {
      const s = randSeed(i);
      const x = ((s & 0xffff) / 0xffff) * w;
      const y = (((s >>> 16) & 0xffff) / 0xffff) * h;
      particles.push({
        x,
        y,
        px: x,
        py: y,
        vx: 0,
        vy: 0,
        lastHit: -1,
        lastHitT: -1e9,
        seed: s,
      });
    }
  }

  function baseAngle(x, y, t) {
    const a =
      Math.sin(x * 0.0107 + y * 0.0131 + t * 0.00038) +
      0.72 * Math.sin(x * 0.006 + y * -0.009 + t * 0.00023) +
      0.44 * Math.sin(x * -0.014 + y * 0.005 + t * -0.00017);
    return a * 2.2;
  }

  function forceAt(x, y, t) {
    let fx = 0;
    let fy = 0;

    const noiseAmp = mode === "skeptic" ? 0.78 : 0.55;
    const ang = baseAngle(x, y, t);
    fx += Math.cos(ang) * noiseAmp;
    fy += Math.sin(ang) * noiseAmp;

    if (fieldPoints.length === 0) return { fx, fy, hit: -1, hitD2: 1e18 };

    const gx = Math.floor(x / cellSize);
    const gy = Math.floor(y / cellSize);

    const maxR = 260;
    const maxR2 = maxR * maxR;

    let best = -1;
    let bestD2 = 1e18;

    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const key = `${gx + ox},${gy + oy}`;
        const bucket = grid.get(key);
        if (!bucket) continue;
        for (let bi = 0; bi < bucket.length; bi++) {
          const id = bucket[bi];
          const p = fieldPoints[id];
          const dx = x - p.x;
          const dy = y - p.y;
          const r2 = dx * dx + dy * dy;
          if (r2 > maxR2) continue;

          if (r2 < bestD2) {
            bestD2 = r2;
            best = id;
          }

          const inv = 1 / (r2 + 120);
          const swirlSign = Math.sign(p.tx * dy - p.ty * dx) || 1;

          const swirl = inv * (mode === "skeptic" ? 140 : 168) * swirlSign;
          const pull = inv * (mode === "skeptic" ? 20 : 26);
          const drift = inv * 18;

          fx += (-dy * swirl - dx * pull + p.tx * drift);
          fy += (dx * swirl - dy * pull + p.ty * drift);
        }
      }
    }

    return { fx, fy, hit: best, hitD2: bestD2 };
  }

  function wrap(p) {
    const m = 24;
    if (p.x < -m) p.x = w + m;
    if (p.x > w + m) p.x = -m;
    if (p.y < -m) p.y = h + m;
    if (p.y > h + m) p.y = -m;
  }

  function step(nowMs, dt) {
    const t = nowMs;
    const damp = mode === "skeptic" ? 0.87 : 0.9;
    const accel = mode === "skeptic" ? 0.052 : 0.06;
    const stepN = dt * 60;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const { fx, fy, hit, hitD2 } = forceAt(p.x, p.y, t);

      p.vx = p.vx * damp + fx * accel * stepN;
      p.vy = p.vy * damp + fy * accel * stepN;

      p.x += p.vx * stepN;
      p.y += p.vy * stepN;
      wrap(p);

      const hitR = mode === "skeptic" ? 16 : 18;
      if (hit >= 0 && hitD2 < hitR * hitR) {
        const within = nowMs - p.lastHitT < 650;
        if (within && p.lastHit >= 0 && p.lastHit !== hit) {
          addLink(p.lastHit, hit, p.seed ^ hit);
        }
        p.lastHit = hit;
        p.lastHitT = nowMs;
      }
    }

    decayLinks();
  }

  function draw(dt) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Fade previous frame.
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = mode === "skeptic" ? "rgba(3,3,8,0.16)" : "rgba(3,3,8,0.11)";
    ctx.fillRect(0, 0, w, h);

    // Links.
    if (links.length) {
      ctx.globalCompositeOperation = "lighter";
      ctx.lineWidth = mode === "skeptic" ? 1.1 : 1.25;
      for (let i = 0; i < links.length; i++) {
        const L = links[i];
        const a = fieldPoints[L.a];
        const b = fieldPoints[L.b];
        if (!a || !b) continue;
        const alpha = clamp(L.s, 0, 1);
        const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
        if (mode === "skeptic") {
          g.addColorStop(0, `rgba(167,163,255,${0.02 + alpha * 0.36})`);
          g.addColorStop(1, `rgba(124,243,255,${0.01 + alpha * 0.22})`);
        } else {
          g.addColorStop(0, `rgba(124,243,255,${0.02 + alpha * 0.38})`);
          g.addColorStop(1, `rgba(167,163,255,${0.01 + alpha * 0.26})`);
        }
        ctx.strokeStyle = g;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    // Particle trails (single stroke).
    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = mode === "skeptic" ? "rgba(167,163,255,0.09)" : "rgba(124,243,255,0.09)";
    ctx.beginPath();
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
      p.px = p.x;
      p.py = p.y;
    }
    ctx.stroke();

    // Axioms (faint).
    if (fieldPoints.length) {
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = mode === "skeptic" ? 0.72 : 0.52;
      ctx.fillStyle = mode === "skeptic" ? "rgba(238,240,255,0.33)" : "rgba(238,240,255,0.26)";
      ctx.beginPath();
      for (let i = 0; i < fieldPoints.length; i += 2) {
        const p = fieldPoints[i];
        ctx.moveTo(p.x + 2, p.y);
        ctx.arc(p.x, p.y, 1.35, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // Drawing input
  /** @type {{active:boolean, pts:{x:number,y:number}[], moved:number, id:number} } */
  let stroke = { active: false, pts: [], moved: 0, id: -1 };

  function posFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left), y: (e.clientY - r.top) };
  }

  function pushStrokePoint(x, y) {
    const last = stroke.pts[stroke.pts.length - 1];
    if (!last) {
      stroke.pts.push({ x, y });
      return;
    }
    const d2 = dist2(last.x, last.y, x, y);
    if (d2 < 3 * 3) return;
    stroke.moved += Math.sqrt(d2);
    stroke.pts.push({ x, y });
  }

  function resample(raw, spacing) {
    if (raw.length <= 1) return raw.slice();
    const out = [raw[0]];
    let acc = 0;
    for (let i = 1; i < raw.length; i++) {
      const a = raw[i - 1];
      const b = raw[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d <= 0.0001) continue;
      acc += d;
      if (acc >= spacing) {
        out.push(b);
        acc = 0;
      }
    }
    const last = raw[raw.length - 1];
    const oLast = out[out.length - 1];
    if (oLast && dist2(oLast.x, oLast.y, last.x, last.y) > 2) out.push(last);
    return out;
  }

  function addAxiomFromPoints(rawPts) {
    const pts0 = resample(rawPts, 10);
    if (pts0.length === 0) return;
    const pts = [];
    for (let i = 0; i < pts0.length; i++) {
      const p0 = pts0[i - 1] || pts0[i];
      const p1 = pts0[i + 1] || pts0[i];
      let tx = p1.x - p0.x;
      let ty = p1.y - p0.y;
      const len = Math.hypot(tx, ty) || 1;
      tx /= len;
      ty /= len;
      pts.push({ x: pts0[i].x, y: pts0[i].y, tx, ty });
    }
    axioms.push({ pts });
    rebuildField();
  }

  function addSingleAxiomPoint(x, y) {
    axioms.push({ pts: [{ x, y, tx: 1, ty: 0 }] });
    rebuildField();
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    const p = posFromEvent(e);
    stroke.active = true;
    stroke.pts = [];
    stroke.moved = 0;
    stroke.id = e.pointerId;
    pushStrokePoint(p.x, p.y);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!stroke.active || e.pointerId !== stroke.id) return;
    const p = posFromEvent(e);
    pushStrokePoint(p.x, p.y);
  });

  canvas.addEventListener("pointerup", (e) => {
    if (!stroke.active || e.pointerId !== stroke.id) return;
    stroke.active = false;
    const pts = stroke.pts.slice();
    if (pts.length === 0) return;

    const tap = stroke.moved < 10 || pts.length < 3;
    if (tap) {
      addSingleAxiomPoint(pts[0].x, pts[0].y);
      toast("Axiom placed");
    } else {
      addAxiomFromPoints(pts);
      toast("Axiom drawn");
    }
  });

  canvas.addEventListener("pointercancel", () => {
    stroke.active = false;
  });

  // Save / load
  const STORE = "mt-05j-wxa-layout-v1";

  function saveLayout() {
    try {
      const data = {
        axioms: axioms.map((a) => a.pts.map((p) => ({ x: p.x, y: p.y }))),
      };
      localStorage.setItem(STORE, JSON.stringify(data));
      toast("Saved.");
    } catch {
      toast("Save failed.");
    }
  }

  function loadLayout() {
    try {
      const raw = localStorage.getItem(STORE);
      if (!raw) {
        toast("Nothing saved yet.");
        return;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.axioms)) {
        toast("Save data looks wrong.");
        return;
      }
      axioms = [];
      for (const stroke of parsed.axioms) {
        if (!Array.isArray(stroke) || stroke.length === 0) continue;
        const pts = [];
        for (let i = 0; i < stroke.length; i++) {
          const p0 = stroke[i - 1] || stroke[i];
          const p1 = stroke[i + 1] || stroke[i];
          let tx = (p1.x - p0.x) || 1;
          let ty = (p1.y - p0.y) || 0;
          const len = Math.hypot(tx, ty) || 1;
          tx /= len;
          ty /= len;
          pts.push({ x: stroke[i].x, y: stroke[i].y, tx, ty });
        }
        axioms.push({ pts });
      }
      links = [];
      linkMap = new Map();
      rebuildField();
      hardClear();
      toast("Loaded.");
    } catch {
      toast("Load failed.");
    }
  }

  function resetAll() {
    axioms = [];
    fieldPoints = [];
    grid = new Map();
    links = [];
    linkMap = new Map();
    resetParticles();
    updateHUD();
    hardClear();
    toast("Reset.");
  }

  // Keyboard
  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      paused = !paused;
      toast(paused ? "Paused." : "Running.");
      e.preventDefault();
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "h") toggleHelp();
    if (k === "m") toggleMode();
    if (k === "r") resetAll();
    if (k === "s") saveLayout();
    if (k === "l") loadLayout();
    if (k === "escape") {
      helpPanel.setAttribute("hidden", "");
      helpBtn.setAttribute("aria-expanded", "false");
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) paused = true;
  });

  // Init
  resize();
  window.addEventListener("resize", resize);
  resetParticles();
  rebuildField();
  toast("Drag to place axioms.");

  // Loop
  let last = performance.now();
  let hudT = 0;
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0.001, 0.05);
    last = now;
    if (!paused) step(now, dt);
    draw(dt);

    hudT += dt;
    if (hudT > 0.25) {
      updateHUD();
      hudT = 0;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

