(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const btnPause = $("#btnPause");
  const btnMute = $("#btnMute");
  const btnReset = $("#btnReset");
  const panel = $("#panel");
  const seedInput = $("#seed");
  const btnReseed = $("#btnReseed");
  const consistency = $("#consistency");
  const wind = $("#wind");
  const density = $("#density");
  const autoGrow = $("#autoGrow");
  const remember = $("#remember");

  const consistencyVal = $("#consistencyVal");
  const windVal = $("#windVal");
  const densityVal = $("#densityVal");

  const dot = $("#dot");
  const statusText = $("#statusText");
  const stats = $("#stats");

  const STORAGE_KEY = "arz-u61:garden:v1";

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    paused: false,
    muted: false,
    seed: 0,
    rng: null,
    t: 0,
    lastNow: 0,
    pointer: {
      down: false,
      id: null,
      x: 0,
      y: 0,
      px: 0,
      py: 0,
      vx: 0,
      vy: 0,
    },
    nodes: [],
    scars: [],
    lastAuto: 0,
    lastSave: 0,
    fps: { value: 0, last: 0, frames: 0 },
    audio: {
      ctx: null,
      master: null,
      ok: false,
      unlocked: false,
    },
    settings: {
      consistency: 0.72,
      wind: 0.25,
      linkDist: 120,
      autoGrow: true,
      remember: true,
    },
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rand() {
    return state.rng ? state.rng() : Math.random();
  }

  function randInt(n) {
    return (rand() * n) | 0;
  }

  function niceSeed(s) {
    const t = String(s).replace(/[^\d]/g, "");
    if (!t) return 0;
    const x = Number(t.slice(0, 10));
    if (!Number.isFinite(x)) return 0;
    return (x >>> 0) || 1;
  }

  function setSeed(seed) {
    state.seed = seed >>> 0;
    state.rng = mulberry32(state.seed || 1);
    seedInput.value = String(state.seed);
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(r.width));
    const h = Math.max(1, Math.floor(r.height));
    state.w = w;
    state.h = h;
    state.dpr = dpr;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function setStatus(kind, text) {
    statusText.textContent = text;
    if (kind === "ok") {
      dot.style.background = "rgba(170, 220, 255, 0.55)";
      dot.style.boxShadow = "0 0 0 2px rgba(180, 200, 255, 0.12), 0 0 18px rgba(140, 170, 255, 0.25)";
      return;
    }
    if (kind === "warn") {
      dot.style.background = "rgba(255, 210, 130, 0.55)";
      dot.style.boxShadow = "0 0 0 2px rgba(255, 220, 160, 0.12), 0 0 20px rgba(255, 210, 130, 0.18)";
      return;
    }
    dot.style.background = "rgba(255, 150, 170, 0.55)";
    dot.style.boxShadow = "0 0 0 2px rgba(255, 160, 180, 0.12), 0 0 20px rgba(255, 150, 170, 0.18)";
  }

  function tryInitAudio() {
    if (state.audio.ok) return true;
    try {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return false;
      const ac = new A({ latencyHint: "interactive" });
      const master = ac.createGain();
      master.gain.value = 0.15;
      master.connect(ac.destination);
      state.audio.ctx = ac;
      state.audio.master = master;
      state.audio.ok = true;
      return true;
    } catch {
      return false;
    }
  }

  async function unlockAudio() {
    if (state.muted) return;
    if (!tryInitAudio()) return;
    const ac = state.audio.ctx;
    if (!ac) return;
    try {
      if (ac.state !== "running") await ac.resume();
      state.audio.unlocked = true;
    } catch {
      state.audio.unlocked = false;
    }
  }

  function beep(type, freq, dur, gain, curve = "exp") {
    if (state.muted) return;
    if (!state.audio.ok || !state.audio.unlocked) return;
    const ac = state.audio.ctx;
    const master = state.audio.master;
    if (!ac || !master) return;

    const t0 = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = 0;
    o.connect(g);
    g.connect(master);
    const a = Math.max(0.005, dur * 0.15);
    const r = Math.max(0.02, dur * 0.5);
    if (curve === "exp") {
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + r);
    } else {
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gain, t0 + a);
      g.gain.linearRampToValueAtTime(0, t0 + a + r);
    }
    o.start(t0);
    o.stop(t0 + dur + r + 0.02);
  }

  function noiseBurst(dur, gain) {
    if (state.muted) return;
    if (!state.audio.ok || !state.audio.unlocked) return;
    const ac = state.audio.ctx;
    const master = state.audio.master;
    if (!ac || !master) return;

    const t0 = ac.currentTime;
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);

    const src = ac.createBufferSource();
    src.buffer = buf;
    const f = ac.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 900;
    f.Q.value = 2.5;
    const g = ac.createGain();
    g.gain.value = 0.0001;

    src.connect(f);
    f.connect(g);
    g.connect(master);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + dur * 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.start(t0);
    src.stop(t0 + dur + 0.01);
  }

  function newNode(x, y, boost = 1) {
    const sig = randInt(1 << 16);
    const hue = (sig * 0.6180339887 * 360) % 360;
    const r = 3 + rand() * 4;
    const node = {
      x,
      y,
      vx: (rand() * 2 - 1) * 40 * boost,
      vy: (rand() * 2 - 1) * 40 * boost,
      r,
      sig,
      hue,
      energy: 1,
      born: state.t,
    };
    state.nodes.push(node);
    if (state.nodes.length > 160) state.nodes.shift();
    beep("triangle", 220 + (hue / 360) * 660, 0.09, 0.12);
    setStatus("ok", "Planted a rule");
  }

  function addScar(x, y, hue, strength) {
    state.scars.push({
      x,
      y,
      r: 14 + strength * 40,
      hue,
      life: 1,
    });
    if (state.scars.length > 40) state.scars.shift();
  }

  function resetGarden(keepSeed = true) {
    const seed = keepSeed ? state.seed : (Date.now() >>> 0);
    setSeed(seed);
    state.nodes.length = 0;
    state.scars.length = 0;
    state.pointer.down = false;
    state.lastAuto = 0;
    state.lastSave = 0;

    const cx = state.w * 0.5;
    const cy = state.h * 0.5;
    const n0 = 9 + randInt(7);
    for (let i = 0; i < n0; i++) {
      const a = rand() * Math.PI * 2;
      const rr = 18 + rand() * 90;
      newNode(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 0.6);
    }
    setStatus("ok", "Fresh garden");
  }

  function loadSaved() {
    if (!state.settings.remember) return false;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return false;
      if (!Array.isArray(parsed.nodes)) return false;

      setSeed(niceSeed(parsed.seed));
      state.nodes = parsed.nodes
        .slice(0, 160)
        .map((n) => ({
          x: Number(n.x) || 0,
          y: Number(n.y) || 0,
          vx: Number(n.vx) || 0,
          vy: Number(n.vy) || 0,
          r: clamp(Number(n.r) || 4, 2, 10),
          sig: (Number(n.sig) || 0) & 0xffff,
          hue: Number(n.hue) || 0,
          energy: clamp(Number(n.energy) || 1, 0, 1),
          born: Number(n.born) || 0,
        }))
        .filter((n) => Number.isFinite(n.x) && Number.isFinite(n.y));
      state.scars = Array.isArray(parsed.scars)
        ? parsed.scars.slice(0, 40).map((s) => ({
            x: Number(s.x) || 0,
            y: Number(s.y) || 0,
            r: clamp(Number(s.r) || 20, 6, 120),
            hue: Number(s.hue) || 0,
            life: clamp(Number(s.life) || 0.7, 0, 1),
          }))
        : [];

      const st = parsed.settings || {};
      applySettings({
        consistency: clamp(Number(st.consistency) || state.settings.consistency, 0, 1),
        wind: clamp(Number(st.wind) || state.settings.wind, 0, 1),
        linkDist: clamp(Number(st.linkDist) || state.settings.linkDist, 20, 240),
        autoGrow: Boolean(st.autoGrow ?? state.settings.autoGrow),
        remember: Boolean(st.remember ?? state.settings.remember),
      });

      setStatus("ok", "Loaded saved garden");
      return true;
    } catch {
      return false;
    }
  }

  function saveSoon(force = false) {
    if (!state.settings.remember) return;
    const now = performance.now();
    if (!force && now - state.lastSave < 1800) return;
    state.lastSave = now;
    try {
      const data = {
        seed: state.seed >>> 0,
        settings: { ...state.settings },
        nodes: state.nodes.map((n) => ({
          x: n.x,
          y: n.y,
          vx: n.vx,
          vy: n.vy,
          r: n.r,
          sig: n.sig,
          hue: n.hue,
          energy: n.energy,
          born: n.born,
        })),
        scars: state.scars.map((s) => ({ x: s.x, y: s.y, r: s.r, hue: s.hue, life: s.life })),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore
    }
  }

  function applySettings(next) {
    if (typeof next.consistency === "number") state.settings.consistency = next.consistency;
    if (typeof next.wind === "number") state.settings.wind = next.wind;
    if (typeof next.linkDist === "number") state.settings.linkDist = next.linkDist;
    if (typeof next.autoGrow === "boolean") state.settings.autoGrow = next.autoGrow;
    if (typeof next.remember === "boolean") state.settings.remember = next.remember;

    consistency.value = String(Math.round(state.settings.consistency * 100));
    wind.value = String(Math.round(state.settings.wind * 100));
    density.value = String(Math.round(state.settings.linkDist));
    autoGrow.checked = state.settings.autoGrow;
    remember.checked = state.settings.remember;

    consistencyVal.textContent = String(Math.round(state.settings.consistency * 100));
    windVal.textContent = String(Math.round(state.settings.wind * 100));
    densityVal.textContent = String(Math.round(state.settings.linkDist));
  }

  function togglePanel() {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) setStatus("ok", "Adjust the garden");
  }

  function setPaused(v) {
    state.paused = v;
    btnPause.textContent = v ? "Resume" : "Pause";
    btnPause.setAttribute("aria-pressed", v ? "true" : "false");
    setStatus(v ? "warn" : "ok", v ? "Paused" : "Running");
  }

  function setMuted(v) {
    state.muted = v;
    btnMute.textContent = v ? "Unmute" : "Mute";
    btnMute.setAttribute("aria-pressed", v ? "true" : "false");
    if (!v) unlockAudio();
    setStatus("ok", v ? "Muted" : "Sound on");
  }

  function screenToWorld(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left), y: (e.clientY - r.top) };
  }

  function pushWind(px, py, fx, fy, radius) {
    const rr = radius * radius;
    for (const n of state.nodes) {
      const dx = n.x - px;
      const dy = n.y - py;
      const d2 = dx * dx + dy * dy;
      if (d2 > rr) continue;
      const k = (1 - d2 / rr);
      n.vx += fx * k;
      n.vy += fy * k;
      n.energy = clamp(n.energy + 0.03 * k, 0, 1);
    }
  }

  function tick(now) {
    if (!state.lastNow) state.lastNow = now;
    const dt = clamp((now - state.lastNow) / 1000, 0, 0.05);
    state.lastNow = now;
    state.t += dt;

    if (state.paused) {
      draw(0);
      raf();
      return;
    }

    if (state.settings.autoGrow && state.t - state.lastAuto > 0.55 + rand() * 1.1) {
      state.lastAuto = state.t;
      const m = 20;
      newNode(m + rand() * (state.w - m * 2), m + rand() * (state.h - m * 2), 0.35);
    }

    const windAmt = state.settings.wind;
    if (windAmt > 0) {
      const a = state.t * (0.18 + windAmt * 0.55);
      const fx = Math.cos(a * 1.3) * 18 * windAmt;
      const fy = Math.sin(a * 1.1) * 18 * windAmt;
      pushWind(state.w * 0.5, state.h * 0.5, fx * dt, fy * dt, Math.max(state.w, state.h));
    }

    stepPhysics(dt);
    draw(dt);

    saveSoon(false);
    raf();
  }

  function spatialPairs(maxDist) {
    const cell = Math.max(24, Math.floor(maxDist));
    const map = new Map();
    for (let i = 0; i < state.nodes.length; i++) {
      const n = state.nodes[i];
      const cx = (n.x / cell) | 0;
      const cy = (n.y / cell) | 0;
      const key = cx + "," + cy;
      let arr = map.get(key);
      if (!arr) {
        arr = [];
        map.set(key, arr);
      }
      arr.push(i);
    }
    const offsets = [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
      [-1, 1],
    ];
    const pairs = [];
    for (const [key, arr] of map) {
      const [cx, cy] = key.split(",").map((x) => x | 0);
      for (const [ox, oy] of offsets) {
        const arr2 = map.get((cx + ox) + "," + (cy + oy));
        if (!arr2) continue;
        for (let a = 0; a < arr.length; a++) {
          const i = arr[a];
          const jStart = arr === arr2 ? a + 1 : 0;
          for (let b = jStart; b < arr2.length; b++) {
            const j = arr2[b];
            pairs.push([i, j]);
          }
        }
      }
    }
    return pairs;
  }

  function stepPhysics(dt) {
    const nodes = state.nodes;
    const linkDist = state.settings.linkDist;
    const pairs = spatialPairs(linkDist);

    const cx = state.w * 0.5;
    const cy = state.h * 0.5;
    const pull = 0.04;
    for (const n of nodes) {
      const dx = cx - n.x;
      const dy = cy - n.y;
      n.vx += dx * pull * dt;
      n.vy += dy * pull * dt;
    }

    const repelK = 2800;
    const springK = 0.16;
    const springRest = linkDist * 0.62;
    const con = state.settings.consistency;

    let contradictions = 0;
    for (const [i, j] of pairs) {
      const a = nodes[i];
      const b = nodes[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 1e-6) continue;
      const d = Math.sqrt(d2);
      if (d > linkDist) continue;

      const nx = dx / d;
      const ny = dy / d;
      const rep = (repelK / (d2 + 40)) * dt;
      a.vx -= nx * rep;
      a.vy -= ny * rep;
      b.vx += nx * rep;
      b.vy += ny * rep;

      const stretch = d - springRest;
      const spr = stretch * springK * dt;
      a.vx += nx * spr;
      a.vy += ny * spr;
      b.vx -= nx * spr;
      b.vy -= ny * spr;

      const agree = ((a.sig ^ b.sig) & 1) === 1;
      const chance = agree ? (1 - con) * 0.02 : (1 - con) * 0.06;
      if (rand() < chance * dt * 60) {
        contradictions++;
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const hue = (a.hue + b.hue) * 0.5;
        addScar(mx, my, hue, clamp(1 - con, 0.05, 1));
        a.energy *= 0.86;
        b.energy *= 0.86;
        const kick = 90 * (0.4 + (1 - con));
        a.vx -= nx * kick * dt;
        a.vy -= ny * kick * dt;
        b.vx += nx * kick * dt;
        b.vy += ny * kick * dt;
      } else {
        a.energy = clamp(a.energy + 0.004 * dt * 60, 0, 1);
        b.energy = clamp(b.energy + 0.004 * dt * 60, 0, 1);
      }
    }

    if (contradictions > 0) {
      noiseBurst(0.05 + contradictions * 0.006, 0.08 + contradictions * 0.015);
      beep("sine", 80 + rand() * 60, 0.13, 0.08);
      setStatus("warn", contradictions === 1 ? "A contradiction appeared" : "Contradictions appeared");
    }

    const damp = 0.88;
    for (const n of nodes) {
      n.vx *= Math.pow(damp, dt * 60);
      n.vy *= Math.pow(damp, dt * 60);
      n.x += n.vx * dt;
      n.y += n.vy * dt;

      const pad = 18;
      if (n.x < pad) {
        n.x = pad;
        n.vx *= -0.55;
      } else if (n.x > state.w - pad) {
        n.x = state.w - pad;
        n.vx *= -0.55;
      }
      if (n.y < pad) {
        n.y = pad;
        n.vy *= -0.55;
      } else if (n.y > state.h - pad) {
        n.y = state.h - pad;
        n.vy *= -0.55;
      }
    }

    for (const s of state.scars) s.life = clamp(s.life - dt * 0.08, 0, 1);
    state.scars = state.scars.filter((s) => s.life > 0.02);
  }

  function draw(dt) {
    ctx.clearRect(0, 0, state.w, state.h);

    const g = ctx.createRadialGradient(state.w * 0.3, state.h * 0.22, 0, state.w * 0.5, state.h * 0.5, Math.max(state.w, state.h));
    g.addColorStop(0, "#0b1a52");
    g.addColorStop(0.55, "#070914");
    g.addColorStop(1, "#050610");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, state.w, state.h);

    const linkDist = state.settings.linkDist;
    const pairs = spatialPairs(linkDist);
    let links = 0;

    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const [i, j] of pairs) {
      const a = state.nodes[i];
      const b = state.nodes[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 1e-6 || d2 > linkDist * linkDist) continue;
      const d = Math.sqrt(d2);
      const t = 1 - d / linkDist;
      const agree = ((a.sig ^ b.sig) & 1) === 1;
      const alpha = (0.02 + 0.18 * t) * (agree ? 1 : 0.8);
      ctx.strokeStyle = `rgba(${agree ? 150 : 255}, ${agree ? 200 : 140}, ${agree ? 255 : 170}, ${alpha})`;
      ctx.lineWidth = 1 + t * 1.2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      links++;
    }

    for (const s of state.scars) {
      const a = clamp(s.life, 0, 1);
      ctx.strokeStyle = `rgba(255, 160, 180, ${0.18 * a})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * (1.15 - a * 0.35), 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `hsla(${s.hue}, 85%, 70%, ${0.16 * a})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * (0.85 + a * 0.1), 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const n of state.nodes) {
      const glow = 10 + n.energy * 18;
      const rg = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, glow);
      rg.addColorStop(0, `hsla(${n.hue}, 90%, 70%, ${0.18 + n.energy * 0.18})`);
      rg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(n.x, n.y, glow, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = "source-over";
    for (const n of state.nodes) {
      ctx.fillStyle = `hsla(${n.hue}, 92%, 72%, ${0.78 + n.energy * 0.2})`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(255,255,255,${0.08 + n.energy * 0.12})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r + 2 + n.energy * 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    updateFps();
    stats.textContent = `${state.nodes.length} rules, ${links} links, seed ${state.seed}, ${Math.round(state.fps.value)} fps`;
  }

  function updateFps() {
    const now = performance.now();
    const f = state.fps;
    if (!f.last) f.last = now;
    f.frames++;
    const dt = now - f.last;
    if (dt > 500) {
      f.value = (f.frames / dt) * 1000;
      f.frames = 0;
      f.last = now;
    }
  }

  let rafId = 0;
  function raf() {
    rafId = requestAnimationFrame(tick);
  }

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    canvas.setPointerCapture?.(e.pointerId);
    const p = screenToWorld(e);
    state.pointer.down = true;
    state.pointer.id = e.pointerId ?? "mouse";
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.px = p.x;
    state.pointer.py = p.y;
    state.pointer.vx = 0;
    state.pointer.vy = 0;
    unlockAudio();
    newNode(p.x, p.y, 0.9);
    saveSoon(true);
  }

  function onPointerMove(e) {
    if (!state.pointer.down) return;
    if (state.pointer.id !== (e.pointerId ?? "mouse")) return;
    const p = screenToWorld(e);
    const vx = (p.x - state.pointer.px);
    const vy = (p.y - state.pointer.py);
    state.pointer.vx = vx;
    state.pointer.vy = vy;
    state.pointer.px = p.x;
    state.pointer.py = p.y;
    state.pointer.x = p.x;
    state.pointer.y = p.y;

    const strength = 0.9 + state.settings.wind * 1.4;
    pushWind(p.x, p.y, vx * strength * 0.02, vy * strength * 0.02, 160);
  }

  function onPointerUp(e) {
    if (!state.pointer.down) return;
    if (state.pointer.id !== (e.pointerId ?? "mouse")) return;
    state.pointer.down = false;
    state.pointer.id = null;
    saveSoon(true);
  }

  function hookUi() {
    btnPause.addEventListener("click", () => setPaused(!state.paused));
    btnMute.addEventListener("click", () => setMuted(!state.muted));
    btnReset.addEventListener("click", () => {
      resetGarden(true);
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
      saveSoon(true);
    });

    btnReseed.addEventListener("click", () => {
      setSeed((Date.now() >>> 0) ^ randInt(1 << 16));
      resetGarden(true);
      saveSoon(true);
    });

    seedInput.addEventListener("change", () => {
      setSeed(niceSeed(seedInput.value));
      resetGarden(true);
      saveSoon(true);
    });

    consistency.addEventListener("input", () => {
      state.settings.consistency = clamp(Number(consistency.value) / 100, 0, 1);
      consistencyVal.textContent = consistency.value;
      saveSoon(false);
    });

    wind.addEventListener("input", () => {
      state.settings.wind = clamp(Number(wind.value) / 100, 0, 1);
      windVal.textContent = wind.value;
      saveSoon(false);
    });

    density.addEventListener("input", () => {
      state.settings.linkDist = clamp(Number(density.value), 20, 240);
      densityVal.textContent = density.value;
      saveSoon(false);
    });

    autoGrow.addEventListener("change", () => {
      state.settings.autoGrow = autoGrow.checked;
      saveSoon(true);
    });

    remember.addEventListener("change", () => {
      state.settings.remember = remember.checked;
      if (!state.settings.remember) {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {
          // ignore
        }
      }
      saveSoon(true);
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "h" || e.key === "H") {
        togglePanel();
        e.preventDefault();
      } else if (e.key === " " || e.code === "Space") {
        setPaused(!state.paused);
        e.preventDefault();
      } else if (e.key === "m" || e.key === "M") {
        setMuted(!state.muted);
        e.preventDefault();
      } else if (e.key === "r" || e.key === "R") {
        resetGarden(true);
        saveSoon(true);
        e.preventDefault();
      }
    });
  }

  function boot() {
    resize();
    const defaultSeed = (Date.now() >>> 0) ^ ((Math.random() * 1e9) | 0);
    setSeed(defaultSeed);

    applySettings(state.settings);

    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setPaused(true);
      setStatus("warn", "Motion is reduced");
      panel.hidden = false;
    } else {
      setStatus("ok", "Idle");
    }

    const loaded = loadSaved();
    if (!loaded) resetGarden(true);

    hookUi();
    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });

    window.addEventListener("resize", () => {
      resize();
      saveSoon(false);
    });

    raf();
  }

  boot();
})();
