(() => {
  'use strict';

  const FORMULA = [
    { id: 'f1', text: '∀x (P(x) → Q(x))' },
    { id: 'f2', text: '∃x P(x)' },
    { id: 'f3', text: '∀x (Q(x) → ¬P(s(x)))' },
    { id: 'f4', text: '∀x (R(x) ↔ ¬R(s(x)))' },
    { id: 'f5', text: 'P(c) with c = 0' },
    { id: 'f6', text: '∃x (P(x) ∧ R(x))' },
    { id: 'f7', text: '∀x (P(x) → R(s(x)))' },
    { id: 'f8', text: '∀x (R(x) → Q(x))' },
    { id: 'f9', text: '∀x (Q(x) → Q(s(x)))' },
    { id: 'f10', text: '∀x (P(x) ↔ ¬Q(x))' },
  ];

  const el = (sel) => document.querySelector(sel);
  const c = el('#c');
  const ctx = c.getContext('2d', { alpha: false, desynchronized: true });

  const ui = {
    n: el('#n'),
    nVal: el('#nVal'),
    seed: el('#seed'),
    seedRoll: el('#seedRoll'),
    seedCopy: el('#seedCopy'),
    toggle: el('#toggle'),
    step: el('#step'),
    reset: el('#reset'),
    speed: el('#speed'),
    speedVal: el('#speedVal'),
    formulae: el('#formulae'),
    status: el('#status'),
  };

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clampInt(v, lo, hi) {
    const x = Number.isFinite(v) ? (v | 0) : lo;
    return x < lo ? lo : x > hi ? hi : x;
  }

  function makeSeed() {
    try {
      const buf = new Uint32Array(3);
      crypto.getRandomValues(buf);
      return `nz0-f6h-${buf[0].toString(36)}-${buf[1].toString(36)}-${buf[2].toString(36)}`;
    } catch {
      const a = Math.floor(Math.random() * 1e9).toString(36);
      const b = Math.floor(Math.random() * 1e9).toString(36);
      return `nz0-f6h-${a}-${b}`;
    }
  }

  function readHashParams() {
    const h = (location.hash || '').replace(/^#/, '').trim();
    if (!h) return {};
    const out = {};
    for (const part of h.split('&')) {
      const [kRaw, vRaw] = part.split('=');
      const k = decodeURIComponent((kRaw || '').trim());
      const v = decodeURIComponent((vRaw || '').trim());
      if (!k) continue;
      out[k] = v;
    }
    return out;
  }

  function setHash(params) {
    const parts = [];
    for (const [k, v] of Object.entries(params)) {
      if (v == null || v === '') continue;
      parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
    }
    const next = parts.length ? `#${parts.join('&')}` : '';
    if (next !== location.hash) history.replaceState(null, '', next);
  }

  function bitAt(bits, i) {
    const lo = bits[0] >>> 0;
    const hi = bits[1] >>> 0;
    if (i < 32) return (lo >>> i) & 1;
    return (hi >>> (i - 32)) & 1;
  }

  function mixColor(p, q, r) {
    const P = [124, 92, 255];
    const Q = [55, 214, 255];
    const R = [255, 92, 138];
    const k = p + q + r;
    if (k === 0) return { rgb: [132, 138, 160], a: 0.40 };
    const w = 1 / k;
    const rr = Math.round((p * P[0] + q * Q[0] + r * R[0]) * w);
    const gg = Math.round((p * P[1] + q * Q[1] + r * R[1]) * w);
    const bb = Math.round((p * P[2] + q * Q[2] + r * R[2]) * w);
    return { rgb: [rr, gg, bb], a: 0.78 + 0.12 * (k - 1) };
  }

  const state = {
    usingWorker: false,
    running: false,
    n: 18,
    seedStr: '',
    speed: 7,
    enabledIds: ['f1', 'f2', 'f4', 'f5'],
    score: 0,
    max: 0,
    satById: new Map(),
    bits: { P: [0, 0], Q: [0, 0], R: [0, 0] },
    t: 0,
    toastUntil: 0,
    toastText: '',
  };

  const rowsById = new Map();

  function renderFormulaList() {
    ui.formulae.innerHTML = '';
    rowsById.clear();
    for (const f of FORMULA) {
      const row = document.createElement('div');
      row.className = 'f';
      row.dataset.id = f.id;

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.id = f.id;
      cb.checked = state.enabledIds.includes(f.id);
      cb.addEventListener('change', () => {
        const next = FORMULA.map((ff) => ff.id).filter((id) => el(`#${CSS.escape(id)}`)?.checked);
        state.enabledIds = next;
        sendSettings();
        requestDraw();
      });

      const label = document.createElement('label');
      label.className = 'f__text';
      label.htmlFor = f.id;
      label.textContent = f.text;

      const meta = document.createElement('div');
      meta.className = 'f__meta';
      meta.textContent = cb.checked ? '…' : 'off';

      row.appendChild(cb);
      row.appendChild(label);
      row.appendChild(meta);
      ui.formulae.appendChild(row);
      rowsById.set(f.id, { row, cb, meta });
    }
  }

  function setToast(text, ms = 1200) {
    state.toastText = text;
    state.toastUntil = performance.now() + ms;
    updateStatus();
  }

  function updateStatus() {
    const parts = [];
    if (state.max === 0) parts.push('No sentences selected.');
    else {
      parts.push(`${state.score}/${state.max} satisfied`);
      if (state.score === state.max) parts.push('All.');
    }
    parts.push(state.running ? 'Running' : 'Paused');
    parts.push(`n=${state.n}`);
    if (state.toastText && performance.now() < state.toastUntil) parts.push(state.toastText);
    ui.status.textContent = parts.join('  ·  ');
  }

  function updateFormulaSatisfaction() {
    state.satById = new Map(state.satById);
    for (const f of FORMULA) {
      const r = rowsById.get(f.id);
      if (!r) continue;
      const on = !!r.cb.checked;
      r.row.classList.toggle('is-on', on);
      r.row.classList.toggle('is-ok', false);
      r.row.classList.toggle('is-bad', false);
      if (!on) {
        r.meta.textContent = 'off';
        continue;
      }
      const sat = state.satById.get(f.id);
      if (sat == null) {
        r.meta.textContent = '…';
        continue;
      }
      if (sat) {
        r.meta.textContent = 'ok';
        r.row.classList.add('is-ok');
      } else {
        r.meta.textContent = 'no';
        r.row.classList.add('is-bad');
      }
    }
  }

  function fitCanvas() {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(c.clientWidth * dpr));
    const h = Math.max(1, Math.floor(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
  }

  function draw() {
    fitCanvas();
    const w = c.clientWidth;
    const h = c.clientHeight;

    const panelRect = document.querySelector('.panel')?.getBoundingClientRect();
    const canvasRect = c.getBoundingClientRect();
    const panelW = panelRect ? Math.max(0, panelRect.width) : 0;
    const panelOnRight = panelRect ? panelRect.left > canvasRect.left + w * 0.45 : false;
    const shiftX = panelOnRight ? -Math.min(w * 0.20, panelW * 0.22) : 0;

    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(0, 0, w, h);

    const n = state.n;
    const cx = w * 0.5 + shiftX;
    const cy = h * 0.5;
    const radius = Math.max(70, Math.min(w, h) * 0.33);
    const baseAng = -Math.PI / 2;
    const time = state.t * 0.002;
    const pulse = reducedMotion ? 0 : 0.6 + 0.4 * Math.sin(time * 0.8);

    const scoreFrac = state.max ? state.score / state.max : 0;
    const bgA = 0.10 + 0.20 * scoreFrac;
    const g1 = ctx.createRadialGradient(cx - w * 0.22, cy - h * 0.22, 20, cx - w * 0.22, cy - h * 0.22, Math.max(w, h) * 0.9);
    g1.addColorStop(0, `rgba(124, 92, 255, ${bgA})`);
    g1.addColorStop(1, 'rgba(124, 92, 255, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    const g2 = ctx.createRadialGradient(cx + w * 0.20, cy + h * 0.14, 30, cx + w * 0.20, cy + h * 0.14, Math.max(w, h) * 0.85);
    g2.addColorStop(0, `rgba(55, 214, 255, ${0.06 + 0.14 * scoreFrac})`);
    g2.addColorStop(1, 'rgba(55, 214, 255, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    const g3 = ctx.createRadialGradient(cx - w * 0.10, cy + h * 0.26, 20, cx - w * 0.10, cy + h * 0.26, Math.max(w, h) * 0.75);
    g3.addColorStop(0, `rgba(255, 92, 138, ${0.04 + 0.10 * (1 - scoreFrac)})`);
    g3.addColorStop(1, 'rgba(255, 92, 138, 0)');
    ctx.fillStyle = g3;
    ctx.fillRect(0, 0, w, h);

    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(246, 247, 255, 0.08)';
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = baseAng + (i / n) * Math.PI * 2;
      const x = cx + Math.cos(a) * radius;
      const y = cy + Math.sin(a) * radius;
      const j = i + 1 < n ? i + 1 : 0;
      const b = baseAng + (j / n) * Math.PI * 2;
      const x2 = cx + Math.cos(b) * radius;
      const y2 = cy + Math.sin(b) * radius;
      ctx.moveTo(x, y);
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();

    const pBits = state.bits.P;
    const qBits = state.bits.Q;
    const rBits = state.bits.R;

    const dotBase = Math.max(5, Math.min(10, radius / 22));
    const dotR = dotBase + pulse * 2;
    const glowR = dotR + 8;

    const haloA = 0.10 + 0.16 * scoreFrac;
    ctx.fillStyle = `rgba(124, 92, 255, ${haloA})`;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.72, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < n; i++) {
      const a = baseAng + (i / n) * Math.PI * 2;
      const x = cx + Math.cos(a) * radius;
      const y = cy + Math.sin(a) * radius;
      const p = bitAt(pBits, i);
      const q = bitAt(qBits, i);
      const r = bitAt(rBits, i);
      const col = mixColor(p, q, r);

      if (i === 0) {
        ctx.fillStyle = `rgba(255, 207, 92, ${0.10 + 0.16 * pulse})`;
        ctx.beginPath();
        ctx.arc(x, y, glowR + 4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = `rgba(${col.rgb[0]}, ${col.rgb[1]}, ${col.rgb[2]}, ${col.a})`;
      ctx.beginPath();
      ctx.arc(x, y, dotR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.beginPath();
      ctx.arc(x, y, dotR, 0, Math.PI * 2);
      ctx.stroke();

      if (n <= 16) {
        ctx.fillStyle = 'rgba(246, 247, 255, 0.72)';
        ctx.font = '12px ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i), x, y + 0.5);
      }
    }

    const badgeText = state.max === 0 ? 'pick a few sentences' : state.score === state.max ? 'model found' : 'searching';
    ctx.font = '12px ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const bw = Math.min(320, w - 30);
    const bx = cx;
    const by = cy + radius + 26;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    roundRect(ctx, bx - bw / 2, by - 14, bw, 28, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(246, 247, 255, 0.10)';
    ctx.stroke();
    ctx.fillStyle = 'rgba(246, 247, 255, 0.78)';
    ctx.fillText(badgeText, bx, by);
  }

  function roundRect(g, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.arcTo(x + w, y, x + w, y + h, rr);
    g.arcTo(x + w, y + h, x, y + h, rr);
    g.arcTo(x, y + h, x, y, rr);
    g.arcTo(x, y, x + w, y, rr);
    g.closePath();
  }

  let needsDraw = true;
  function requestDraw() {
    needsDraw = true;
  }

  function loop() {
    if (needsDraw || (state.running && !reducedMotion)) {
      draw();
      needsDraw = false;
    }
    requestAnimationFrame(loop);
  }

  let worker = null;
  let fallback = null;

  function applyIncoming(s) {
    state.n = s.n;
    state.running = !!s.running;
    state.speed = s.speed ?? state.speed;
    state.enabledIds = Array.isArray(s.enabledIds) ? s.enabledIds.slice() : state.enabledIds;
    state.score = s.score ?? 0;
    state.max = s.max ?? 0;
    state.bits = s.bits ?? state.bits;
    state.seedStr = s.seedStr ?? state.seedStr;
    state.t = s.t ?? state.t;

    const satById = new Map();
    const ids = state.enabledIds;
    const satArr = Array.isArray(s.sat) ? s.sat : [];
    for (let i = 0; i < ids.length; i++) satById.set(ids[i], !!satArr[i]);
    state.satById = satById;

    ui.toggle.textContent = state.running ? 'Pause' : 'Start';
    updateStatus();
    updateFormulaSatisfaction();
    requestDraw();
  }

  function startWorker() {
    try {
      worker = new Worker('./worker.js');
      state.usingWorker = true;
      worker.onmessage = (ev) => {
        const msg = ev?.data || {};
        if (msg.type === 'state') applyIncoming(msg);
        else if (msg.type === 'error') {
          state.usingWorker = false;
          setToast('worker failed');
          worker.terminate();
          worker = null;
          startFallback();
        }
      };
      worker.onerror = () => {
        state.usingWorker = false;
        setToast('worker failed');
        worker.terminate();
        worker = null;
        startFallback();
      };
      return true;
    } catch {
      state.usingWorker = false;
      startFallback();
      return false;
    }
  }

  function xmur3(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      h ^= h >>> 16;
      return h >>> 0;
    };
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeRng(seedStr) {
    const seedFn = xmur3(seedStr);
    return mulberry32(seedFn());
  }

  function nextIndex(i, n) {
    return i + 1 < n ? i + 1 : 0;
  }

  function evalFormula(id, n, P, Q, R) {
    switch (id) {
      case 'f1': {
        for (let x = 0; x < n; x++) if (P[x] && !Q[x]) return 0;
        return 1;
      }
      case 'f2': {
        for (let x = 0; x < n; x++) if (P[x]) return 1;
        return 0;
      }
      case 'f3': {
        for (let x = 0; x < n; x++) if (Q[x] && P[nextIndex(x, n)]) return 0;
        return 1;
      }
      case 'f4': {
        for (let x = 0; x < n; x++) {
          const s = nextIndex(x, n);
          if ((R[x] ^ R[s]) !== 1) return 0;
        }
        return 1;
      }
      case 'f5':
        return P[0] ? 1 : 0;
      case 'f6': {
        for (let x = 0; x < n; x++) if (P[x] && R[x]) return 1;
        return 0;
      }
      case 'f7': {
        for (let x = 0; x < n; x++) if (P[x] && !R[nextIndex(x, n)]) return 0;
        return 1;
      }
      case 'f8': {
        for (let x = 0; x < n; x++) if (R[x] && !Q[x]) return 0;
        return 1;
      }
      case 'f9': {
        for (let x = 0; x < n; x++) if (Q[x] && !Q[nextIndex(x, n)]) return 0;
        return 1;
      }
      case 'f10': {
        for (let x = 0; x < n; x++) if (P[x] === Q[x]) return 0;
        return 1;
      }
      default:
        return 0;
    }
  }

  function evaluateAll(enabledIds, n, P, Q, R) {
    let score = 0;
    const sat = [];
    for (const id of enabledIds) {
      const ok = evalFormula(id, n, P, Q, R);
      sat.push(ok);
      score += ok;
    }
    return { score, sat };
  }

  function packBits(n, A) {
    let lo = 0 >>> 0;
    let hi = 0 >>> 0;
    for (let i = 0; i < n; i++) {
      if (!A[i]) continue;
      if (i < 32) lo |= (1 << i) >>> 0;
      else hi |= (1 << (i - 32)) >>> 0;
    }
    return [lo >>> 0, hi >>> 0];
  }

  function startFallback() {
    const S = {
      n: state.n,
      seedStr: state.seedStr,
      rng: makeRng(`${state.seedStr}|${state.n}`),
      enabledIds: state.enabledIds.slice(),
      P: new Uint8Array(state.n),
      Q: new Uint8Array(state.n),
      R: new Uint8Array(state.n),
      running: state.running,
      speed: state.speed,
      t: 0,
      score: 0,
      sat: [],
      bestScore: -1,
      bestP: null,
      bestQ: null,
      bestR: null,
      stuck: 0,
    };

    function randomize() {
      for (let i = 0; i < S.n; i++) {
        S.P[i] = S.rng() < 0.5 ? 1 : 0;
        S.Q[i] = S.rng() < 0.5 ? 1 : 0;
        S.R[i] = S.rng() < 0.5 ? 1 : 0;
      }
    }

    function takeBest() {
      S.bestScore = S.score;
      S.bestP = new Uint8Array(S.P);
      S.bestQ = new Uint8Array(S.Q);
      S.bestR = new Uint8Array(S.R);
    }

    function maybeRestoreBest() {
      if (!S.bestP) return;
      S.P.set(S.bestP);
      S.Q.set(S.bestQ);
      S.R.set(S.bestR);
      const e = evaluateAll(S.enabledIds, S.n, S.P, S.Q, S.R);
      S.score = e.score;
      S.sat = e.sat;
    }

    function setEnabled(ids) {
      S.enabledIds = ids.slice();
      const e = evaluateAll(S.enabledIds, S.n, S.P, S.Q, S.R);
      S.score = e.score;
      S.sat = e.sat;
      if (S.score >= S.bestScore) takeBest();
    }

    function temp() {
      const max = Math.max(1, S.enabledIds.length);
      const frac = S.score / max;
      return Math.max(0.08, 0.35 + 0.85 * (1 - frac));
    }

    function stepOnce() {
      if (S.enabledIds.length === 0) {
        const which = (S.rng() * 3) | 0;
        const x = (S.rng() * S.n) | 0;
        if (which === 0) S.P[x] ^= 1;
        else if (which === 1) S.Q[x] ^= 1;
        else S.R[x] ^= 1;
        return;
      }

      const which = (S.rng() * 3) | 0;
      const x = (S.rng() * S.n) | 0;
      const target = which === 0 ? S.P : which === 1 ? S.Q : S.R;
      const T = temp();

      target[x] ^= 1;
      const e = evaluateAll(S.enabledIds, S.n, S.P, S.Q, S.R);
      const nextScore = e.score;
      const delta = nextScore - S.score;
      let accept = false;
      if (delta >= 0) accept = true;
      else accept = S.rng() < Math.exp(delta / T);

      if (accept) {
        S.score = nextScore;
        S.sat = e.sat;
        if (S.score > S.bestScore) takeBest();
        S.stuck = delta > 0 ? 0 : S.stuck + 1;
      } else {
        target[x] ^= 1;
        S.stuck++;
      }

      const max = S.enabledIds.length;
      if (max > 0 && S.score === max) S.stuck = 0;
      if (S.stuck > 2200 + 300 * S.speed) {
        if (S.rng() < 0.65) randomize();
        else maybeRestoreBest();
        const e2 = evaluateAll(S.enabledIds, S.n, S.P, S.Q, S.R);
        S.score = e2.score;
        S.sat = e2.sat;
        if (S.score > S.bestScore) takeBest();
        S.stuck = 0;
      }
    }

    function runSteps(k) {
      const steps = clampInt(k ?? 0, 0, 200000);
      for (let i = 0; i < steps; i++) stepOnce();
      S.t += steps;
    }

    function publish() {
      applyIncoming({
        type: 'state',
        n: S.n,
        enabledIds: S.enabledIds.slice(),
        score: S.score,
        max: S.enabledIds.length,
        sat: S.sat.slice(),
        bits: { P: packBits(S.n, S.P), Q: packBits(S.n, S.Q), R: packBits(S.n, S.R) },
        running: S.running,
        speed: S.speed,
        seedStr: S.seedStr,
        t: S.t,
      });
    }

    fallback = {
      init: ({ n, seedStr, enabledIds, speed, running, hardReset }) => {
        S.n = clampInt(n ?? S.n, 3, 48);
        S.seedStr = String(seedStr ?? '');
        S.rng = makeRng(`${S.seedStr}|${S.n}`);
        S.P = new Uint8Array(S.n);
        S.Q = new Uint8Array(S.n);
        S.R = new Uint8Array(S.n);
        randomize();
        S.t = 0;
        S.stuck = 0;
        S.bestScore = -1;
        S.bestP = null;
        S.bestQ = null;
        S.bestR = null;
        S.speed = clampInt(speed ?? S.speed, 1, 12);
        S.running = !!running;
        if (hardReset) randomize();
        setEnabled(enabledIds ?? S.enabledIds);
        takeBest();
        publish();
      },
      run: (running) => {
        S.running = !!running;
        publish();
      },
      settings: ({ speed, enabledIds }) => {
        if (typeof speed !== 'undefined') S.speed = clampInt(speed, 1, 12);
        if (typeof enabledIds !== 'undefined') setEnabled(enabledIds);
        publish();
      },
      step: (steps) => {
        runSteps(steps ?? 900);
        publish();
      },
      tick: () => {
        if (!S.running) return;
        runSteps(120 * S.speed);
        publish();
      },
    };

    fallback.init({
      n: state.n,
      seedStr: state.seedStr,
      enabledIds: state.enabledIds,
      speed: state.speed,
      running: state.running,
      hardReset: true,
    });

    setInterval(() => fallback && fallback.tick(), 16);
  }

  function post(msg) {
    if (worker) worker.postMessage(msg);
    else if (fallback) {
      if (msg.type === 'init') fallback.init(msg);
      else if (msg.type === 'run') fallback.run(msg.running);
      else if (msg.type === 'settings') fallback.settings(msg);
      else if (msg.type === 'step') fallback.step(msg.steps);
    }
  }

  function sendInit(opts = {}) {
    const n = clampInt(Number(ui.n.value), 3, 48);
    const speed = clampInt(Number(ui.speed.value), 1, 12);
    const seedStr = String(ui.seed.value || '').trim();
    const enabledIds = FORMULA.map((f) => f.id).filter((id) => rowsById.get(id)?.cb.checked);
    post({
      type: 'init',
      n,
      seedStr,
      enabledIds,
      speed,
      running: state.running,
      hardReset: !!opts.hardReset,
    });
    state.n = n;
    state.seedStr = seedStr;
    state.speed = speed;
    state.enabledIds = enabledIds;
    updateStatus();
    setHash({ seed: seedStr, n, speed });
    try {
      localStorage.setItem('nz0-f6h.seed', seedStr);
      localStorage.setItem('nz0-f6h.n', String(n));
      localStorage.setItem('nz0-f6h.speed', String(speed));
    } catch {
      // ignore
    }
  }

  function sendSettings() {
    const speed = clampInt(Number(ui.speed.value), 1, 12);
    const enabledIds = FORMULA.map((f) => f.id).filter((id) => rowsById.get(id)?.cb.checked);
    post({ type: 'settings', speed, enabledIds });
    state.speed = speed;
    state.enabledIds = enabledIds;
    updateStatus();
  }

  function syncUiNumbers() {
    ui.nVal.textContent = String(ui.n.value);
    ui.speedVal.textContent = String(ui.speed.value);
  }

  function bindUi() {
    ui.n.addEventListener('input', () => {
      syncUiNumbers();
      requestDraw();
    });
    ui.n.addEventListener('change', () => sendInit({ hardReset: true }));

    ui.speed.addEventListener('input', () => {
      syncUiNumbers();
      sendSettings();
    });

    ui.toggle.addEventListener('click', () => {
      state.running = !state.running;
      post({ type: 'run', running: state.running });
      ui.toggle.textContent = state.running ? 'Pause' : 'Start';
      updateStatus();
      requestDraw();
    });

    ui.step.addEventListener('click', () => {
      post({ type: 'step', steps: 1100 });
      requestDraw();
    });

    ui.reset.addEventListener('click', () => {
      sendInit({ hardReset: true });
      setToast('reset');
    });

    ui.seedRoll.addEventListener('click', () => {
      ui.seed.value = makeSeed();
      sendInit({ hardReset: true });
      setToast('rolled');
    });

    ui.seedCopy.addEventListener('click', async () => {
      const text = String(ui.seed.value || '').trim();
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        setToast('copied');
      } catch {
        setToast('copy failed');
      }
    });

    ui.seed.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        ui.seed.blur();
        sendInit({ hardReset: true });
      }
    });

    ui.seed.addEventListener('change', () => sendInit({ hardReset: true }));

    window.addEventListener('resize', () => requestDraw(), { passive: true });
  }

  function boot() {
    const hash = readHashParams();
    let seedStr = '';
    let n = 18;
    let speed = 7;

    try {
      seedStr = (hash.seed || localStorage.getItem('nz0-f6h.seed') || '').trim();
      n = clampInt(Number(hash.n || localStorage.getItem('nz0-f6h.n') || 18), 3, 48);
      speed = clampInt(Number(hash.speed || localStorage.getItem('nz0-f6h.speed') || 7), 1, 12);
    } catch {
      seedStr = (hash.seed || '').trim();
      n = clampInt(Number(hash.n || 18), 3, 48);
      speed = clampInt(Number(hash.speed || 7), 1, 12);
    }

    if (!seedStr) seedStr = makeSeed();
    ui.seed.value = seedStr;
    ui.n.value = String(n);
    ui.speed.value = String(speed);
    syncUiNumbers();

    state.seedStr = seedStr;
    state.n = n;
    state.speed = speed;

    renderFormulaList();
    bindUi();

    if (!startWorker()) setToast('no worker');
    sendInit({ hardReset: true });
    requestAnimationFrame(loop);
  }

  boot();
})();
