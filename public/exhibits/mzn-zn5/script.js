(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  const uiNote = document.getElementById("note");
  const soundBtn = document.getElementById("sound");
  const clearBtn = document.getElementById("clear");
  const replayBtn = document.getElementById("replay");
  const mBar = document.getElementById("mBar");
  const vBar = document.getElementById("vBar");

  const STORAGE_KEY = "mzn-zn5:memory:v1";
  const MAX_STROKES = 24;
  const MAX_POINTS_PER_STROKE = 420;

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t: performance.now(),
    pointerDown: false,
    pointerId: null,
    lastX: 0,
    lastY: 0,
    velocity: 0,
    strokes: [],
    liveStroke: null,
    particles: [],
    replay: null,
    audio: null,
    audioOn: false,
  };

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function now() {
    return performance.now();
  }

  function setNote(text, ms = 1200) {
    if (!uiNote) return;
    uiNote.textContent = text || "";
    if (!text) return;
    window.clearTimeout(setNote._t);
    setNote._t = window.setTimeout(() => {
      uiNote.textContent = "";
    }, ms);
  }

  function resize() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(window.innerWidth));
    const h = Math.max(1, Math.floor(window.innerHeight));
    state.w = w;
    state.h = h;
    state.dpr = dpr;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function loadMemory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      const cleaned = [];
      for (const s of parsed) {
        if (!s || !Array.isArray(s.p)) continue;
        const pts = [];
        const baseT = typeof s.t0 === "number" ? s.t0 : 0;
        for (const p of s.p) {
          if (!p || typeof p.x !== "number" || typeof p.y !== "number" || typeof p.dt !== "number")
            continue;
          pts.push({
            x: clamp01(p.x),
            y: clamp01(p.y),
            t: baseT + Math.max(0, p.dt),
          });
          if (pts.length >= MAX_POINTS_PER_STROKE) break;
        }
        if (pts.length >= 2) {
          cleaned.push({
            hue: typeof s.hue === "number" ? s.hue : Math.random() * 360,
            pts,
          });
        }
        if (cleaned.length >= MAX_STROKES) break;
      }
      state.strokes = cleaned;
      if (cleaned.length) setNote(`Loaded ${cleaned.length} saved stroke${cleaned.length === 1 ? "" : "s"}.`);
    } catch {
      // ignore
    }
  }

  function saveMemory() {
    try {
      const out = state.strokes.slice(-MAX_STROKES).map((s) => {
        const t0 = s.pts[0]?.t || 0;
        const p = s.pts.slice(0, MAX_POINTS_PER_STROKE).map((pt) => ({
          x: pt.x,
          y: pt.y,
          dt: pt.t - t0,
        }));
        return { hue: s.hue, t0, p };
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
    } catch {
      // ignore
    }
  }

  function clearMemory() {
    state.strokes = [];
    state.particles.length = 0;
    state.liveStroke = null;
    state.replay = null;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setNote("Cleared.");
  }

  function posFromEvent(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) / rect.width;
    const y = (ev.clientY - rect.top) / rect.height;
    return { x: clamp01(x), y: clamp01(y) };
  }

  function dist2(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return dx * dx + dy * dy;
  }

  function field(x, y, t) {
    const a = Math.sin(x * 6.2 + t * 0.0008) + Math.cos(y * 5.1 - t * 0.0011);
    const b = Math.sin((x + y) * 4.3 + t * 0.0013);
    const ang = (a + 0.7 * b) * Math.PI;
    const s = 0.28 + 0.12 * Math.sin(t * 0.0005 + x * 3.0 - y * 2.0);
    return { vx: Math.cos(ang) * s, vy: Math.sin(ang) * s };
  }

  function spawnParticles(nx, ny, hue, energy) {
    const count = Math.max(1, Math.min(4, Math.floor(1 + energy * 3)));
    const t = now();
    for (let i = 0; i < count; i++) {
      const j = (i + 1) / (count + 1);
      const spread = 0.002 + 0.01 * energy;
      const ox = (Math.random() - 0.5) * spread;
      const oy = (Math.random() - 0.5) * spread;
      const f = field(nx + ox, ny + oy, t + i * 17);
      const vmag = 0.08 + 0.35 * energy;
      const p = {
        x: nx + ox,
        y: ny + oy,
        vx: f.vx * vmag + (Math.random() - 0.5) * 0.12 * energy,
        vy: f.vy * vmag + (Math.random() - 0.5) * 0.12 * energy,
        life: 600 + Math.random() * 1100,
        born: t + j * 8,
        hue: (hue + (Math.random() - 0.5) * 24 + 360) % 360,
        size: 1.2 + 3.8 * energy + Math.random() * 1.5,
      };
      state.particles.push(p);
    }
    if (state.particles.length > 2400) {
      state.particles.splice(0, state.particles.length - 2400);
    }
  }

  function ensureAudio() {
    if (state.audio) return state.audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      setNote("Sound is not available here.");
      return null;
    }
    const ac = new AC();
    const master = ac.createGain();
    master.gain.value = 0.0;
    master.connect(ac.destination);

    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1800;
    filter.Q.value = 0.6;
    filter.connect(master);

    const panSupported = typeof ac.createStereoPanner === "function";
    state.audio = { ac, master, filter, panSupported };
    return state.audio;
  }

  function setAudioOn(on) {
    const a = ensureAudio();
    state.audioOn = Boolean(on && a);
    soundBtn?.setAttribute("aria-pressed", state.audioOn ? "true" : "false");
    if (!soundBtn) return;
    soundBtn.textContent = `Sound: ${state.audioOn ? "on" : "off"}`;
    if (!a) return;
    if (a.ac.state === "suspended") a.ac.resume().catch(() => {});
    const target = state.audioOn ? 0.85 : 0.0;
    const t = a.ac.currentTime;
    a.master.gain.cancelScheduledValues(t);
    a.master.gain.setTargetAtTime(target, t, 0.04);
    setNote(state.audioOn ? "Sound on." : "Sound off.");
  }

  function quantizePentatonic(freq) {
    const base = 110;
    const ratios = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2];
    const oct = Math.max(0, Math.min(5, Math.floor(Math.log2(freq / base))));
    const fInOct = freq / (base * 2 ** oct);
    let best = ratios[0];
    let bestErr = Math.abs(Math.log(fInOct / best));
    for (const r of ratios) {
      const e = Math.abs(Math.log(fInOct / r));
      if (e < bestErr) {
        bestErr = e;
        best = r;
      }
    }
    return base * 2 ** oct * best;
  }

  function blip(nx, ny, energy) {
    if (!state.audioOn) return;
    const a = state.audio;
    if (!a) return;
    const ac = a.ac;
    const t0 = ac.currentTime;
    const dur = 0.03 + 0.12 * Math.min(1, energy);

    const base = 140 + nx * 860;
    const freq = quantizePentatonic(base * (0.9 + 0.25 * energy));
    const det = (Math.random() - 0.5) * 7;

    const o1 = ac.createOscillator();
    const o2 = ac.createOscillator();
    const g = ac.createGain();
    const g2 = ac.createGain();
    const mix = ac.createGain();

    o1.type = "triangle";
    o2.type = "sine";
    o1.frequency.setValueAtTime(freq, t0);
    o2.frequency.setValueAtTime(freq * 2, t0);
    o1.detune.setValueAtTime(det, t0);
    o2.detune.setValueAtTime(-det, t0);

    g.gain.setValueAtTime(0.0, t0);
    g.gain.linearRampToValueAtTime(0.12 + 0.18 * energy, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);

    g2.gain.setValueAtTime(0.0, t0);
    g2.gain.linearRampToValueAtTime(0.06 + 0.1 * energy, t0 + 0.012);
    g2.gain.exponentialRampToValueAtTime(0.0008, t0 + dur * 0.9);

    o1.connect(g);
    o2.connect(g2);
    g.connect(mix);
    g2.connect(mix);

    let out = mix;
    if (a.panSupported) {
      const pan = ac.createStereoPanner();
      pan.pan.setValueAtTime(Math.max(-1, Math.min(1, (nx - 0.5) * 1.6)), t0);
      mix.connect(pan);
      out = pan;
    }
    out.connect(a.filter);

    o1.start(t0);
    o2.start(t0);
    o1.stop(t0 + dur + 0.02);
    o2.stop(t0 + dur + 0.02);
  }

  function beginStroke(nx, ny) {
    const t = now();
    const hue = (220 + Math.random() * 110) % 360;
    state.liveStroke = { hue, pts: [{ x: nx, y: ny, t }] };
    state.lastX = nx;
    state.lastY = ny;
    state.velocity = 0;
    spawnParticles(nx, ny, hue, 0.25);
    blip(nx, ny, 0.25);
  }

  function extendStroke(nx, ny) {
    const s = state.liveStroke;
    if (!s) return;
    const t = now();
    const last = s.pts[s.pts.length - 1];
    const d2 = dist2({ x: nx, y: ny }, last);
    const minStep = 0.000028;
    if (d2 < minStep) return;

    const dt = Math.max(8, t - last.t);
    const dist = Math.sqrt(d2);
    const v = dist / (dt / 1000);
    state.velocity = 0.88 * state.velocity + 0.12 * v;

    s.pts.push({ x: nx, y: ny, t });
    if (s.pts.length > MAX_POINTS_PER_STROKE) s.pts.shift();

    const energy = Math.min(1, 0.12 + state.velocity * 0.45);
    spawnParticles(nx, ny, s.hue, energy);
    if (Math.random() < 0.62) blip(nx, ny, energy);

    state.lastX = nx;
    state.lastY = ny;
  }

  function endStroke() {
    const s = state.liveStroke;
    state.liveStroke = null;
    if (!s || s.pts.length < 2) return;
    state.strokes.push(s);
    if (state.strokes.length > MAX_STROKES) state.strokes.splice(0, state.strokes.length - MAX_STROKES);
    saveMemory();
  }

  function toCanvas(nx, ny) {
    return { x: nx * state.w, y: ny * state.h };
  }

  function drawStroke(s, alpha, widthScale = 1) {
    if (!s || s.pts.length < 2) return;
    const pts = s.pts;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const baseW = 0.85 + 1.9 * widthScale;

    const g = ctx.createLinearGradient(0, 0, state.w, state.h);
    const h = s.hue;
    g.addColorStop(0, `hsla(${h}, 95%, 72%, ${0.04 * alpha})`);
    g.addColorStop(0.5, `hsla(${(h + 40) % 360}, 95%, 72%, ${0.16 * alpha})`);
    g.addColorStop(1, `hsla(${(h + 100) % 360}, 95%, 75%, ${0.06 * alpha})`);

    ctx.strokeStyle = g;
    ctx.lineWidth = baseW;
    ctx.beginPath();
    let p0 = toCanvas(pts[0].x, pts[0].y);
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i < pts.length; i++) {
      const p = toCanvas(pts[i].x, pts[i].y);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    ctx.strokeStyle = `hsla(${h}, 95%, 74%, ${0.25 * alpha})`;
    ctx.lineWidth = 0.45 + 0.7 * widthScale;
    ctx.beginPath();
    p0 = toCanvas(pts[0].x, pts[0].y);
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i < pts.length; i++) {
      const p = toCanvas(pts[i].x, pts[i].y);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }

  function stepReplay(dtMs) {
    if (!state.replay) return;
    const r = state.replay;
    r.t += dtMs * r.speed;
    const s = r.strokes[r.i];
    if (!s) {
      state.replay = null;
      setNote("Replay finished.");
      return;
    }
    while (r.i < r.strokes.length) {
      const ss = r.strokes[r.i];
      if (!ss) break;
      const pts = ss.pts;
      while (r.j < pts.length && pts[r.j].t <= r.t) {
        const p = pts[r.j];
        const energy = 0.22 + 0.55 * (r.j / Math.max(1, pts.length - 1));
        spawnParticles(p.x, p.y, ss.hue, energy);
        if ((r.j & 3) === 0) blip(p.x, p.y, energy * 0.7);
        r.j++;
      }
      if (r.j < pts.length) break;
      r.i++;
      r.j = 0;
      r.t = 0;
    }
  }

  function startReplay() {
    if (!state.strokes.length) {
      setNote("Nothing to replay yet.");
      return;
    }
    const strokes = state.strokes.map((s) => ({
      hue: s.hue,
      pts: s.pts.map((p, idx) => ({
        x: p.x,
        y: p.y,
        t: idx === 0 ? 0 : Math.min(6500, (p.t - s.pts[0].t) * 1.15),
      })),
    }));
    state.replay = { strokes, i: 0, j: 0, t: 0, speed: 1.0 };
    setNote("Replaying memory.");
  }

  function paint(dtMs) {
    const t = now();

    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(5, 6, 12, 0.14)";
    ctx.fillRect(0, 0, state.w, state.h);

    ctx.globalCompositeOperation = "lighter";

    const keepStrokes = state.strokes.slice(-MAX_STROKES);
    for (let i = 0; i < keepStrokes.length; i++) {
      const fade = (i + 1) / keepStrokes.length;
      drawStroke(keepStrokes[i], 0.55 * fade, 0.9);
    }
    if (state.liveStroke) drawStroke(state.liveStroke, 0.95, 1.25);

    const ps = state.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      const age = t - p.born;
      if (age < 0) continue;
      const life = p.life;
      if (age >= life) {
        ps.splice(i, 1);
        continue;
      }
      const k = age / life;
      const fade = Math.sin(Math.PI * Math.min(1, k));
      const f = field(p.x, p.y, t);
      const drift = 0.002 + 0.006 * (1 - k);
      p.vx = 0.92 * p.vx + 0.08 * f.vx * drift * 60;
      p.vy = 0.92 * p.vy + 0.08 * f.vy * drift * 60;

      p.x += p.vx * (dtMs / 1000);
      p.y += p.vy * (dtMs / 1000);

      if (p.x < -0.05 || p.x > 1.05 || p.y < -0.05 || p.y > 1.05) {
        ps.splice(i, 1);
        continue;
      }

      const c = toCanvas(p.x, p.y);
      const s = p.size * (0.7 + 0.5 * (1 - k));
      ctx.fillStyle = `hsla(${p.hue}, 95%, 72%, ${0.16 * fade})`;
      ctx.beginPath();
      ctx.arc(c.x, c.y, s, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `hsla(${(p.hue + 70) % 360}, 95%, 76%, ${0.04 * fade})`;
      ctx.beginPath();
      ctx.arc(c.x, c.y, s * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (mBar) mBar.style.width = `${Math.round((state.strokes.length / MAX_STROKES) * 100)}%`;
    if (vBar) vBar.style.width = `${Math.round(Math.max(0, Math.min(100, state.velocity * 70)))}%`;

    stepReplay(dtMs);
  }

  function frame() {
    const t = now();
    const dt = Math.max(0, Math.min(50, t - state.t));
    state.t = t;
    paint(dt);
    requestAnimationFrame(frame);
  }

  function wakeSoundIfNeeded() {
    if (!state.audioOn) return;
    const a = state.audio;
    if (!a) return;
    if (a.ac.state === "suspended") a.ac.resume().catch(() => {});
  }

  function onPointerDown(ev) {
    if (state.pointerDown) return;
    state.pointerDown = true;
    state.pointerId = ev.pointerId;
    try {
      canvas.setPointerCapture(ev.pointerId);
    } catch {
      // ignore
    }
    const p = posFromEvent(ev);
    beginStroke(p.x, p.y);
    wakeSoundIfNeeded();
  }

  function onPointerMove(ev) {
    if (!state.pointerDown) return;
    if (state.pointerId !== ev.pointerId) return;
    const p = posFromEvent(ev);
    extendStroke(p.x, p.y);
  }

  function onPointerUp(ev) {
    if (!state.pointerDown) return;
    if (state.pointerId !== ev.pointerId) return;
    state.pointerDown = false;
    state.pointerId = null;
    endStroke();
  }

  function hookUI() {
    soundBtn?.addEventListener("click", () => {
      const next = !state.audioOn;
      if (next) ensureAudio();
      setAudioOn(next);
    });
    clearBtn?.addEventListener("click", () => clearMemory());
    replayBtn?.addEventListener("click", () => startReplay());

    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerup", onPointerUp, { passive: true });
    canvas.addEventListener("pointercancel", onPointerUp, { passive: true });
    window.addEventListener("blur", () => {
      if (state.pointerDown) {
        state.pointerDown = false;
        state.pointerId = null;
        endStroke();
      }
    });
  }

  function primeBackground() {
    ctx.fillStyle = "#070a12";
    ctx.fillRect(0, 0, state.w, state.h);
    ctx.fillStyle = "rgba(12, 18, 44, 0.22)";
    for (let i = 0; i < 180; i++) {
      const x = Math.random() * state.w;
      const y = Math.random() * state.h;
      const r = 0.6 + Math.random() * 1.8;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function init() {
    resize();
    primeBackground();
    loadMemory();
    hookUI();
    setAudioOn(false);
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", () => resize());
  init();
})();

