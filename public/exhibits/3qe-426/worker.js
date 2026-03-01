/* Worker: searches for a small structure satisfying chosen axioms. */

function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function idx(n, i, j) {
  return i * n + j;
}

function computeEnergy(n, R, axioms) {
  let e = 0;

  if (axioms.reflexive) {
    for (let i = 0; i < n; i++) e += R[idx(n, i, i)] ? 0 : 1;
  }
  if (axioms.irreflexive) {
    for (let i = 0; i < n; i++) e += R[idx(n, i, i)] ? 1 : 0;
  }
  if (axioms.symmetric) {
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = R[idx(n, i, j)];
        const b = R[idx(n, j, i)];
        e += a === b ? 0 : 1;
      }
    }
  }
  if (axioms.antisymmetric) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        if (R[idx(n, i, j)] && R[idx(n, j, i)]) e += 1;
      }
    }
  }
  if (axioms.total) {
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = R[idx(n, i, j)];
        const b = R[idx(n, j, i)];
        e += a || b ? 0 : 1;
      }
    }
  }
  if (axioms.serial) {
    for (let i = 0; i < n; i++) {
      let has = false;
      for (let j = 0; j < n; j++) {
        if (R[idx(n, i, j)]) {
          has = true;
          break;
        }
      }
      e += has ? 0 : 1;
    }
  }
  if (axioms.functional) {
    for (let i = 0; i < n; i++) {
      let out = 0;
      for (let j = 0; j < n; j++) out += R[idx(n, i, j)] ? 1 : 0;
      if (out > 1) e += out - 1;
    }
  }
  if (axioms.transitive) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!R[idx(n, i, j)]) continue;
        for (let k = 0; k < n; k++) {
          if (R[idx(n, j, k)] && !R[idx(n, i, k)]) e += 1;
        }
      }
    }
  }

  return e;
}

function mutate(n, R, flips, rand, densityTarget) {
  for (let t = 0; t < flips; t++) {
    const i = (rand() * n) | 0;
    const j = (rand() * n) | 0;
    const p = idx(n, i, j);
    R[p] = R[p] ? 0 : 1;
  }
  if (densityTarget != null) {
    const want = densityTarget;
    let ones = 0;
    for (let i = 0; i < n * n; i++) ones += R[i];
    const cur = ones / (n * n);
    const delta = cur - want;
    if (Math.abs(delta) > 0.07) {
      const adjust = Math.min(2 * n, Math.floor(Math.abs(delta) * n * n));
      for (let t = 0; t < adjust; t++) {
        const i = (rand() * n) | 0;
        const j = (rand() * n) | 0;
        const p = idx(n, i, j);
        if (delta > 0) {
          if (R[p]) R[p] = 0;
        } else {
          if (!R[p]) R[p] = 1;
        }
      }
    }
  }
}

let state = null;

self.onmessage = (ev) => {
  const msg = ev.data || {};

  if (msg.type === "init") {
    const n = msg.n | 0;
    const seed = (msg.seed >>> 0) || 1;
    const rand = mulberry32(seed);
    const R = new Uint8Array(n * n);
    const dens = typeof msg.density === "number" ? msg.density : 0.35;
    for (let i = 0; i < n * n; i++) R[i] = rand() < dens ? 1 : 0;

    const axioms = msg.axioms || {};
    const e = computeEnergy(n, R, axioms);

    state = {
      n,
      seed,
      rand,
      axioms,
      density: dens,
      R,
      energy: e,
      bestEnergy: e,
      bestR: R.slice(),
      steps: 0,
    };

    self.postMessage({
      type: "state",
      n: state.n,
      seed: state.seed,
      energy: state.energy,
      bestEnergy: state.bestEnergy,
      steps: state.steps,
      R: state.R,
    });
    return;
  }

  if (!state) return;

  if (msg.type === "set") {
    if (typeof msg.density === "number") state.density = msg.density;
    if (msg.axioms) state.axioms = msg.axioms;
    if (typeof msg.effort === "number") state.effort = msg.effort;
    if (msg.shake) {
      const rand = state.rand;
      for (let i = 0; i < state.n * state.n; i++)
        state.R[i] = rand() < state.density ? 1 : 0;
      state.energy = computeEnergy(state.n, state.R, state.axioms);
      if (state.energy < state.bestEnergy) {
        state.bestEnergy = state.energy;
        state.bestR = state.R.slice();
      }
    }
    return;
  }

  if (msg.type === "step") {
    const n = state.n;
    const rand = state.rand;
    const effort = Math.max(1, Math.min(10, msg.effort | 0));

    const batch = 250 * effort;
    const flips = 1 + ((effort / 10) * 5) | 0;

    let bestLocalE = state.energy;
    let bestLocalR = state.R.slice();

    for (let it = 0; it < batch; it++) {
      const cand = state.R.slice();
      mutate(n, cand, flips, rand, state.density);
      const ce = computeEnergy(n, cand, state.axioms);

      const accept =
        ce <= state.energy ||
        rand() < Math.exp((state.energy - ce) / (1 + 0.65 * effort));

      if (accept) {
        state.R = cand;
        state.energy = ce;
      }
      if (ce < bestLocalE) {
        bestLocalE = ce;
        bestLocalR = cand;
      }
      state.steps++;
      if (state.energy === 0) break;
    }

    if (bestLocalE < state.bestEnergy) {
      state.bestEnergy = bestLocalE;
      state.bestR = bestLocalR.slice();
    }

    self.postMessage({
      type: "state",
      n: state.n,
      seed: state.seed,
      energy: state.energy,
      bestEnergy: state.bestEnergy,
      steps: state.steps,
      R: state.R,
      bestR: state.bestR,
    });
  }
};

