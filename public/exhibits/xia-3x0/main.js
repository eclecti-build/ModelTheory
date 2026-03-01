(() => {
  "use strict";

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a = 1) => Math.random() * a;
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];

  const storageKey = "xia-3x0.satisfactionEngine.v1";
  const loadPrefs = () => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  };
  const savePrefs = (prefs) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  };

  const prefs = loadPrefs();

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const elTheory = document.getElementById("theory");
  const elN = document.getElementById("n");
  const elNLabel = document.getElementById("nLabel");
  const elPause = document.getElementById("pause");
  const elReseed = document.getElementById("reseed");
  const elShuffle = document.getElementById("shuffle");
  const elStats = document.getElementById("stats");
  const elClearSel = document.getElementById("clearSel");
  const elSound = document.getElementById("sound");
  const elSoundLabel = document.getElementById("soundLabel");

  const theories = {
    equivalence: {
      name: "Equivalence relation",
      notes: [
        "Reflexive",
        "Symmetric",
        "Transitive"
      ]
    },
    partialOrder: {
      name: "Partial order",
      notes: [
        "Reflexive",
        "Antisymmetric",
        "Transitive"
      ]
    },
    tournament: {
      name: "Tournament",
      notes: [
        "For each pair, pick one direction",
        "No ties"
      ]
    },
    random: {
      name: "No rules",
      notes: [
        "Just motion and light",
        "You can still toggle edges"
      ]
    }
  };

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t: 0,
    paused: false,
    theory: prefs.theory && theories[prefs.theory] ? prefs.theory : "equivalence",
    n: clamp((prefs.n | 0) || 18, 6, 34),
    selected: -1,
    hovered: -1,
    dragging: -1,
    dragOffsetX: 0,
    dragOffsetY: 0,
    pin: new Uint8Array(0),
    pos: new Float32Array(0),
    vel: new Float32Array(0),
    R: new Uint8Array(0),
    lastScore: null,
    lastScoreAt: 0,
    sound: !!prefs.sound,
    audio: {
      ctx: null,
      lastBeepAt: 0
    }
  };

  const idx = (i, j) => i * state.n + j;
  const getR = (i, j) => state.R[idx(i, j)];
  const setR = (i, j, v) => { state.R[idx(i, j)] = v ? 1 : 0; };
  const toggleR = (i, j) => { state.R[idx(i, j)] ^= 1; };

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    state.dpr = dpr;
    state.w = Math.max(1, r.width);
    state.h = Math.max(1, r.height);
    canvas.width = Math.floor(state.w * dpr);
    canvas.height = Math.floor(state.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const newLayout = () => {
    const n = state.n;
    state.pos = new Float32Array(n * 2);
    state.vel = new Float32Array(n * 2);
    state.pin = new Uint8Array(n);
    const cx = state.w * 0.5;
    const cy = state.h * 0.52;
    const rad = Math.min(state.w, state.h) * 0.33;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(0.7);
      const rr = rad * (0.55 + rand(0.45));
      state.pos[i * 2 + 0] = cx + Math.cos(a) * rr;
      state.pos[i * 2 + 1] = cy + Math.sin(a) * rr;
      state.vel[i * 2 + 0] = rand(0.2) - 0.1;
      state.vel[i * 2 + 1] = rand(0.2) - 0.1;
    }
  };

  const reseedRelation = () => {
    const n = state.n;
    state.R = new Uint8Array(n * n);

    const th = state.theory;
    if (th === "equivalence") {
      for (let i = 0; i < n; i++) setR(i, i, 1);
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const v = Math.random() < 0.33 ? 1 : 0;
          setR(i, j, v);
          setR(j, i, v);
        }
      }
    } else if (th === "partialOrder") {
      for (let i = 0; i < n; i++) setR(i, i, 1);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          setR(i, j, Math.random() < 0.18 ? 1 : 0);
        }
      }
      // bias toward acyclic: drop one direction on many pairs
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (getR(i, j) && getR(j, i)) {
            if (Math.random() < 0.5) setR(i, j, 0);
            else setR(j, i, 0);
          }
        }
      }
    } else if (th === "tournament") {
      for (let i = 0; i < n; i++) setR(i, i, 0);
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const dir = Math.random() < 0.5;
          setR(i, j, dir ? 1 : 0);
          setR(j, i, dir ? 0 : 1);
        }
      }
    } else {
      for (let i = 0; i < n; i++) setR(i, i, 0);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          setR(i, j, Math.random() < 0.16 ? 1 : 0);
        }
      }
    }
  };

  const setN = (n) => {
    state.n = clamp(n | 0, 6, 34);
    elN.value = String(state.n);
    elNLabel.textContent = String(state.n);
    newLayout();
    reseedRelation();
    state.selected = -1;
    state.hovered = -1;
    state.dragging = -1;
    state.lastScore = null;
    state.lastScoreAt = 0;
    savePrefs({ ...prefs, n: state.n, theory: state.theory, sound: state.sound });
  };

  const setTheory = (key) => {
    state.theory = theories[key] ? key : "equivalence";
    elTheory.value = state.theory;
    reseedRelation();
    state.selected = -1;
    state.hovered = -1;
    state.lastScore = null;
    state.lastScoreAt = 0;
    savePrefs({ ...prefs, n: state.n, theory: state.theory, sound: state.sound });
  };

  const ensureAudio = async () => {
    if (!state.sound) return;
    if (!state.audio.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      state.audio.ctx = new AC();
    }
    if (state.audio.ctx.state === "suspended") {
      try { await state.audio.ctx.resume(); } catch { /* ignore */ }
    }
  };

  const beep = (tone, dur, gain) => {
    const ac = state.audio.ctx;
    if (!ac) return;
    const now = ac.currentTime;
    if (now - state.audio.lastBeepAt < 0.03) return;
    state.audio.lastBeepAt = now;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "sine";
    o.frequency.value = tone;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g).connect(ac.destination);
    o.start(now);
    o.stop(now + dur + 0.02);
  };

  const density = () => {
    const n = state.n;
    let e = 0;
    let total = 0;
    if (state.theory === "equivalence") {
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { e += getR(i, j); total++; }
    } else if (state.theory === "tournament") {
      total = (n * (n - 1)) / 2;
      e = total;
    } else {
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) { e += getR(i, j); total++; }
    }
    return total ? e / total : 0;
  };

  const estimateScore = () => {
    const n = state.n;
    const th = state.theory;
    let violations = 0;
    let checks = 0;

    const sampleTriples = Math.min(320, n * n * 2);
    const samplePairs = Math.min(460, n * n * 2);

    if (th === "equivalence") {
      for (let i = 0; i < n; i++) { checks++; if (!getR(i, i)) violations++; }
      for (let s = 0; s < samplePairs; s++) {
        const i = (Math.random() * n) | 0;
        let j = (Math.random() * n) | 0;
        if (i === j) j = (j + 1) % n;
        checks++;
        if (getR(i, j) !== getR(j, i)) violations++;
      }
      for (let s = 0; s < sampleTriples; s++) {
        const i = (Math.random() * n) | 0;
        const j = (Math.random() * n) | 0;
        const k = (Math.random() * n) | 0;
        checks++;
        if (getR(i, j) && getR(j, k) && !getR(i, k)) violations++;
      }
    } else if (th === "partialOrder") {
      for (let i = 0; i < n; i++) { checks++; if (!getR(i, i)) violations++; }
      for (let s = 0; s < samplePairs; s++) {
        const i = (Math.random() * n) | 0;
        let j = (Math.random() * n) | 0;
        if (i === j) j = (j + 1) % n;
        checks++;
        if (getR(i, j) && getR(j, i)) violations++;
      }
      for (let s = 0; s < sampleTriples; s++) {
        const i = (Math.random() * n) | 0;
        const j = (Math.random() * n) | 0;
        const k = (Math.random() * n) | 0;
        checks++;
        if (getR(i, j) && getR(j, k) && !getR(i, k)) violations++;
      }
    } else if (th === "tournament") {
      for (let s = 0; s < samplePairs; s++) {
        const i = (Math.random() * n) | 0;
        let j = (Math.random() * n) | 0;
        if (i === j) j = (j + 1) % n;
        checks++;
        const a = getR(i, j);
        const b = getR(j, i);
        if (a + b !== 1) violations++;
      }
    } else {
      checks = 1;
      violations = 0;
    }

    const score = 1 - violations / Math.max(1, checks);
    return { score: clamp(score, 0, 1), violations, checks };
  };

  const componentColors = () => {
    const n = state.n;
    const parent = new Int32Array(n);
    for (let i = 0; i < n; i++) parent[i] = i;
    const find = (x) => {
      while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
      return x;
    };
    const unite = (a, b) => {
      a = find(a); b = find(b);
      if (a !== b) parent[b] = a;
    };
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (getR(i, j) && getR(j, i)) unite(i, j);
      }
    }
    const map = new Map();
    let k = 0;
    const hueFor = (root) => {
      if (!map.has(root)) map.set(root, k++);
      const v = map.get(root);
      return (v * 57) % 360;
    };
    const hues = new Float32Array(n);
    for (let i = 0; i < n; i++) hues[i] = hueFor(find(i));
    return hues;
  };

  const tournamentStrength = () => {
    const n = state.n;
    const s = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let out = 0, inn = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        out += getR(i, j);
        inn += getR(j, i);
      }
      s[i] = out - inn;
    }
    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < n; i++) { mn = Math.min(mn, s[i]); mx = Math.max(mx, s[i]); }
    const span = Math.max(1e-6, mx - mn);
    for (let i = 0; i < n; i++) s[i] = (s[i] - mn) / span;
    return s;
  };

  const orderRank = () => {
    const n = state.n;
    const rank = new Float32Array(n);
    for (let i = 0; i < n; i++) rank[i] = rand(1);
    // a few relaxation passes
    for (let pass = 0; pass < 10; pass++) {
      for (let i = 0; i < n; i++) {
        let best = rank[i];
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          if (getR(j, i) && !getR(i, j)) best = Math.max(best, rank[j] + 0.06);
        }
        rank[i] = lerp(rank[i], clamp(best, 0, 1), 0.5);
      }
    }
    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < n; i++) { mn = Math.min(mn, rank[i]); mx = Math.max(mx, rank[i]); }
    const span = Math.max(1e-6, mx - mn);
    for (let i = 0; i < n; i++) rank[i] = (rank[i] - mn) / span;
    return rank;
  };

  const repairStep = () => {
    const n = state.n;
    const th = state.theory;

    if (th === "random") return;

    if (th === "equivalence") {
      const i0 = (Math.random() * n) | 0;
      if (!getR(i0, i0)) setR(i0, i0, 1);

      const i = (Math.random() * n) | 0;
      let j = (Math.random() * n) | 0;
      if (i === j) j = (j + 1) % n;
      const a = getR(i, j);
      const b = getR(j, i);
      if (a !== b) {
        const v = Math.random() < 0.5 ? a : b;
        setR(i, j, v);
        setR(j, i, v);
      }

      const x = (Math.random() * n) | 0;
      const y = (Math.random() * n) | 0;
      const z = (Math.random() * n) | 0;
      if (getR(x, y) && getR(y, z) && !getR(x, z)) {
        setR(x, z, 1);
        setR(z, x, 1);
      }
      return;
    }

    if (th === "partialOrder") {
      const i0 = (Math.random() * n) | 0;
      if (!getR(i0, i0)) setR(i0, i0, 1);

      const i = (Math.random() * n) | 0;
      let j = (Math.random() * n) | 0;
      if (i === j) j = (j + 1) % n;
      if (getR(i, j) && getR(j, i)) {
        if (Math.random() < 0.5) setR(i, j, 0);
        else setR(j, i, 0);
      }

      const x = (Math.random() * n) | 0;
      const y = (Math.random() * n) | 0;
      const z = (Math.random() * n) | 0;
      if (getR(x, y) && getR(y, z) && !getR(x, z)) {
        // if this would force a symmetry violation, drop a premise instead
        if (x !== z && getR(z, x)) {
          if (Math.random() < 0.5) setR(x, y, 0);
          else setR(y, z, 0);
        } else {
          setR(x, z, 1);
        }
      }
      return;
    }

    if (th === "tournament") {
      const i = (Math.random() * n) | 0;
      let j = (Math.random() * n) | 0;
      if (i === j) j = (j + 1) % n;
      const a = getR(i, j);
      const b = getR(j, i);
      if (a + b !== 1) {
        const dir = Math.random() < 0.5;
        setR(i, j, dir ? 1 : 0);
        setR(j, i, dir ? 0 : 1);
      }
      setR(i, i, 0);
      setR(j, j, 0);
    }
  };

  const stepPhysics = (dt) => {
    const n = state.n;
    const pos = state.pos;
    const vel = state.vel;
    const w = state.w;
    const h = state.h;

    const repK = 6400 / Math.max(1, n);
    const springK = 0.032;
    const damp = 0.92;
    const centerK = 0.0028;

    // repulsion
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const ax = pos[i * 2 + 0], ay = pos[i * 2 + 1];
        const bx = pos[j * 2 + 0], by = pos[j * 2 + 1];
        let dx = ax - bx, dy = ay - by;
        const d2 = dx * dx + dy * dy + 0.01;
        const inv = 1 / Math.sqrt(d2);
        const f = repK * inv * inv;
        dx *= inv; dy *= inv;
        vel[i * 2 + 0] += dx * f * dt;
        vel[i * 2 + 1] += dy * f * dt;
        vel[j * 2 + 0] -= dx * f * dt;
        vel[j * 2 + 1] -= dy * f * dt;
      }
    }

    // springs from edges
    const th = state.theory;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let link = 0;
        if (th === "equivalence") link = getR(i, j) && getR(j, i);
        else if (th === "tournament") link = 1;
        else link = getR(i, j) || getR(j, i);
        if (!link) continue;

        const ax = pos[i * 2 + 0], ay = pos[i * 2 + 1];
        const bx = pos[j * 2 + 0], by = pos[j * 2 + 1];
        const dx = bx - ax, dy = by - ay;
        const d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
        const rest = 56 + 8 * Math.sin((i + j) * 0.7);
        const f = (d - rest) * springK;
        const ux = dx / d, uy = dy / d;
        vel[i * 2 + 0] += ux * f * dt;
        vel[i * 2 + 1] += uy * f * dt;
        vel[j * 2 + 0] -= ux * f * dt;
        vel[j * 2 + 1] -= uy * f * dt;
      }
    }

    // center pull and integrate
    const cx = w * 0.5, cy = h * 0.53;
    for (let i = 0; i < n; i++) {
      const pin = state.pin[i] || i === state.dragging;
      if (pin) {
        vel[i * 2 + 0] = 0;
        vel[i * 2 + 1] = 0;
        continue;
      }
      const px = pos[i * 2 + 0], py = pos[i * 2 + 1];
      vel[i * 2 + 0] += (cx - px) * centerK * dt;
      vel[i * 2 + 1] += (cy - py) * centerK * dt;
      vel[i * 2 + 0] *= Math.pow(damp, dt * 60);
      vel[i * 2 + 1] *= Math.pow(damp, dt * 60);
      pos[i * 2 + 0] += vel[i * 2 + 0] * dt * 60;
      pos[i * 2 + 1] += vel[i * 2 + 1] * dt * 60;
      // soft bounds
      const m = 26;
      pos[i * 2 + 0] = clamp(pos[i * 2 + 0], m, w - m);
      pos[i * 2 + 1] = clamp(pos[i * 2 + 1], m, h - m);
    }
  };

  const draw = () => {
    const n = state.n;
    const pos = state.pos;
    const th = state.theory;
    const w = state.w, h = state.h;
    ctx.clearRect(0, 0, w, h);

    // background mist
    const g = ctx.createRadialGradient(w * 0.45, h * 0.35, 20, w * 0.45, h * 0.35, Math.max(w, h) * 0.8);
    g.addColorStop(0, "rgba(124,245,217,0.06)");
    g.addColorStop(0.6, "rgba(124,245,217,0.00)");
    g.addColorStop(1, "rgba(0,0,0,0.00)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    let hues = null;
    let ranks = null;
    if (th === "equivalence") hues = componentColors();
    if (th === "tournament") ranks = tournamentStrength();
    if (th === "partialOrder") ranks = orderRank();

    // edges
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const edgeAlpha = 0.26;
    const edgeAlpha2 = 0.42;

    const drawArrow = (ax, ay, bx, by, col, a) => {
      const dx = bx - ax, dy = by - ay;
      const d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
      const ux = dx / d, uy = dy / d;
      const mx = ax + dx * 0.5;
      const my = ay + dy * 0.5;
      const size = 6.2;
      const px = -uy, py = ux;
      ctx.fillStyle = col;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.moveTo(mx + ux * size, my + uy * size);
      ctx.lineTo(mx - ux * size * 0.55 + px * size * 0.7, my - uy * size * 0.55 + py * size * 0.7);
      ctx.lineTo(mx - ux * size * 0.55 - px * size * 0.7, my - uy * size * 0.55 - py * size * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    };

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const ax = pos[i * 2 + 0], ay = pos[i * 2 + 1];
        const bx = pos[j * 2 + 0], by = pos[j * 2 + 1];

        if (th === "equivalence") {
          if (getR(i, j) && getR(j, i)) {
            const col = `hsl(${hues[i]}, 85%, 64%)`;
            ctx.strokeStyle = col;
            ctx.globalAlpha = edgeAlpha2;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
        } else if (th === "tournament") {
          const ij = getR(i, j);
          const a = edgeAlpha;
          ctx.strokeStyle = "rgba(245,246,255,0.22)";
          ctx.globalAlpha = a;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.globalAlpha = 1;
          if (ij) drawArrow(ax, ay, bx, by, "rgba(124,245,217,0.95)", 0.55);
          else drawArrow(bx, by, ax, ay, "rgba(255,110,138,0.95)", 0.55);
        } else {
          const ij = getR(i, j);
          const ji = getR(j, i);
          if (ij || ji) {
            ctx.strokeStyle = ij && ji ? "rgba(255,207,110,0.55)" : "rgba(245,246,255,0.22)";
            ctx.globalAlpha = ij && ji ? 0.32 : 0.22;
            ctx.lineWidth = ij && ji ? 1.5 : 1.1;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            ctx.stroke();
            ctx.globalAlpha = 1;
            if (ij && !ji) drawArrow(ax, ay, bx, by, "rgba(124,245,217,0.95)", 0.55);
            if (ji && !ij) drawArrow(bx, by, ax, ay, "rgba(255,110,138,0.95)", 0.55);
          }
        }
      }
    }

    // nodes
    for (let i = 0; i < n; i++) {
      const x = pos[i * 2 + 0], y = pos[i * 2 + 1];
      const isSel = i === state.selected;
      const isHov = i === state.hovered;
      const isPinned = !!state.pin[i];

      let col = "rgba(245,246,255,0.92)";
      if (th === "equivalence") col = `hsl(${hues[i]}, 90%, 66%)`;
      if (ranks) {
        const t = ranks[i];
        const hue = lerp(330, 170, t);
        col = `hsl(${hue}, 88%, 64%)`;
      }

      const r = isSel ? 9.2 : isHov ? 8.4 : 7.2;
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.strokeStyle = isPinned ? "rgba(255,207,110,0.75)" : isSel ? "rgba(124,245,217,0.92)" : "rgba(255,255,255,0.10)";
      ctx.lineWidth = isSel ? 2.2 : isPinned ? 1.8 : 1.2;
      ctx.beginPath();
      ctx.arc(x, y, r + 2.4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // selection hint
    if (state.selected >= 0) {
      const i = state.selected;
      const x = pos[i * 2 + 0], y = pos[i * 2 + 1];
      ctx.fillStyle = "rgba(124,245,217,0.16)";
      ctx.beginPath();
      ctx.arc(x, y, 20, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const nearestNode = (x, y) => {
    const n = state.n;
    const pos = state.pos;
    let best = -1;
    let bestD2 = 1e9;
    for (let i = 0; i < n; i++) {
      const dx = pos[i * 2 + 0] - x;
      const dy = pos[i * 2 + 1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    return bestD2 < 22 * 22 ? best : -1;
  };

  const toggleEdge = (a, b, both) => {
    if (a < 0 || b < 0 || a === b) return;
    const th = state.theory;
    if (th === "equivalence") both = true;
    if (th === "tournament") {
      const dir = getR(a, b);
      setR(a, b, dir ? 0 : 1);
      setR(b, a, dir ? 1 : 0);
      return;
    }
    if (both) {
      toggleR(a, b);
      toggleR(b, a);
    } else {
      toggleR(a, b);
    }
  };

  const updateStats = () => {
    const th = state.theory;
    const noteLines = theories[th].notes || [];
    const sc = state.lastScore;
    const d = density();
    const sel = state.selected;
    const hov = state.hovered;

    const selLine = sel >= 0 ? `Selected: ${sel + 1}` : hov >= 0 ? `Hover: ${hov + 1}` : "Touch: click nodes to toggle relations";
    const scoreLine = sc ? `${Math.round(sc.score * 100)}%` : "…";
    const violationLine = sc ? `${sc.violations} / ${sc.checks}` : "…";

    const pinned = (() => {
      let c = 0;
      for (let i = 0; i < state.n; i++) c += state.pin[i] ? 1 : 0;
      return c;
    })();

    const ax = noteLines.map((s) => `<div>• ${s}</div>`).join("");
    elStats.innerHTML = `
      <div class="big">
        <div class="score">Score: ${scoreLine}</div>
        <div class="muted">Checks: ${violationLine}</div>
      </div>
      <div>Density: ${(d * 100).toFixed(1)}%</div>
      <div>${selLine}</div>
      <div>Pinned: ${pinned}</div>
      <div style="margin-top:6px; color: rgba(245,246,255,0.78);">Axioms</div>
      <div style="color: rgba(245,246,255,0.62);">${ax}</div>
    `;
  };

  const tick = (ts) => {
    const t = ts * 0.001;
    const dt = clamp(t - state.t, 0, 0.05);
    state.t = t;

    if (!state.paused) {
      // a few repair micro-steps per frame
      const steps = state.theory === "random" ? 0 : (state.theory === "tournament" ? 34 : 26);
      for (let k = 0; k < steps; k++) repairStep();
      stepPhysics(dt);
    }

    draw();

    if (t - state.lastScoreAt > 0.22) {
      const prev = state.lastScore ? state.lastScore.score : null;
      state.lastScore = estimateScore();
      state.lastScoreAt = t;
      updateStats();
      if (state.sound && state.lastScore && prev !== null && state.lastScore.score > prev + 0.015) {
        const tone = lerp(260, 780, state.lastScore.score);
        beep(tone, 0.06, 0.02);
      }
    }

    requestAnimationFrame(tick);
  };

  const setPaused = (p) => {
    state.paused = !!p;
    elPause.setAttribute("aria-pressed", state.paused ? "true" : "false");
    elPause.textContent = state.paused ? "Resume" : "Pause";
  };

  const setSound = (on) => {
    state.sound = !!on;
    elSound.checked = state.sound;
    elSoundLabel.textContent = state.sound ? "On" : "Off";
    savePrefs({ ...prefs, n: state.n, theory: state.theory, sound: state.sound });
  };

  const onPointerMove = (ev) => {
    const r = canvas.getBoundingClientRect();
    const x = ev.clientX - r.left;
    const y = ev.clientY - r.top;
    if (state.dragging >= 0) {
      const i = state.dragging;
      state.pos[i * 2 + 0] = clamp(x + state.dragOffsetX, 20, state.w - 20);
      state.pos[i * 2 + 1] = clamp(y + state.dragOffsetY, 20, state.h - 20);
      state.pin[i] = 1;
      return;
    }
    state.hovered = nearestNode(x, y);
  };

  const onPointerDown = async (ev) => {
    await ensureAudio();
    const r = canvas.getBoundingClientRect();
    const x = ev.clientX - r.left;
    const y = ev.clientY - r.top;
    const i = nearestNode(x, y);
    if (i < 0) {
      state.selected = -1;
      return;
    }
    const px = state.pos[i * 2 + 0];
    const py = state.pos[i * 2 + 1];
    const dx = px - x;
    const dy = py - y;
    const d2 = dx * dx + dy * dy;

    // start drag if close enough
    if (d2 < 13 * 13) {
      state.dragging = i;
      state.dragOffsetX = px - x;
      state.dragOffsetY = py - y;
      canvas.setPointerCapture(ev.pointerId);
      return;
    }
  };

  const onPointerUp = async (ev) => {
    await ensureAudio();
    if (state.dragging >= 0) {
      state.dragging = -1;
      try { canvas.releasePointerCapture(ev.pointerId); } catch { /* ignore */ }
      return;
    }
    const r = canvas.getBoundingClientRect();
    const x = ev.clientX - r.left;
    const y = ev.clientY - r.top;
    const i = nearestNode(x, y);
    if (i < 0) return;
    if (state.selected < 0) {
      state.selected = i;
      return;
    }
    if (state.selected === i) {
      state.pin[i] = state.pin[i] ? 0 : 1;
      return;
    }
    toggleEdge(state.selected, i, !!ev.shiftKey);
  };

  const init = () => {
    resize();
    elN.min = "6";
    elN.max = "34";

    elTheory.value = state.theory;
    setN(state.n);
    setTheory(state.theory);
    setPaused(false);
    setSound(state.sound);

    updateStats();

    window.addEventListener("resize", () => {
      resize();
      updateStats();
    });

    elTheory.addEventListener("change", (e) => setTheory(e.target.value));
    elN.addEventListener("input", (e) => {
      const v = parseInt(e.target.value, 10);
      elNLabel.textContent = String(v);
    });
    elN.addEventListener("change", (e) => setN(parseInt(e.target.value, 10)));

    elPause.addEventListener("click", () => setPaused(!state.paused));
    elReseed.addEventListener("click", async () => { await ensureAudio(); reseedRelation(); state.lastScore = null; });
    elShuffle.addEventListener("click", async () => { await ensureAudio(); newLayout(); });
    elClearSel.addEventListener("click", () => { state.selected = -1; state.hovered = -1; });
    elSound.addEventListener("change", async (e) => { setSound(e.target.checked); await ensureAudio(); });

    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerup", onPointerUp);

    requestAnimationFrame(tick);
  };

  init();
})();
