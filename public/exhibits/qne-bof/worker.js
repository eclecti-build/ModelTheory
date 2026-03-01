(() => {
  /** @type {number} */
  let n = 16;
  /** @type {number} */
  let m = 46;
  /** @type {number} 0..1 */
  let stubborn = 0.45;
  /** @type {number} */
  let seed = (Math.random() * 1e9) >>> 0;

  /** @type {boolean[]} */
  let assign = [];
  /** @type {number[]} -1 none, 0 prefer false, 1 prefer true */
  let pins = [];
  /** @type {{a:{i:number, s:number}, b:{i:number, s:number}}[]} */
  let clauses = [];
  /** @type {boolean} */
  let paused = false;
  /** @type {number} */
  let steps = 0;

  function lcg() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function rInt(max) {
    return Math.floor(lcg() * max);
  }

  function rSign() {
    return lcg() < 0.5 ? 1 : -1;
  }

  function litValue(lit) {
    const v = assign[lit.i];
    return lit.s > 0 ? v : !v;
  }

  function clauseSat(c) {
    return litValue(c.a) || litValue(c.b);
  }

  function countUnsat() {
    let bad = 0;
    for (let i = 0; i < clauses.length; i++) if (!clauseSat(clauses[i])) bad++;
    return bad;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function gen() {
    assign = Array.from({ length: n }, () => lcg() < 0.5);
    pins = Array.from({ length: n }, () => -1);
    clauses = [];
    steps = 0;

    const seen = new Set();
    const want = clamp(m, 0, 240);
    for (let k = 0; k < want; k++) {
      let i = rInt(n);
      let j = rInt(n - 1);
      if (j >= i) j += 1;
      const si = rSign();
      const sj = rSign();
      const key = `${i}:${si}|${j}:${sj}`;
      if (seen.has(key)) continue;
      seen.add(key);
      clauses.push({ a: { i, s: si }, b: { i: j, s: sj } });
    }
  }

  function scoreFlip(varIdx) {
    const before = assign[varIdx];
    assign[varIdx] = !before;
    let bad = 0;
    for (let i = 0; i < clauses.length; i++) if (!clauseSat(clauses[i])) bad++;
    assign[varIdx] = before;
    return bad;
  }

  function pickUnsatClauseIndex() {
    const bag = [];
    for (let i = 0; i < clauses.length; i++) if (!clauseSat(clauses[i])) bag.push(i);
    if (bag.length === 0) return -1;
    return bag[rInt(bag.length)];
  }

  function stepOnce() {
    const idx = pickUnsatClauseIndex();
    if (idx < 0) {
      const i = rInt(n);
      if (pins[i] === -1 && lcg() < 0.04) assign[i] = !assign[i];
      steps++;
      return;
    }

    const c = clauses[idx];
    const i = c.a.i;
    const j = c.b.i;

    const pinI = pins[i];
    const pinJ = pins[j];

    const badIfFlipI = scoreFlip(i);
    const badIfFlipJ = scoreFlip(j);

    const pinPenaltyI = pinI === -1 ? 0 : stubborn * 6.0;
    const pinPenaltyJ = pinJ === -1 ? 0 : stubborn * 6.0;

    const si = badIfFlipI + pinPenaltyI;
    const sj = badIfFlipJ + pinPenaltyJ;

    let pick = i;
    if (sj < si) pick = j;
    else if (sj === si && lcg() < 0.5) pick = j;

    if (pins[pick] !== -1 && lcg() < stubborn * 0.65) {
      pick = pick === i ? j : i;
    }

    assign[pick] = !assign[pick];
    steps++;
  }

  function postInit() {
    postMessage({
      type: 'init',
      n,
      clauses,
      assign,
      steps,
      unsat: countUnsat(),
    });
  }

  function postTick() {
    postMessage({
      type: 'tick',
      assign,
      steps,
      unsat: countUnsat(),
    });
  }

  function loop() {
    if (!paused) {
      const iter = 24 + Math.floor(64 * (m / 120));
      for (let k = 0; k < iter; k++) stepOnce();
      postTick();
    }
    setTimeout(loop, 40);
  }

  onmessage = (ev) => {
    const msg = ev.data || {};
    if (msg.type === 'config') {
      n = clamp(msg.n | 0, 4, 64);
      m = clamp(msg.m | 0, 0, 400);
      stubborn = clamp(Number(msg.stubborn ?? stubborn), 0, 1);
      seed = (msg.seed ?? seed) >>> 0;
      gen();
      postInit();
      return;
    }
    if (msg.type === 'regen') {
      seed = ((msg.seed ?? (Math.random() * 1e9)) >>> 0) || 1;
      gen();
      postInit();
      return;
    }
    if (msg.type === 'flip') {
      const i = clamp(msg.i | 0, 0, n - 1);
      assign[i] = !assign[i];
      pins[i] = assign[i] ? 1 : 0;
      postTick();
      return;
    }
    if (msg.type === 'unpin') {
      const i = clamp(msg.i | 0, 0, n - 1);
      pins[i] = -1;
      postTick();
      return;
    }
    if (msg.type === 'pause') {
      paused = !!msg.value;
      postTick();
      return;
    }
  };

  gen();
  postInit();
  loop();
})();

