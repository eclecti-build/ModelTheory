function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

let rand = mulberry32((Date.now() ^ ((Math.random() * 2 ** 31) | 0)) >>> 0);

let n = 6;
let heat = 0.35;
let running = true;
let constraints = {};

let adj = new Uint8Array(n * n);
let best = new Uint8Array(n * n);
let currentPenalty = Infinity;
let bestPenalty = Infinity;
let foundSent = false;

function idx(a, b) {
  return a * n + b;
}

function copyInto(dst, src) {
  dst.set(src);
}

function randomize() {
  adj = new Uint8Array(n * n);
  for (let i = 0; i < adj.length; i++) adj[i] = rand() < 0.28 ? 1 : 0;
  best = new Uint8Array(n * n);
  copyInto(best, adj);
  currentPenalty = penalty(adj).total;
  bestPenalty = currentPenalty;
  foundSent = false;
}

function clearEdges() {
  adj = new Uint8Array(n * n);
  best = new Uint8Array(n * n);
  currentPenalty = penalty(adj).total;
  bestPenalty = currentPenalty;
  foundSent = false;
}

randomize();

function penalty(A) {
  let total = 0;

  const add = (x) => {
    total += x;
    return x;
  };

  const want = constraints || {};

  if (want.reflexive) {
    let miss = 0;
    for (let x = 0; x < n; x++) if (!A[idx(x, x)]) miss++;
    add(miss);
  }

  if (want.irreflexive) {
    let hit = 0;
    for (let x = 0; x < n; x++) if (A[idx(x, x)]) hit++;
    add(hit);
  }

  if (want.symmetric) {
    let bad = 0;
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        if (x === y) continue;
        if (A[idx(x, y)] && !A[idx(y, x)]) bad++;
      }
    }
    add(bad);
  }

  if (want.antisymmetric) {
    let bad = 0;
    for (let x = 0; x < n; x++) {
      for (let y = x + 1; y < n; y++) {
        if (A[idx(x, y)] && A[idx(y, x)]) bad++;
      }
    }
    add(bad);
  }

  if (want.serial) {
    let bad = 0;
    for (let x = 0; x < n; x++) {
      let out = 0;
      for (let y = 0; y < n; y++) out += A[idx(x, y)];
      if (out === 0) bad++;
    }
    add(bad);
  }

  if (want.functional) {
    let bad = 0;
    for (let x = 0; x < n; x++) {
      let out = 0;
      for (let y = 0; y < n; y++) out += A[idx(x, y)];
      if (out > 1) bad += out - 1;
    }
    add(bad);
  }

  if (want.total) {
    let bad = 0;
    for (let x = 0; x < n; x++) {
      for (let y = x + 1; y < n; y++) {
        if (!A[idx(x, y)] && !A[idx(y, x)]) bad++;
      }
    }
    add(bad);
  }

  if (want.transitive) {
    let bad = 0;
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        if (!A[idx(x, y)]) continue;
        for (let z = 0; z < n; z++) {
          if (A[idx(y, z)] && !A[idx(x, z)]) bad++;
        }
      }
    }
    add(bad);
  }

  if (want.acyclic) {
    const cyc = findCycle(A);
    if (cyc) add(1);
  }

  return { total };
}

function findCycle(A) {
  const col = new Uint8Array(n); // 0,1,2
  const parent = new Int16Array(n);
  for (let i = 0; i < n; i++) parent[i] = -1;

  const stack = [];

  function dfs(u) {
    col[u] = 1;
    stack.push(u);
    for (let v = 0; v < n; v++) {
      if (!A[idx(u, v)]) continue;
      if (col[v] === 0) {
        parent[v] = u;
        const got = dfs(v);
        if (got) return got;
      } else if (col[v] === 1) {
        // back edge u -> v
        const cyc = [];
        cyc.push(v);
        for (let k = stack.length - 1; k >= 0; k--) {
          cyc.push(stack[k]);
          if (stack[k] === v) break;
        }
        cyc.reverse();
        return cyc;
      }
    }
    stack.pop();
    col[u] = 2;
    return null;
  }

  for (let i = 0; i < n; i++) {
    if (col[i] !== 0) continue;
    const got = dfs(i);
    if (got) return got;
  }
  return null;
}

function witnessFor(A) {
  const want = constraints || {};

  if (want.reflexive) {
    for (let x = 0; x < n; x++) {
      if (!A[idx(x, x)]) {
        return { text: `Reflexive fails at ${x}. Missing R(${x},${x}).`, nodes: [x], edges: [] };
      }
    }
  }

  if (want.irreflexive) {
    for (let x = 0; x < n; x++) {
      if (A[idx(x, x)]) {
        return { text: `Irreflexive fails at ${x}. Has R(${x},${x}).`, nodes: [x], edges: [[x, x]] };
      }
    }
  }

  if (want.serial) {
    for (let x = 0; x < n; x++) {
      let out = 0;
      for (let y = 0; y < n; y++) out += A[idx(x, y)];
      if (out === 0) {
        return { text: `Serial fails at ${x}. No outgoing edge.`, nodes: [x], edges: [] };
      }
    }
  }

  if (want.functional) {
    for (let x = 0; x < n; x++) {
      const ys = [];
      for (let y = 0; y < n; y++) if (A[idx(x, y)]) ys.push(y);
      if (ys.length > 1) {
        return {
          text: `Functional fails at ${x}. Two outputs: ${ys[0]} and ${ys[1]}.`,
          nodes: [x, ys[0], ys[1]],
          edges: [
            [x, ys[0]],
            [x, ys[1]],
          ],
        };
      }
    }
  }

  if (want.symmetric) {
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        if (x === y) continue;
        if (A[idx(x, y)] && !A[idx(y, x)]) {
          return {
            text: `Symmetric fails. Has R(${x},${y}) but not R(${y},${x}).`,
            nodes: [x, y],
            edges: [[x, y]],
          };
        }
      }
    }
  }

  if (want.antisymmetric) {
    for (let x = 0; x < n; x++) {
      for (let y = x + 1; y < n; y++) {
        if (A[idx(x, y)] && A[idx(y, x)]) {
          return {
            text: `Antisymmetric fails. Both R(${x},${y}) and R(${y},${x}).`,
            nodes: [x, y],
            edges: [
              [x, y],
              [y, x],
            ],
          };
        }
      }
    }
  }

  if (want.total) {
    for (let x = 0; x < n; x++) {
      for (let y = x + 1; y < n; y++) {
        if (!A[idx(x, y)] && !A[idx(y, x)]) {
          return {
            text: `Total fails on ${x} and ${y}. Neither R(${x},${y}) nor R(${y},${x}).`,
            nodes: [x, y],
            edges: [],
          };
        }
      }
    }
  }

  if (want.transitive) {
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        if (!A[idx(x, y)]) continue;
        for (let z = 0; z < n; z++) {
          if (A[idx(y, z)] && !A[idx(x, z)]) {
            return {
              text: `Transitive fails. R(${x},${y}) and R(${y},${z}), but not R(${x},${z}).`,
              nodes: [x, y, z],
              edges: [
                [x, y],
                [y, z],
              ],
            };
          }
        }
      }
    }
  }

  if (want.acyclic) {
    const cyc = findCycle(A);
    if (cyc) {
      const edges = [];
      for (let i = 0; i < cyc.length - 1; i++) edges.push([cyc[i], cyc[i + 1]]);
      edges.push([cyc[cyc.length - 1], cyc[0]]);
      return {
        text: `Acyclic fails. A cycle appears: ${cyc.join(" -> ")} -> ${cyc[0]}.`,
        nodes: cyc,
        edges,
      };
    }
  }

  return { text: "", nodes: [], edges: [] };
}

let lastPostAt = 0;
let lastBestPenalty = Infinity;

function tempScale() {
  // more heat means more willingness to accept worse moves
  return 0.08 + 0.6 * clamp01(heat);
}

function stepBatch() {
  const batch = 160;
  const t = tempScale();

  for (let k = 0; k < batch; k++) {
    const i = (rand() * (n * n)) | 0;
    adj[i] ^= 1;
    const next = penalty(adj).total;

    const accept =
      next <= currentPenalty || rand() < Math.exp((currentPenalty - next) / Math.max(1e-6, t));
    if (accept) {
      currentPenalty = next;
      if (next < bestPenalty) {
        bestPenalty = next;
        copyInto(best, adj);
      }
    } else {
      adj[i] ^= 1;
    }
  }
}

function postUpdate(force = false) {
  const now = performance.now();
  if (!force && now - lastPostAt < 90) return;
  lastPostAt = now;

  const found = bestPenalty === 0;
  const wit = found ? { text: "All selected axioms hold.", nodes: [], edges: [] } : witnessFor(best);

  postMessage({
    type: "update",
    n,
    bestPenalty,
    currentPenalty,
    found,
    witness: wit,
    adj: Array.from(best),
  });

  if (bestPenalty < lastBestPenalty) {
    lastBestPenalty = bestPenalty;
    postMessage({ type: "event", name: "improve" });
  }

  if (found && !foundSent) {
    foundSent = true;
    postMessage({ type: "event", name: "found" });
  }
}

function loop() {
  if (running) {
    stepBatch();
    postUpdate(false);
  } else {
    postUpdate(false);
  }
  setTimeout(loop, running ? 0 : 60);
}

loop();

self.onmessage = (ev) => {
  const msg = ev.data;
  if (!msg || !msg.type) return;

  if (msg.type === "set") {
    const nextN = Math.max(2, Math.min(12, msg.n | 0));
    const changedN = nextN !== n;
    n = nextN;
    heat = clamp01(Number(msg.heat ?? heat));
    running = !!msg.running;
    constraints = msg.constraints || {};

    if (changedN) randomize();
    currentPenalty = penalty(adj).total;
    bestPenalty = penalty(best).total;
    foundSent = bestPenalty === 0;
    lastBestPenalty = bestPenalty;
    postUpdate(true);
  } else if (msg.type === "shake") {
    randomize();
    postUpdate(true);
  } else if (msg.type === "clearEdges") {
    clearEdges();
    postUpdate(true);
  }
};

