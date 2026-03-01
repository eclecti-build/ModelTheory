/* eslint-disable no-restricted-globals */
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
        for (let x = 0; x < n; x++) {
          if (Q[x] && P[nextIndex(x, n)]) return 0;
        }
        return 1;
      }
      case 'f4': {
        for (let x = 0; x < n; x++) {
          const s = nextIndex(x, n);
          if ((R[x] ^ R[s]) !== 1) return 0;
        }
        return 1;
      }
      case 'f5': {
        return P[0] ? 1 : 0;
      }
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
    const sat = new Uint8Array(enabledIds.length);
    let score = 0;
    for (let i = 0; i < enabledIds.length; i++) {
      const ok = evalFormula(enabledIds[i], n, P, Q, R);
      sat[i] = ok;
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

  const S = {
    n: 18,
    seedStr: '',
    rng: Math.random,
    enabledIds: ['f1', 'f2', 'f4', 'f5'],
    P: new Uint8Array(18),
    Q: new Uint8Array(18),
    R: new Uint8Array(18),
    running: false,
    speed: 7,
    t: 0,
    score: 0,
    sat: new Uint8Array(0),
    bestScore: 0,
    bestP: null,
    bestQ: null,
    bestR: null,
    stuck: 0,
    sincePost: 0,
    lastPost: 0,
  };

  function randomize() {
    const { n, rng, P, Q, R } = S;
    for (let i = 0; i < n; i++) {
      P[i] = rng() < 0.5 ? 1 : 0;
      Q[i] = rng() < 0.5 ? 1 : 0;
      R[i] = rng() < 0.5 ? 1 : 0;
    }
  }

  function takeBestSnapshot() {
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
    S.enabledIds = Array.isArray(ids) ? ids.slice() : [];
    const e = evaluateAll(S.enabledIds, S.n, S.P, S.Q, S.R);
    S.score = e.score;
    S.sat = e.sat;
    if (S.score >= S.bestScore) takeBestSnapshot();
  }

  function init({ n, seedStr, enabledIds, speed, running, hardReset }) {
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
    takeBestSnapshot();
    postState(true);
  }

  function clampInt(v, lo, hi) {
    const x = Number.isFinite(v) ? (v | 0) : lo;
    return x < lo ? lo : x > hi ? hi : x;
  }

  function temperature() {
    const max = Math.max(1, S.enabledIds.length);
    const frac = S.score / max;
    const base = 0.35 + 0.85 * (1 - frac);
    const wobble = 0.08 * Math.sin(S.t * 0.0007);
    return Math.max(0.08, base + wobble);
  }

  function stepOnce() {
    const n = S.n;
    if (S.enabledIds.length === 0) {
      const which = (S.rng() * 3) | 0;
      const x = (S.rng() * n) | 0;
      if (which === 0) S.P[x] ^= 1;
      else if (which === 1) S.Q[x] ^= 1;
      else S.R[x] ^= 1;
      return;
    }

    const which = (S.rng() * 3) | 0;
    const x = (S.rng() * n) | 0;
    const T = temperature();

    const target = which === 0 ? S.P : which === 1 ? S.Q : S.R;
    target[x] ^= 1;
    const e = evaluateAll(S.enabledIds, n, S.P, S.Q, S.R);
    const nextScore = e.score;
    const delta = nextScore - S.score;

    let accept = false;
    if (delta >= 0) accept = true;
    else {
      const p = Math.exp(delta / T);
      accept = S.rng() < p;
    }

    if (accept) {
      S.score = nextScore;
      S.sat = e.sat;
      if (S.score > S.bestScore) takeBestSnapshot();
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
      const e2 = evaluateAll(S.enabledIds, n, S.P, S.Q, S.R);
      S.score = e2.score;
      S.sat = e2.sat;
      if (S.score > S.bestScore) takeBestSnapshot();
      S.stuck = 0;
    }
  }

  function runSteps(k) {
    const steps = clampInt(k ?? 0, 0, 2000000);
    for (let i = 0; i < steps; i++) stepOnce();
    S.t += steps;
  }

  function postState(force) {
    const now = Date.now();
    if (!force && now - S.lastPost < 40) return;
    S.lastPost = now;

    const Pbits = packBits(S.n, S.P);
    const Qbits = packBits(S.n, S.Q);
    const Rbits = packBits(S.n, S.R);

    postMessage({
      type: 'state',
      n: S.n,
      enabledIds: S.enabledIds.slice(),
      score: S.score,
      max: S.enabledIds.length,
      sat: Array.from(S.sat),
      bits: { P: Pbits, Q: Qbits, R: Rbits },
      formula: FORMULA,
      running: S.running,
      speed: S.speed,
      seedStr: S.seedStr,
      t: S.t,
    });
  }

  function tick() {
    if (S.running) {
      runSteps(120 * S.speed);
      postState(false);
    }
  }

  setInterval(tick, 16);

  onmessage = (ev) => {
    const msg = ev?.data || {};
    try {
      if (msg.type === 'init') {
        init(msg);
      } else if (msg.type === 'run') {
        S.running = !!msg.running;
        postState(true);
      } else if (msg.type === 'settings') {
        if (typeof msg.speed !== 'undefined') S.speed = clampInt(msg.speed, 1, 12);
        if (typeof msg.enabledIds !== 'undefined') setEnabled(msg.enabledIds);
        postState(true);
      } else if (msg.type === 'step') {
        runSteps(msg.steps ?? 900);
        postState(true);
      } else if (msg.type === 'poke') {
        postState(true);
      } else {
        // ignore
      }
    } catch (err) {
      postMessage({ type: 'error', message: err?.message || String(err) });
    }
  };
})();
