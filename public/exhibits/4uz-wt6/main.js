(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });

  const el = {
    nodes: $("#nodes"),
    nodesOut: $("#nodesOut"),
    noise: $("#noise"),
    noiseOut: $("#noiseOut"),
    pulse: $("#pulse"),
    pulseOut: $("#pulseOut"),
    axSym: $("#axSym"),
    axTrans: $("#axTrans"),
    axNoIso: $("#axNoIso"),
    axSound: $("#axSound"),
    btnReset: $("#btnReset"),
    btnPause: $("#btnPause"),
    strainFill: $("#strainFill"),
    strainText: $("#strainText"),
  };

  const STORAGE_KEY = "4uz-wt6.settings";

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function rand() {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function nowSeed() {
    const s = `${Date.now()}-${Math.random()}`;
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h >>> 0;
  }

  const cam = {
    x: 0,
    y: 0,
    z: 1,
  };

  function worldToScreen(p) {
    const w = canvas.width;
    const h = canvas.height;
    return {
      x: (p.x - cam.x) * cam.z + w * 0.5,
      y: (p.y - cam.y) * cam.z + h * 0.5,
    };
  }

  function screenToWorld(p) {
    const w = canvas.width;
    const h = canvas.height;
    return {
      x: (p.x - w * 0.5) / cam.z + cam.x,
      y: (p.y - h * 0.5) / cam.z + cam.y,
    };
  }

  const state = {
    seed: nowSeed(),
    rand: null,
    paused: false,
    nodesCount: 44,
    edgeNoise: 18,
    pulse: 36,
    axSym: true,
    axTrans: false,
    axNoIso: true,
    axSound: false,
    nodes: [],
    edges: null,
    constraints: [],
    constraintAcc: 0,
    lastT: 0,
    strainSmooth: 0,
    settleLatch: 0,
    audio: {
      ctx: null,
      gain: null,
      enabled: false,
      lastPing: 0,
    },
  };

  function saveSettings() {
    const payload = {
      nodesCount: state.nodesCount,
      edgeNoise: state.edgeNoise,
      pulse: state.pulse,
      axSym: state.axSym,
      axTrans: state.axTrans,
      axNoIso: state.axNoIso,
      axSound: state.axSound,
      cam: { x: cam.x, y: cam.y, z: cam.z },
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {}
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (typeof s.nodesCount === "number") state.nodesCount = clamp(s.nodesCount, 12, 90);
      if (typeof s.edgeNoise === "number") state.edgeNoise = clamp(s.edgeNoise, 0, 100);
      if (typeof s.pulse === "number") state.pulse = clamp(s.pulse, 0, 100);
      if (typeof s.axSym === "boolean") state.axSym = s.axSym;
      if (typeof s.axTrans === "boolean") state.axTrans = s.axTrans;
      if (typeof s.axNoIso === "boolean") state.axNoIso = s.axNoIso;
      if (typeof s.axSound === "boolean") state.axSound = s.axSound;
      if (s.cam && typeof s.cam.x === "number" && typeof s.cam.y === "number" && typeof s.cam.z === "number") {
        cam.x = s.cam.x;
        cam.y = s.cam.y;
        cam.z = clamp(s.cam.z, 0.2, 5);
      }
    } catch (_) {}
  }

  function setPressed(btn, v) {
    btn.setAttribute("aria-pressed", v ? "true" : "false");
  }

  function initUIFromState() {
    el.nodes.value = String(state.nodesCount);
    el.nodesOut.textContent = String(state.nodesCount);
    el.noise.value = String(state.edgeNoise);
    el.noiseOut.textContent = String(state.edgeNoise);
    el.pulse.value = String(state.pulse);
    el.pulseOut.textContent = String(state.pulse);
    setPressed(el.axSym, state.axSym);
    setPressed(el.axTrans, state.axTrans);
    setPressed(el.axNoIso, state.axNoIso);
    setPressed(el.axSound, state.axSound);
    setPressed(el.btnPause, state.paused);
  }

  function makeWorld() {
    state.rand = mulberry32(state.seed);
    const N = state.nodesCount | 0;
    state.nodes = [];
    state.constraints = [];
    state.constraintAcc = 0;
    state.strainSmooth = 0;
    state.settleLatch = 0;

    const radius = 220;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const jitter = (state.rand() - 0.5) * 35;
      const r = radius + jitter;
      state.nodes.push({
        id: i,
        x: Math.cos(a) * r + (state.rand() - 0.5) * 40,
        y: Math.sin(a) * r + (state.rand() - 0.5) * 40,
        vx: (state.rand() - 0.5) * 40,
        vy: (state.rand() - 0.5) * 40,
        pin: false,
        hue: (i * 360) / N,
      });
    }

    state.edges = new Uint8Array(N * N);
    const base = 0.06;
    const extra = (state.edgeNoise / 100) * 0.22;
    const p = clamp(base + extra, 0, 0.35);
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        if (i === j) continue;
        state.edges[i * N + j] = state.rand() < p ? 1 : 0;
      }
    }

    if (state.axSym) applySymmetry(1);
    if (state.axNoIso) applyNoIsolates(1);
  }

  function applySymmetry(intensity) {
    const N = state.nodes.length;
    const e = state.edges;
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const a = e[i * N + j];
        const b = e[j * N + i];
        if (a === b) continue;
        const v = state.rand() < intensity ? (a | b) : (state.rand() < 0.5 ? a : b);
        e[i * N + j] = v;
        e[j * N + i] = v;
      }
    }
  }

  function degree(i) {
    const N = state.nodes.length;
    const e = state.edges;
    let d = 0;
    const row = i * N;
    for (let j = 0; j < N; j++) {
      if (i === j) continue;
      d += e[row + j] ? 1 : 0;
      d += e[j * N + i] ? 1 : 0;
    }
    return d;
  }

  function applyNoIsolates(intensity) {
    const N = state.nodes.length;
    const e = state.edges;
    for (let i = 0; i < N; i++) {
      if (degree(i) > 0) continue;
      if (state.rand() > intensity) continue;
      let j = (state.rand() * N) | 0;
      if (j === i) j = (j + 1) % N;
      e[i * N + j] = 1;
      if (state.axSym) e[j * N + i] = 1;
    }
  }

  function applyTransitivity(dt) {
    const N = state.nodes.length;
    const e = state.edges;
    const loops = clamp(((N * N) / 6) | 0, 60, 800);
    const p = clamp(0.26 + (state.edgeNoise / 100) * 0.22, 0.12, 0.62) * clamp(dt * 1.6, 0, 1);
    for (let t = 0; t < loops; t++) {
      const i = (state.rand() * N) | 0;
      let j = (state.rand() * N) | 0;
      let k = (state.rand() * N) | 0;
      if (j === i) j = (j + 1) % N;
      if (k === j) k = (k + 1) % N;
      if (!e[i * N + j]) continue;
      if (!e[j * N + k]) continue;
      const idx = i * N + k;
      if (e[idx]) continue;
      if (state.rand() < p) {
        e[idx] = 1;
        if (state.axSym) e[k * N + i] = 1;
      }
    }
  }

  function toggleEdge(i, j, v) {
    const N = state.nodes.length;
    const idx = i * N + j;
    state.edges[idx] = v ? 1 : 0;
    if (state.axSym) state.edges[j * N + i] = v ? 1 : 0;
  }

  function addConstraint() {
    const N = state.nodes.length;
    if (N < 2) return;
    let a = (state.rand() * N) | 0;
    let b = (state.rand() * N) | 0;
    if (a === b) b = (b + 1) % N;

    const wantEdge = state.rand() < 0.52 ? 1 : 0;
    const life = lerp(1.5, 4.2, state.rand());
    const strength = lerp(0.35, 1.0, state.rand());

    state.constraints.push({
      a,
      b,
      wantEdge,
      life,
      t: 0,
      strength,
      phase: state.rand() * Math.PI * 2,
    });
  }

  function stepConstraints(dt) {
    const N = state.nodes.length;
    const rate = (state.pulse / 100) * 2.6;
    state.constraintAcc += rate * dt;
    while (state.constraintAcc >= 1) {
      state.constraintAcc -= 1;
      addConstraint();
    }

    const e = state.edges;
    let unsat = 0;
    for (let i = state.constraints.length - 1; i >= 0; i--) {
      const c = state.constraints[i];
      c.t += dt;
      const alive = c.t < c.life;
      if (!alive) {
        state.constraints.splice(i, 1);
        continue;
      }

      const idx = c.a * N + c.b;
      const has = e[idx] ? 1 : 0;
      if (c.wantEdge !== has) unsat++;

      const flipP = clamp(c.strength * dt * 0.9, 0, 0.28);
      if (c.wantEdge && !has) {
        if (state.rand() < flipP) toggleEdge(c.a, c.b, 1);
      } else if (!c.wantEdge && has) {
        if (state.rand() < flipP) toggleEdge(c.a, c.b, 0);
      }
    }
    return { unsat };
  }

  function stepPhysics(dt) {
    const N = state.nodes.length;
    const e = state.edges;
    const nodes = state.nodes;

    const friction = 0.92;
    const kLink = 0.0009;
    const kRepel = 14000;
    const minDist = 24;
    const rest = 90;

    const fx = new Float32Array(N);
    const fy = new Float32Array(N);

    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const ni = nodes[i];
        const nj = nodes[j];
        const dx = nj.x - ni.x;
        const dy = nj.y - ni.y;
        const d2 = dx * dx + dy * dy + 0.001;
        const d = Math.sqrt(d2);
        const ux = dx / d;
        const uy = dy / d;

        const linked = (e[i * N + j] | e[j * N + i]) ? 1 : 0;
        if (linked) {
          const stretch = d - rest;
          const f = kLink * stretch * d;
          fx[i] += ux * f;
          fy[i] += uy * f;
          fx[j] -= ux * f;
          fy[j] -= uy * f;
        } else {
          const dd = Math.max(minDist, d);
          const f = (kRepel / (dd * dd)) * 0.0006;
          fx[i] -= ux * f;
          fy[i] -= uy * f;
          fx[j] += ux * f;
          fy[j] += uy * f;
        }
      }
    }

    for (let i = 0; i < state.constraints.length; i++) {
      const c = state.constraints[i];
      const a = nodes[c.a];
      const b = nodes[c.b];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy + 0.001;
      const d = Math.sqrt(d2);
      const ux = dx / d;
      const uy = dy / d;
      const alive = 1 - c.t / c.life;
      const s = c.strength * alive;
      const f = s * 0.028;
      if (c.wantEdge) {
        fx[c.a] += ux * f;
        fy[c.a] += uy * f;
        fx[c.b] -= ux * f;
        fy[c.b] -= uy * f;
      } else {
        fx[c.a] -= ux * f;
        fy[c.a] -= uy * f;
        fx[c.b] += ux * f;
        fy[c.b] += uy * f;
      }
    }

    for (let i = 0; i < N; i++) {
      const n = nodes[i];
      if (n.pin) {
        n.vx = 0;
        n.vy = 0;
        continue;
      }
      n.vx = (n.vx + fx[i] * dt * 60) * friction;
      n.vy = (n.vy + fy[i] * dt * 60) * friction;
      n.x += n.vx * dt * 60;
      n.y += n.vy * dt * 60;
    }
  }

  function computeStrain(extraUnsat) {
    const N = state.nodes.length;
    const C = state.constraints.length;
    let isolates = 0;
    if (state.axNoIso) {
      for (let i = 0; i < N; i++) if (degree(i) === 0) isolates++;
    }
    const u = extraUnsat.unsat;
    const base = C > 0 ? u / C : 0;
    const isoTerm = N > 0 ? isolates / N : 0;
    const transTerm = state.axTrans ? 0.07 : 0;
    return clamp(base * 0.85 + isoTerm * 0.55 + transTerm, 0, 1);
  }

  function maybePing(strain, t) {
    if (!state.axSound) return;
    if (!state.audio.enabled) return;
    const a = state.audio;
    if (!a.ctx || a.ctx.state !== "running") return;

    const threshold = 0.15;
    const cool = 1.1;
    const low = strain < threshold;
    if (low) state.settleLatch += 1;
    else state.settleLatch = 0;

    if (state.settleLatch === 10 && t - a.lastPing > cool) {
      a.lastPing = t;
      const osc = a.ctx.createOscillator();
      const g = a.ctx.createGain();
      const base = 180 + state.rand() * 120;
      osc.type = "sine";
      osc.frequency.setValueAtTime(base, a.ctx.currentTime);
      g.gain.setValueAtTime(0.0001, a.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.05, a.ctx.currentTime + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, a.ctx.currentTime + 0.18);
      osc.connect(g);
      g.connect(a.gain);
      osc.start();
      osc.stop(a.ctx.currentTime + 0.2);
    }
  }

  function draw(t, dt) {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(cam.z, cam.z);
    ctx.translate(-cam.x, -cam.y);

    const N = state.nodes.length;
    const e = state.edges;

    ctx.lineWidth = 1 / cam.z;

    for (let i = 0; i < N; i++) {
      const ni = state.nodes[i];
      for (let j = i + 1; j < N; j++) {
        const nj = state.nodes[j];
        const a = e[i * N + j] ? 1 : 0;
        const b = e[j * N + i] ? 1 : 0;
        if (!a && !b) continue;

        const dx = nj.x - ni.x;
        const dy = nj.y - ni.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        const alpha = clamp(0.06 + (1 / (1 + d / 140)) * 0.18, 0.05, 0.22);
        const both = a && b;
        ctx.strokeStyle = both ? `rgba(124,216,255,${alpha})` : `rgba(255,112,168,${alpha})`;
        ctx.beginPath();
        ctx.moveTo(ni.x, ni.y);
        ctx.lineTo(nj.x, nj.y);
        ctx.stroke();

        const dir = a && !b ? 1 : b && !a ? -1 : 0;
        if (dir !== 0) {
          const tx = lerp(ni.x, nj.x, dir === 1 ? 0.66 : 0.34);
          const ty = lerp(ni.y, nj.y, dir === 1 ? 0.66 : 0.34);
          ctx.fillStyle = `rgba(233,238,247,${alpha * 0.85})`;
          ctx.beginPath();
          ctx.arc(tx, ty, 1.6 / cam.z, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    for (let i = 0; i < state.constraints.length; i++) {
      const c = state.constraints[i];
      const a = state.nodes[c.a];
      const b = state.nodes[c.b];
      const alive = 1 - c.t / c.life;
      const pulse = 0.5 + 0.5 * Math.sin(t * 6 + c.phase);
      const alpha = clamp(0.08 + alive * 0.25, 0.08, 0.32);
      const col = c.wantEdge ? `rgba(255,112,168,${alpha})` : `rgba(255,226,125,${alpha})`;
      ctx.strokeStyle = col;
      ctx.lineWidth = (1.2 + pulse * 1.1) / cam.z;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.lineWidth = 1 / cam.z;
      ctx.beginPath();
      ctx.arc(a.x, a.y, (10 + pulse * 8) / cam.z, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (let i = 0; i < N; i++) {
      const n = state.nodes[i];
      const r = (4.2 + (n.pin ? 1.5 : 0)) / cam.z;
      const glow = 14 / cam.z;
      const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, glow);
      g.addColorStop(0, `rgba(124,216,255,${n.pin ? 0.22 : 0.14})`);
      g.addColorStop(1, "rgba(124,216,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(n.x, n.y, glow, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `hsla(${n.hue}, 70%, 70%, 0.92)`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = n.pin ? "rgba(255,255,255,0.65)" : "rgba(255,255,255,0.22)";
      ctx.lineWidth = (n.pin ? 2.1 : 1.2) / cam.z;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r + 1.4 / cam.z, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function resize() {
    const dpr = Math.max(1, Math.min(2.25, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function hitNode(screenX, screenY) {
    const p = screenToWorld({ x: screenX, y: screenY });
    const N = state.nodes.length;
    let best = -1;
    let bestD2 = Infinity;
    const r = 10 / cam.z;
    const rr = r * r;
    for (let i = 0; i < N; i++) {
      const n = state.nodes[i];
      const dx = n.x - p.x;
      const dy = n.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr && d2 < bestD2) {
        best = i;
        bestD2 = d2;
      }
    }
    return best;
  }

  const pointer = {
    down: false,
    id: null,
    mode: "none",
    sx: 0,
    sy: 0,
    lastX: 0,
    lastY: 0,
    dragNode: -1,
    moved: 0,
  };

  function onPointerDown(ev) {
    canvas.setPointerCapture(ev.pointerId);
    pointer.down = true;
    pointer.id = ev.pointerId;
    pointer.sx = ev.clientX;
    pointer.sy = ev.clientY;
    pointer.lastX = ev.clientX;
    pointer.lastY = ev.clientY;
    pointer.moved = 0;
    pointer.dragNode = hitNode(ev.clientX, ev.clientY);
    pointer.mode = pointer.dragNode >= 0 ? "node" : "pan";
  }

  function onPointerMove(ev) {
    if (!pointer.down || ev.pointerId !== pointer.id) return;
    const dx = ev.clientX - pointer.lastX;
    const dy = ev.clientY - pointer.lastY;
    pointer.lastX = ev.clientX;
    pointer.lastY = ev.clientY;
    pointer.moved += Math.abs(dx) + Math.abs(dy);

    if (pointer.mode === "pan") {
      cam.x -= dx / cam.z;
      cam.y -= dy / cam.z;
      saveSettings();
      return;
    }

    if (pointer.mode === "node" && pointer.dragNode >= 0) {
      const n = state.nodes[pointer.dragNode];
      const w = screenToWorld({ x: ev.clientX, y: ev.clientY });
      n.x = w.x;
      n.y = w.y;
      n.vx = 0;
      n.vy = 0;
    }
  }

  function onPointerUp(ev) {
    if (ev.pointerId !== pointer.id) return;
    pointer.down = false;
    pointer.id = null;
    if (pointer.mode === "node" && pointer.dragNode >= 0 && pointer.moved < 8) {
      const n = state.nodes[pointer.dragNode];
      n.pin = !n.pin;
    }
    pointer.mode = "none";
    pointer.dragNode = -1;
  }

  function onWheel(ev) {
    ev.preventDefault();
    const mx = ev.clientX;
    const my = ev.clientY;
    const before = screenToWorld({ x: mx, y: my });
    const dz = Math.exp(clamp(-ev.deltaY * 0.0012, -0.2, 0.2));
    cam.z = clamp(cam.z * dz, 0.2, 5);
    const after = screenToWorld({ x: mx, y: my });
    cam.x += before.x - after.x;
    cam.y += before.y - after.y;
    saveSettings();
  }

  function ensureAudio() {
    if (state.audio.enabled && state.audio.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ac = new AC();
      const gain = ac.createGain();
      gain.gain.value = 0.35;
      gain.connect(ac.destination);
      state.audio.ctx = ac;
      state.audio.gain = gain;
      state.audio.enabled = true;
    } catch (_) {}
  }

  function setSound(on) {
    state.axSound = !!on;
    if (state.axSound) ensureAudio();
    saveSettings();
  }

  function bindUI() {
    const scheduleSave = (() => {
      let t = 0;
      return () => {
        window.clearTimeout(t);
        t = window.setTimeout(saveSettings, 120);
      };
    })();

    el.nodes.addEventListener("input", () => {
      state.nodesCount = clamp(parseInt(el.nodes.value, 10) || 44, 12, 90);
      el.nodesOut.textContent = String(state.nodesCount);
      scheduleSave();
    });
    el.nodes.addEventListener("change", () => {
      state.seed = nowSeed();
      makeWorld();
      saveSettings();
    });

    el.noise.addEventListener("input", () => {
      state.edgeNoise = clamp(parseInt(el.noise.value, 10) || 0, 0, 100);
      el.noiseOut.textContent = String(state.edgeNoise);
      scheduleSave();
    });
    el.noise.addEventListener("change", () => {
      state.seed = nowSeed();
      makeWorld();
      saveSettings();
    });

    el.pulse.addEventListener("input", () => {
      state.pulse = clamp(parseInt(el.pulse.value, 10) || 0, 0, 100);
      el.pulseOut.textContent = String(state.pulse);
      scheduleSave();
    });
    el.pulse.addEventListener("change", saveSettings);

    el.axSym.addEventListener("click", () => {
      state.axSym = !state.axSym;
      setPressed(el.axSym, state.axSym);
      if (state.axSym) applySymmetry(1);
      saveSettings();
    });

    el.axTrans.addEventListener("click", () => {
      state.axTrans = !state.axTrans;
      setPressed(el.axTrans, state.axTrans);
      saveSettings();
    });

    el.axNoIso.addEventListener("click", () => {
      state.axNoIso = !state.axNoIso;
      setPressed(el.axNoIso, state.axNoIso);
      saveSettings();
    });

    el.axSound.addEventListener("click", async () => {
      const next = !state.axSound;
      setPressed(el.axSound, next);
      setSound(next);
      if (state.audio.ctx && state.audio.ctx.state === "suspended") {
        try {
          await state.audio.ctx.resume();
        } catch (_) {}
      }
    });

    el.btnReset.addEventListener("click", () => {
      state.seed = nowSeed();
      makeWorld();
      saveSettings();
    });

    el.btnPause.addEventListener("click", () => {
      state.paused = !state.paused;
      setPressed(el.btnPause, state.paused);
      el.btnPause.textContent = state.paused ? "Play" : "Pause";
      saveSettings();
    });

    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerup", onPointerUp, { passive: true });
    canvas.addEventListener("pointercancel", onPointerUp, { passive: true });
    canvas.addEventListener("wheel", onWheel, { passive: false });

    window.addEventListener("resize", resize, { passive: true });
  }

  function stepFrame(ts) {
    resize();
    const t = ts * 0.001;
    if (!state.lastT) state.lastT = t;
    const dt = clamp(t - state.lastT, 0, 0.05);
    state.lastT = t;

    if (!state.paused) {
      const cRes = stepConstraints(dt);
      if (state.axTrans) applyTransitivity(dt);
      if (state.axSym) applySymmetry(clamp(dt * 0.8, 0, 1));
      if (state.axNoIso) applyNoIsolates(clamp(dt * 0.9, 0, 1));
      stepPhysics(dt);

      const strain = computeStrain(cRes);
      state.strainSmooth = lerp(state.strainSmooth, strain, 0.12);
      maybePing(state.strainSmooth, t);

      const pct = Math.round(state.strainSmooth * 100);
      el.strainText.textContent = String(pct);
      el.strainFill.style.width = `${pct}%`;
    }

    draw(t, dt);
    requestAnimationFrame(stepFrame);
  }

  loadSettings();
  initUIFromState();
  if (state.axSound) ensureAudio();
  bindUI();
  makeWorld();
  requestAnimationFrame(stepFrame);
})();

