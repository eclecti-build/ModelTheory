/* eslint-disable no-restricted-globals */
(() => {
  "use strict";

  let N = 5;
  let run = true;
  let attempts = 0;

  function clamp(x, a, b) {
    return x < a ? a : x > b ? b : x;
  }

  function u32ToHex(x) {
    return (x >>> 0).toString(16).padStart(8, "0");
  }

  function makeRng(seedU32) {
    let x = (seedU32 >>> 0) || 0x9e3779b9;
    return {
      seed: x >>> 0,
      nextU32() {
        x ^= x << 13;
        x >>>= 0;
        x ^= x >>> 17;
        x >>>= 0;
        x ^= x << 5;
        x >>>= 0;
        return x >>> 0;
      },
      f01() {
        return this.nextU32() / 4294967296;
      },
      int(a, b) {
        const r = this.nextU32();
        return a + (r % (b - a + 1));
      },
      pick(arr) {
        return arr[this.int(0, arr.length - 1)];
      },
    };
  }

  function randomSeedU32() {
    try {
      const a = new Uint32Array(1);
      crypto.getRandomValues(a);
      return a[0] >>> 0;
    } catch {
      return (Date.now() ^ ((Math.random() * 0xffffffff) >>> 0)) >>> 0;
    }
  }

  let rng = makeRng(randomSeedU32());
  let seedTag = u32ToHex(rng.seed);

  function model(N) {
    return {
      N,
      P: new Uint8Array(N),
      R: new Uint8Array(N * N),
    };
  }

  function setAllP(m, val) {
    m.P.fill(val ? 1 : 0);
  }

  function setRandomP(m, pTrue) {
    for (let i = 0; i < m.N; i++) m.P[i] = rng.f01() < pTrue ? 1 : 0;
  }

  function clearR(m) {
    m.R.fill(0);
  }

  function setEdge(m, i, j, v) {
    m.R[i * m.N + j] = v ? 1 : 0;
  }

  function hasEdge(m, i, j) {
    return m.R[i * m.N + j] ? 1 : 0;
  }

  function relLit(m, dir, x, y, relMode) {
    const a = dir === "xy" ? x : y;
    const b = dir === "xy" ? y : x;
    const r = hasEdge(m, a, b) === 1;
    return relMode === "R" ? r : !r;
  }

  function pLit(m, x, mode) {
    const p = m.P[x] === 1;
    return mode === "P" ? p : !p;
  }

  function tok(text, slotKey) {
    return slotKey ? { text, slotKey } : { text };
  }

  function makeSlots(def) {
    const out = {};
    for (const k in def) out[k] = { options: def[k], idx: 0 };
    return out;
  }

  function slotVal(slots, key) {
    const s = slots[key];
    return s.options[clamp(s.idx, 0, s.options.length - 1)];
  }

  function cycleSlot(slots, key) {
    const s = slots[key];
    if (!s) return false;
    s.idx = (s.idx + 1) % s.options.length;
    return true;
  }

  const templates = [
    {
      id: "succ",
      slots: makeSlots({
        rel: ["R", "¬R"],
        dir: ["xy", "yx"],
        p: ["P", "¬P"],
      }),
      note: "Find a small structure that makes the sentence true.",
      tokens(slots) {
        const rel = slotVal(slots, "rel");
        const dir = slotVal(slots, "dir");
        const p = slotVal(slots, "p");
        const a = dir === "xy" ? "x,y" : "y,x";
        return [
          tok("∀x"),
          tok("∃y"),
          tok("("),
          tok(rel, "rel"),
          tok("("),
          tok(a, "dir"),
          tok(")"),
          tok("∧"),
          tok(p, "p"),
          tok("(y)"),
          tok(")"),
        ];
      },
      check(m, slots) {
        const relMode = slotVal(slots, "rel");
        const dir = slotVal(slots, "dir");
        const pmode = slotVal(slots, "p");
        for (let x = 0; x < m.N; x++) {
          let ok = false;
          for (let y = 0; y < m.N; y++) {
            if (relLit(m, dir, x, y, relMode) && pLit(m, y, pmode)) {
              ok = true;
              break;
            }
          }
          if (!ok) return false;
        }
        return true;
      },
      build(m, slots) {
        const relMode = slotVal(slots, "rel");
        const dir = slotVal(slots, "dir");
        const pmode = slotVal(slots, "p");
        clearR(m);
        setAllP(m, pmode === "P");

        if (relMode === "¬R") {
          return;
        }

        for (let x = 0; x < m.N; x++) {
          const y = rng.int(0, m.N - 1);
          if (dir === "xy") setEdge(m, x, y, 1);
          else setEdge(m, y, x, 1);
        }

        for (let i = 0; i < m.N; i++) {
          for (let j = 0; j < m.N; j++) {
            if (rng.f01() < 0.08) setEdge(m, i, j, 1);
          }
        }
      },
    },
    {
      id: "push",
      slots: makeSlots({
        rel: ["R", "¬R"],
        dir: ["xy", "yx"],
        p: ["P", "¬P"],
        pMass: ["few", "many"],
      }),
      note: "A condition on P tries to push forward along R.",
      tokens(slots) {
        const rel = slotVal(slots, "rel");
        const dir = slotVal(slots, "dir");
        const p = slotVal(slots, "p");
        const a = dir === "xy" ? "x,y" : "y,x";
        return [
          tok("∀x"),
          tok("("),
          tok("P(x)"),
          tok("→"),
          tok("∃y"),
          tok("("),
          tok(rel, "rel"),
          tok("("),
          tok(a, "dir"),
          tok(")"),
          tok("∧"),
          tok(p, "p"),
          tok("(y)"),
          tok(")"),
          tok(")"),
          tok("  "),
          tok("["),
          tok(slotVal(slots, "pMass"), "pMass"),
          tok(" P]"),
        ];
      },
      check(m, slots) {
        const relMode = slotVal(slots, "rel");
        const dir = slotVal(slots, "dir");
        const pmode = slotVal(slots, "p");
        for (let x = 0; x < m.N; x++) {
          if (!pLit(m, x, "P")) continue;
          let ok = false;
          for (let y = 0; y < m.N; y++) {
            if (relLit(m, dir, x, y, relMode) && pLit(m, y, pmode)) {
              ok = true;
              break;
            }
          }
          if (!ok) return false;
        }
        return true;
      },
      build(m, slots) {
        const relMode = slotVal(slots, "rel");
        const dir = slotVal(slots, "dir");
        const pmode = slotVal(slots, "p");
        const mass = slotVal(slots, "pMass");
        clearR(m);

        const pTrue = mass === "many" ? 0.7 : 0.22;
        setRandomP(m, pTrue);
        if (pmode === "¬P") {
          for (let i = 0; i < m.N; i++) m.P[i] = m.P[i] ? 0 : 1;
        }

        if (relMode === "¬R") {
          return;
        }

        for (let x = 0; x < m.N; x++) {
          if (!pLit(m, x, "P")) continue;
          const y = rng.int(0, m.N - 1);
          if (dir === "xy") setEdge(m, x, y, 1);
          else setEdge(m, y, x, 1);
        }

        for (let i = 0; i < m.N; i++) {
          for (let j = 0; j < m.N; j++) {
            if (rng.f01() < 0.06) setEdge(m, i, j, 1);
          }
        }
      },
    },
    {
      id: "isolate",
      slots: makeSlots({
        iso: ["out", "in"],
        pCount: ["one", "many"],
      }),
      note: "P exists, and P-points have no R in one direction.",
      tokens(slots) {
        const iso = slotVal(slots, "iso");
        const dirText = iso === "out" ? "R(x,y)" : "R(y,x)";
        return [
          tok("∃x"),
          tok("P(x)"),
          tok("∧"),
          tok("∀x"),
          tok("("),
          tok("P(x)"),
          tok("→"),
          tok("∀y"),
          tok("¬"),
          tok(dirText, "iso"),
          tok(")"),
          tok("  "),
          tok("["),
          tok(slotVal(slots, "pCount"), "pCount"),
          tok(" P]"),
        ];
      },
      check(m, slots) {
        let anyP = false;
        for (let x = 0; x < m.N; x++) anyP = anyP || (m.P[x] === 1);
        if (!anyP) return false;

        const iso = slotVal(slots, "iso");
        for (let x = 0; x < m.N; x++) {
          if (m.P[x] !== 1) continue;
          for (let y = 0; y < m.N; y++) {
            const ok = iso === "out" ? !hasEdge(m, x, y) : !hasEdge(m, y, x);
            if (!ok) return false;
          }
        }
        return true;
      },
      build(m, slots) {
        const iso = slotVal(slots, "iso");
        const count = slotVal(slots, "pCount");
        clearR(m);
        setAllP(m, 0);

        const picks = count === "many" ? rng.int(2, Math.max(2, Math.floor(m.N / 2))) : 1;
        for (let k = 0; k < picks; k++) m.P[rng.int(0, m.N - 1)] = 1;

        for (let i = 0; i < m.N; i++) {
          for (let j = 0; j < m.N; j++) {
            if (rng.f01() < 0.09) setEdge(m, i, j, 1);
          }
        }

        for (let x = 0; x < m.N; x++) {
          if (m.P[x] !== 1) continue;
          for (let y = 0; y < m.N; y++) {
            if (iso === "out") setEdge(m, x, y, 0);
            else setEdge(m, y, x, 0);
          }
        }
      },
    },
    {
      id: "noloop",
      slots: makeSlots({
        dir: ["xy", "yx"],
        extra: ["few", "many"],
      }),
      note: "No loops, and every point connects to a different point.",
      tokens(slots) {
        const dir = slotVal(slots, "dir");
        const a = dir === "xy" ? "R(x,y)" : "R(y,x)";
        return [
          tok("∀x"),
          tok("¬R(x,x)"),
          tok("∧"),
          tok("∀x"),
          tok("∃y"),
          tok("("),
          tok(a, "dir"),
          tok("∧"),
          tok("x≠y"),
          tok(")"),
          tok("  "),
          tok("["),
          tok(slotVal(slots, "extra"), "extra"),
          tok(" extra]"),
        ];
      },
      check(m, slots) {
        const dir = slotVal(slots, "dir");
        for (let x = 0; x < m.N; x++) {
          if (hasEdge(m, x, x)) return false;
        }
        for (let x = 0; x < m.N; x++) {
          let ok = false;
          for (let y = 0; y < m.N; y++) {
            if (x === y) continue;
            const r = dir === "xy" ? hasEdge(m, x, y) : hasEdge(m, y, x);
            if (r) {
              ok = true;
              break;
            }
          }
          if (!ok) return false;
        }
        return true;
      },
      build(m, slots) {
        const dir = slotVal(slots, "dir");
        const extra = slotVal(slots, "extra");
        clearR(m);
        setRandomP(m, 0.33);

        for (let x = 0; x < m.N; x++) setEdge(m, x, x, 0);

        for (let x = 0; x < m.N; x++) {
          let y = rng.int(0, m.N - 1);
          if (m.N > 1) {
            while (y === x) y = rng.int(0, m.N - 1);
          }
          if (dir === "xy") setEdge(m, x, y, 1);
          else setEdge(m, y, x, 1);
        }

        const p = extra === "many" ? 0.14 : 0.06;
        for (let i = 0; i < m.N; i++) {
          for (let j = 0; j < m.N; j++) {
            if (i === j) continue;
            if (rng.f01() < p) setEdge(m, i, j, 1);
          }
        }
      },
    },
    {
      id: "sym",
      slots: makeSlots({
        density: ["sparse", "dense"],
        p: ["one", "many"],
      }),
      note: "Symmetry is enforced. P must exist.",
      tokens(slots) {
        return [
          tok("∀x∀y"),
          tok("("),
          tok("R(x,y)"),
          tok("→"),
          tok("R(y,x)"),
          tok(")"),
          tok("∧"),
          tok("∃x P(x)"),
          tok("  "),
          tok("["),
          tok(slotVal(slots, "density"), "density"),
          tok(","),
          tok(slotVal(slots, "p"), "p"),
          tok(" P]"),
        ];
      },
      check(m) {
        let anyP = false;
        for (let i = 0; i < m.N; i++) anyP = anyP || (m.P[i] === 1);
        if (!anyP) return false;
        for (let x = 0; x < m.N; x++) {
          for (let y = 0; y < m.N; y++) {
            if (hasEdge(m, x, y) && !hasEdge(m, y, x)) return false;
          }
        }
        return true;
      },
      build(m, slots) {
        const density = slotVal(slots, "density");
        const p = slotVal(slots, "p");
        clearR(m);
        setAllP(m, 0);
        if (p === "many") {
          setRandomP(m, 0.55);
          let any = false;
          for (let i = 0; i < m.N; i++) any = any || (m.P[i] === 1);
          if (!any) m.P[rng.int(0, m.N - 1)] = 1;
        } else {
          m.P[rng.int(0, m.N - 1)] = 1;
        }

        const pr = density === "dense" ? 0.35 : 0.12;
        for (let x = 0; x < m.N; x++) {
          for (let y = x; y < m.N; y++) {
            if (rng.f01() < pr) {
              setEdge(m, x, y, 1);
              setEdge(m, y, x, 1);
            }
          }
        }
      },
    },
  ];

  let current = templates[0];

  function randomizeSlots(t) {
    for (const k in t.slots) {
      const s = t.slots[k];
      s.idx = rng.int(0, s.options.length - 1);
    }
  }

  function emitSentence(noteOverride) {
    postMessage({
      type: "sentence",
      tokens: current.tokens(current.slots),
      note: noteOverride || current.note || "",
    });
  }

  function emitModel(m, satisfied, extra) {
    postMessage({
      type: "model",
      model: { N: m.N, P: Array.from(m.P), R: Array.from(m.R) },
      satisfied: !!satisfied,
      attempts,
      n: N,
      seedTag,
      hardFail: extra?.hardFail || false,
    });
  }

  function pickTemplate() {
    current = rng.pick(templates);
    randomizeSlots(current);
    emitSentence();
  }

  function reseed() {
    rng = makeRng(randomSeedU32());
    seedTag = u32ToHex(rng.seed);
    attempts = 0;
    postMessage({ type: "status", text: `reseeded (${seedTag})` });
  }

  function cookBatch() {
    if (!run) return;

    if (N < 2) {
      postMessage({ type: "status", text: "Size must be at least 2 for this set." });
      emitModel(model(2), false, { hardFail: true });
      return;
    }

    const batch = 260;
    let last = null;
    for (let i = 0; i < batch; i++) {
      attempts++;
      const m = model(N);
      current.build(m, current.slots);
      const ok = current.check(m, current.slots);
      last = m;
      if (ok) {
        emitModel(m, true);
        postMessage({ type: "status", text: `satisfied at size ${N}` });
        return;
      }
    }

    if (last) emitModel(last, false);
    if (attempts % 2000 < batch) postMessage({ type: "status", text: "still searching" });
  }

  setInterval(cookBatch, 40);

  onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "init") {
      N = clamp(msg.n ?? N, 2, 9);
      run = !!msg.run;
      pickTemplate();
      postMessage({ type: "status", text: `seed ${seedTag}` });
      return;
    }

    if (msg.type === "setN") {
      N = clamp(msg.n ?? N, 2, 9);
      attempts = 0;
      postMessage({ type: "status", text: `size ${N}` });
      return;
    }

    if (msg.type === "setRun") {
      run = !!msg.run;
      postMessage({ type: "status", text: run ? "running" : "paused" });
      return;
    }

    if (msg.type === "newSentence") {
      attempts = 0;
      pickTemplate();
      return;
    }

    if (msg.type === "mutate") {
      attempts = 0;
      if (rng.f01() < 0.35) {
        pickTemplate();
        return;
      }
      const keys = Object.keys(current.slots);
      if (!keys.length) return;
      const k = rng.pick(keys);
      cycleSlot(current.slots, k);
      emitSentence("mutated");
      return;
    }

    if (msg.type === "cycleSlot") {
      attempts = 0;
      const ok = cycleSlot(current.slots, String(msg.slotKey || ""));
      if (ok) emitSentence("changed");
      return;
    }

    if (msg.type === "reseed") {
      reseed();
      attempts = 0;
      emitSentence("new seed");
      return;
    }
  };
})();

