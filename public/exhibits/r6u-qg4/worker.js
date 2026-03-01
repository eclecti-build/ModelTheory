/* eslint-disable no-restricted-globals */
(() => {
  "use strict";

  let running = true;
  let config = null;
  let tries = 0;
  let found = 0;
  let lastTick = 0;
  let startMs = 0;
  let note = "Searching.";

  function xorshift32(seed) {
    let x = seed | 0;
    if (x === 0) x = 0x6d2b79f5;
    return () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0) / 4294967296;
    };
  }

  function randomModel(n, edgeP, markP, seed) {
    const rnd = xorshift32(seed);
    const adj = new Uint8Array(n * n);
    const mark = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      mark[i] = rnd() < markP ? 1 : 0;
      const row = i * n;
      for (let j = 0; j < n; j++) {
        adj[row + j] = rnd() < edgeP ? 1 : 0;
      }
    }
    return { n, adj, mark };
  }

  function E(m, x, y) {
    return m.adj[x * m.n + y] === 1;
  }
  function M(m, x) {
    return m.mark[x] === 1;
  }

  function existsMarkedUnique(m) {
    let idx = -1;
    for (let i = 0; i < m.n; i++) {
      if (M(m, i)) {
        if (idx !== -1) return null;
        idx = i;
      }
    }
    return idx === -1 ? null : idx;
  }

  const CHECK = {
    irreflexive(m) {
      for (let x = 0; x < m.n; x++) if (E(m, x, x)) return false;
      return true;
    },
    symmetric(m) {
      for (let x = 0; x < m.n; x++) {
        for (let y = 0; y < m.n; y++) {
          if (E(m, x, y) && !E(m, y, x)) return false;
        }
      }
      return true;
    },
    antisymmetric(m) {
      for (let x = 0; x < m.n; x++) {
        for (let y = 0; y < m.n; y++) {
          if (x !== y && E(m, x, y) && E(m, y, x)) return false;
        }
      }
      return true;
    },
    transitive(m) {
      for (let x = 0; x < m.n; x++) {
        for (let y = 0; y < m.n; y++) {
          if (!E(m, x, y)) continue;
          for (let z = 0; z < m.n; z++) {
            if (E(m, y, z) && !E(m, x, z)) return false;
          }
        }
      }
      return true;
    },
    total(m) {
      for (let x = 0; x < m.n; x++) {
        for (let y = 0; y < m.n; y++) {
          if (x === y) continue;
          if (!E(m, x, y) && !E(m, y, x)) return false;
        }
      }
      return true;
    },
    hasSink(m) {
      outer: for (let x = 0; x < m.n; x++) {
        for (let y = 0; y < m.n; y++) {
          if (E(m, x, y)) continue outer;
        }
        return true;
      }
      return false;
    },
    hasSource(m) {
      outer: for (let x = 0; x < m.n; x++) {
        for (let y = 0; y < m.n; y++) {
          if (E(m, y, x)) continue outer;
        }
        return true;
      }
      return false;
    },
    markedExists(m) {
      for (let x = 0; x < m.n; x++) if (M(m, x)) return true;
      return false;
    },
    markedUnique(m) {
      let count = 0;
      for (let x = 0; x < m.n; x++) count += M(m, x) ? 1 : 0;
      return count <= 1;
    },
    markedIsSink(m) {
      for (let x = 0; x < m.n; x++) {
        if (!M(m, x)) continue;
        for (let y = 0; y < m.n; y++) if (E(m, x, y)) return false;
        return true;
      }
      return false;
    },
    markedAttracts(m) {
      const u = existsMarkedUnique(m);
      if (u == null) return false;
      for (let x = 0; x < m.n; x++) {
        if (x === u) continue;
        if (!E(m, x, u)) return false;
      }
      return true;
    },
    no3cycle(m) {
      for (let x = 0; x < m.n; x++) {
        for (let y = 0; y < m.n; y++) {
          if (!E(m, x, y)) continue;
          for (let z = 0; z < m.n; z++) {
            if (E(m, y, z) && E(m, z, x)) return false;
          }
        }
      }
      return true;
    },
  };

  function checkAll(ids, model) {
    for (const id of ids) {
      const fn = CHECK[id];
      if (typeof fn === "function" && !fn(model)) return false;
    }
    return true;
  }

  function sendProgress(force = false) {
    const now = performance.now();
    if (!force && now - lastTick < 150) return;
    lastTick = now;
    const seconds = startMs ? (now - startMs) / 1000 : 0;
    postMessage({
      type: "progress",
      tries,
      found,
      seconds,
      note,
    });
  }

  function loop() {
    if (!running || !config) {
      sendProgress(true);
      setTimeout(loop, 120);
      return;
    }

    const budgetMs = 18;
    const t0 = performance.now();
    const n = config.n | 0;
    const edgeP = +config.edgeP;
    const markP = +config.markP;
    const ids = Array.isArray(config.axioms) ? config.axioms : [];
    const seed = (config.seed | 0) ^ ((tries * 1103515245) | 0);

    note = "Searching.";
    let sentModel = false;

    while (performance.now() - t0 < budgetMs) {
      tries++;
      const model = randomModel(n, edgeP, markP, (seed + tries) | 0);
      if (!checkAll(ids, model)) continue;

      found++;
      note = "Model found.";
      sentModel = true;
      postMessage(
        {
          type: "model",
          model: {
            n: model.n,
            adj: model.adj.buffer,
            mark: model.mark.buffer,
          },
        },
        [model.adj.buffer, model.mark.buffer],
      );
      break;
    }

    sendProgress(sentModel);
    setTimeout(loop, 0);
  }

  onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "start") {
      tries = 0;
      found = 0;
      startMs = performance.now();
      lastTick = 0;
      running = true;
      config = msg.config || null;
      note = "Searching.";
      sendProgress(true);
      loop();
      return;
    }
    if (msg.type === "config") {
      config = msg.config || config;
      if (msg.config && msg.config.reset) {
        tries = 0;
        found = 0;
        startMs = performance.now();
      }
      sendProgress(true);
      return;
    }
    if (msg.type === "pause") {
      running = false;
      note = "Paused.";
      sendProgress(true);
      return;
    }
    if (msg.type === "resume") {
      running = true;
      note = "Searching.";
      sendProgress(true);
      return;
    }
  };
})();
