(() => {
  const canvas = document.getElementById('c');
  const newLawsBtn = document.getElementById('newLaws');
  const resetBtn = document.getElementById('reset');
  const pauseBtn = document.getElementById('pause');
  const alphabetInput = document.getElementById('alphabet');
  const speedInput = document.getElementById('speed');
  const statusEl = document.getElementById('status');
  const statsEl = document.getElementById('stats');

  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  const DPR = Math.min(2, window.devicePixelRatio || 1);

  const LS = {
    seed: 'rr9-40w.seed',
    alphabet: 'rr9-40w.alphabet',
    speed: 'rr9-40w.speed',
  };

  const FULL = 0b1111;
  const DIR_RIGHT = 1;
  const DIR_LEFT = 3;
  const DIR_DOWN = 2;
  const DIR_UP = 0;

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function pop4(mask) {
    let n = 0;
    n += (mask >> 0) & 1;
    n += (mask >> 1) & 1;
    n += (mask >> 2) & 1;
    n += (mask >> 3) & 1;
    return n;
  }

  function firstFourChars(s) {
    const raw = Array.from(String(s || ''));
    const chars = [];
    for (const ch of raw) {
      if (!ch.trim()) continue;
      chars.push(ch);
      if (chars.length === 4) break;
    }
    while (chars.length < 4) chars.push(['·', '◻', '◯', '╳'][chars.length]);
    return chars;
  }

  function hash32(str) {
    let h = 2166136261;
    for (const ch of String(str)) {
      h ^= ch.codePointAt(0);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function makeRng(seedStr) {
    let x = hash32(seedStr) || 1;
    return () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0) / 4294967296;
    };
  }

  function randomSeed() {
    try {
      const buf = new Uint32Array(2);
      crypto.getRandomValues(buf);
      return `${buf[0].toString(16)}${buf[1].toString(16)}`;
    } catch {
      return String(Math.floor(Math.random() * 1e12));
    }
  }

  const state = {
    t: 0,
    w: 0,
    h: 0,
    cell: 18,
    cols: 0,
    rows: 0,
    paused: false,
    stepsPerFrame: 22,
    seed: localStorage.getItem(LS.seed) || randomSeed(),
    alphabet: firstFourChars(localStorage.getItem(LS.alphabet) || '·◻◯╳'),
    weights: [1, 1, 1, 1],
    // laws[dir][value] = bitmask of allowed neighbor values
    laws: [new Uint8Array(4), new Uint8Array(4), new Uint8Array(4), new Uint8Array(4)],
    grid: new Uint8Array(0),
    pinned: new Uint8Array(0),
    stack: new Uint32Array(0),
    stackN: 0,
    contradictions: 0,
    restarts: 0,
    solved: false,
  };

  function setStatus(s) {
    statusEl.textContent = s;
  }

  function setStats() {
    const total = state.cols * state.rows;
    let fixed = 0;
    for (let i = 0; i < state.grid.length; i++) if (pop4(state.grid[i]) === 1) fixed++;
    statsEl.textContent = `${fixed}/${total} fixed · ${state.restarts} resets`;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.w * DPR);
    canvas.height = Math.floor(state.h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    const base = Math.min(state.w, state.h);
    state.cell = clamp(Math.floor(base / 34), 12, 26);
    state.cols = Math.max(8, Math.floor(state.w / state.cell));
    state.rows = Math.max(8, Math.floor(state.h / state.cell));

    const n = state.cols * state.rows;
    state.grid = new Uint8Array(n);
    state.pinned = new Uint8Array(n);
    state.stack = new Uint32Array(n * 10);
    state.stackN = 0;

    applyPinsReset(true);
  }

  function makeLaws() {
    const rng = makeRng(state.seed);

    // weights add a small tilt in the collapse choice
    state.weights = [1, 1, 1, 1].map(() => 0.75 + rng() * 2.25);

    const right = state.laws[DIR_RIGHT];
    const left = state.laws[DIR_LEFT];
    const down = state.laws[DIR_DOWN];
    const up = state.laws[DIR_UP];

    for (let v = 0; v < 4; v++) {
      let m = 0;
      for (let u = 0; u < 4; u++) if (rng() < 0.55) m |= 1 << u;
      if (m === 0) m = 1 << ((v + Math.floor(rng() * 3)) % 4);
      right[v] = m;
    }

    for (let u = 0; u < 4; u++) {
      let m = 0;
      for (let v = 0; v < 4; v++) if (right[v] & (1 << u)) m |= 1 << v;
      if (m === 0) m = FULL;
      left[u] = m;
    }

    for (let v = 0; v < 4; v++) {
      let m = 0;
      for (let u = 0; u < 4; u++) if (rng() < 0.55) m |= 1 << u;
      if (m === 0) m = 1 << ((v + 1 + Math.floor(rng() * 3)) % 4);
      down[v] = m;
    }

    for (let u = 0; u < 4; u++) {
      let m = 0;
      for (let v = 0; v < 4; v++) if (down[v] & (1 << u)) m |= 1 << v;
      if (m === 0) m = FULL;
      up[u] = m;
    }
  }

  function push(i) {
    state.stack[state.stackN++] = i;
  }

  function neighbors(i) {
    const x = i % state.cols;
    const y = (i / state.cols) | 0;
    return {
      up: y > 0 ? i - state.cols : -1,
      right: x + 1 < state.cols ? i + 1 : -1,
      down: y + 1 < state.rows ? i + state.cols : -1,
      left: x > 0 ? i - 1 : -1,
    };
  }

  function allowedFrom(mask, dir) {
    let out = 0;
    for (let v = 0; v < 4; v++) if (mask & (1 << v)) out |= state.laws[dir][v];
    return out & FULL;
  }

  function propagate() {
    while (state.stackN > 0) {
      const i = state.stack[--state.stackN];
      const m = state.grid[i];
      const nb = neighbors(i);

      if (nb.up !== -1) {
        const allow = allowedFrom(m, DIR_UP);
        const before = state.grid[nb.up];
        const after = before & allow;
        if (after !== before) {
          if (after === 0) return false;
          state.grid[nb.up] = after;
          push(nb.up);
        }
      }

      if (nb.right !== -1) {
        const allow = allowedFrom(m, DIR_RIGHT);
        const before = state.grid[nb.right];
        const after = before & allow;
        if (after !== before) {
          if (after === 0) return false;
          state.grid[nb.right] = after;
          push(nb.right);
        }
      }

      if (nb.down !== -1) {
        const allow = allowedFrom(m, DIR_DOWN);
        const before = state.grid[nb.down];
        const after = before & allow;
        if (after !== before) {
          if (after === 0) return false;
          state.grid[nb.down] = after;
          push(nb.down);
        }
      }

      if (nb.left !== -1) {
        const allow = allowedFrom(m, DIR_LEFT);
        const before = state.grid[nb.left];
        const after = before & allow;
        if (after !== before) {
          if (after === 0) return false;
          state.grid[nb.left] = after;
          push(nb.left);
        }
      }
    }
    return true;
  }

  function pickCell(rng) {
    let best = -1;
    let bestE = 99;
    for (let i = 0; i < state.grid.length; i++) {
      if (state.pinned[i]) continue;
      const e = pop4(state.grid[i]);
      if (e <= 1) continue;
      if (e < bestE) {
        bestE = e;
        best = i;
      } else if (e === bestE && rng() < 0.08) {
        best = i;
      }
    }
    return best;
  }

  function chooseValue(mask, rng) {
    let total = 0;
    for (let v = 0; v < 4; v++) if (mask & (1 << v)) total += state.weights[v];
    let r = rng() * total;
    for (let v = 0; v < 4; v++) {
      if (!(mask & (1 << v))) continue;
      r -= state.weights[v];
      if (r <= 0) return v;
    }
    for (let v = 0; v < 4; v++) if (mask & (1 << v)) return v;
    return 0;
  }

  function applyPinsReset(keepLaws) {
    if (!keepLaws) makeLaws();
    state.stackN = 0;
    state.solved = false;

    for (let i = 0; i < state.grid.length; i++) {
      state.grid[i] = state.pinned[i] ? state.pinned[i] : FULL;
    }

    // Seed propagation from pinned cells
    for (let i = 0; i < state.grid.length; i++) if (state.pinned[i]) push(i);
    const ok = propagate();
    if (!ok) {
      // if pins are inconsistent with laws, clear pins
      state.pinned.fill(0);
      for (let i = 0; i < state.grid.length; i++) state.grid[i] = FULL;
      state.stackN = 0;
      setStatus('pins cleared');
    } else {
      setStatus(keepLaws ? 'reset' : 'new laws');
    }
    state.restarts++;
    setStats();
  }

  function stepSolve() {
    if (state.solved) return;
    const rng = makeRng(`${state.seed}:${state.restarts}`);

    for (let k = 0; k < state.stepsPerFrame; k++) {
      const i = pickCell(rng);
      if (i === -1) {
        state.solved = true;
        setStatus('stable');
        return;
      }
      const v = chooseValue(state.grid[i], rng);
      state.grid[i] = 1 << v;
      push(i);
      if (!propagate()) {
        state.contradictions++;
        setStatus('contradiction');
        applyPinsReset(true);
        return;
      }
    }
  }

  function draw() {
    const t = state.t;

    // background
    ctx.fillStyle = '#0b0c10';
    ctx.fillRect(0, 0, state.w, state.h);

    const padX = Math.floor((state.w - state.cols * state.cell) / 2);
    const padY = Math.floor((state.h - state.rows * state.cell) / 2);

    ctx.save();
    ctx.translate(padX + 0.5, padY + 0.5);

    const fontSize = Math.floor(state.cell * 0.78);
    ctx.font = `${fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let y = 0; y < state.rows; y++) {
      for (let x = 0; x < state.cols; x++) {
        const i = y * state.cols + x;
        const mask = state.grid[i];
        const e = pop4(mask);
        const cx = x * state.cell + state.cell / 2;
        const cy = y * state.cell + state.cell / 2;

        const shimmer = 0.5 + 0.5 * Math.sin(t * 0.0012 + x * 0.23 + y * 0.19);
        const baseA = 0.24 + 0.22 * shimmer;

        // cell backdrop
        ctx.fillStyle = `rgba(255,255,255,${0.02 + (e === 1 ? 0.015 : 0.01)})`;
        ctx.fillRect(x * state.cell, y * state.cell, state.cell, state.cell);

        if (e === 1) {
          let v = 0;
          if (mask & 1) v = 0;
          else if (mask & 2) v = 1;
          else if (mask & 4) v = 2;
          else v = 3;

          const hue = (210 + v * 55 + (x - y) * 0.8 + shimmer * 10) % 360;
          ctx.fillStyle = `hsla(${hue}, 86%, 72%, ${0.82})`;
          ctx.fillText(state.alphabet[v], cx, cy);

          if (state.pinned[i]) {
            ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.25 * shimmer})`;
            ctx.lineWidth = 1;
            ctx.strokeRect(x * state.cell + 1, y * state.cell + 1, state.cell - 2, state.cell - 2);
          }
        } else {
          // uncertain cells show a small orbiting dot, entropy affects size
          const r = (0.08 + 0.12 * (4 - e)) * state.cell;
          const a = t * 0.001 + (x * 1.7 + y * 2.3) * 0.03;
          const dx = Math.cos(a) * r;
          const dy = Math.sin(a) * r;
          ctx.fillStyle = `rgba(210,225,255,${baseA})`;
          ctx.beginPath();
          ctx.arc(cx + dx, cy + dy, 1.2 + (4 - e) * 0.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // vignette
    const g = ctx.createRadialGradient(
      (state.cols * state.cell) / 2,
      (state.rows * state.cell) / 2,
      Math.min(state.cols, state.rows) * state.cell * 0.15,
      (state.cols * state.cell) / 2,
      (state.rows * state.cell) / 2,
      Math.max(state.cols, state.rows) * state.cell * 0.75
    );
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, state.cols * state.cell, state.rows * state.cell);

    ctx.restore();
  }

  function pointerToCell(e) {
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const padX = Math.floor((state.w - state.cols * state.cell) / 2);
    const padY = Math.floor((state.h - state.rows * state.cell) / 2);
    const x = Math.floor((px - padX) / state.cell);
    const y = Math.floor((py - padY) / state.cell);
    if (x < 0 || y < 0 || x >= state.cols || y >= state.rows) return -1;
    return y * state.cols + x;
  }

  function cyclePinned(i) {
    const cur = state.pinned[i];
    let v = 0;
    if (!cur) v = 0;
    else if (cur === 1) v = 1;
    else if (cur === 2) v = 2;
    else if (cur === 4) v = 3;
    else v = 0;
    const next = (v + 1) % 4;
    state.pinned[i] = 1 << next;
  }

  function setPaused(p) {
    state.paused = !!p;
    pauseBtn.setAttribute('aria-pressed', state.paused ? 'true' : 'false');
    pauseBtn.textContent = state.paused ? 'Resume' : 'Pause';
    setStatus(state.paused ? 'paused' : 'running');
  }

  function frame(now) {
    state.t = now;
    if (!state.paused) stepSolve();
    draw();
    setStats();
    requestAnimationFrame(frame);
  }

  // UI wiring
  newLawsBtn.addEventListener('click', () => {
    state.seed = randomSeed();
    localStorage.setItem(LS.seed, state.seed);
    makeLaws();
    applyPinsReset(true);
  });

  resetBtn.addEventListener('click', () => {
    applyPinsReset(true);
  });

  pauseBtn.addEventListener('click', () => {
    setPaused(!state.paused);
  });

  canvas.addEventListener('pointerdown', (e) => {
    const i = pointerToCell(e);
    if (i === -1) return;
    if (e.shiftKey) {
      state.pinned[i] = 0;
      setStatus('cleared');
    } else {
      cyclePinned(i);
      setStatus('pinned');
    }
    applyPinsReset(true);
  });

  alphabetInput.addEventListener('input', () => {
    state.alphabet = firstFourChars(alphabetInput.value);
    alphabetInput.value = state.alphabet.join('');
    localStorage.setItem(LS.alphabet, state.alphabet.join(''));
    setStatus('alphabet');
  });

  speedInput.addEventListener('input', () => {
    state.stepsPerFrame = Number(speedInput.value) || 22;
    localStorage.setItem(LS.speed, String(state.stepsPerFrame));
    setStatus('speed');
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'n' || e.key === 'N') newLawsBtn.click();
    if (e.key === 'r' || e.key === 'R') resetBtn.click();
    if (e.key === ' ') {
      e.preventDefault();
      setPaused(!state.paused);
    }
  });

  window.addEventListener('resize', resize);

  // Init
  alphabetInput.value = state.alphabet.join('');
  speedInput.value = String(Number(localStorage.getItem(LS.speed) || '22'));
  state.stepsPerFrame = Number(speedInput.value) || 22;
  makeLaws();
  resize();
  setPaused(false);
  requestAnimationFrame(frame);
})();
