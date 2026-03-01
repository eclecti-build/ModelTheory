/* eslint-disable no-restricted-globals */
let stopFlag = false;

function v(name) {
  return { type: "var", name };
}
function E(a, b) {
  return { type: "E", a, b };
}
function P(a) {
  return { type: "P", a };
}
function Eq(a, b) {
  return { type: "eq", a, b };
}
function Not(x) {
  return { type: "not", x };
}
function And(...xs) {
  return { type: "and", xs };
}
function Or(...xs) {
  return { type: "or", xs };
}
function Implies(a, b) {
  return { type: "implies", a, b };
}
function Iff(a, b) {
  return { type: "iff", a, b };
}
function ForAll(vname, body) {
  return { type: "forall", v: vname, body };
}
function Exists(vname, body) {
  return { type: "exists", v: vname, body };
}

function evalFormula(node, env, st) {
  switch (node.type) {
    case "E": {
      const i = env[node.a.name];
      const j = env[node.b.name];
      return st.edge(i, j);
    }
    case "P": {
      const i = env[node.a.name];
      return st.inP(i);
    }
    case "eq": {
      const i = env[node.a.name];
      const j = env[node.b.name];
      return i === j;
    }
    case "not":
      return !evalFormula(node.x, env, st);
    case "and": {
      for (let k = 0; k < node.xs.length; k++) {
        if (!evalFormula(node.xs[k], env, st)) return false;
      }
      return true;
    }
    case "or": {
      for (let k = 0; k < node.xs.length; k++) {
        if (evalFormula(node.xs[k], env, st)) return true;
      }
      return false;
    }
    case "implies":
      return !evalFormula(node.a, env, st) || evalFormula(node.b, env, st);
    case "iff": {
      const a = evalFormula(node.a, env, st);
      const b = evalFormula(node.b, env, st);
      return a === b;
    }
    case "forall": {
      const old = env[node.v];
      for (let i = 0; i < st.n; i++) {
        env[node.v] = i;
        if (!evalFormula(node.body, env, st)) {
          if (old === undefined) delete env[node.v];
          else env[node.v] = old;
          return false;
        }
      }
      if (old === undefined) delete env[node.v];
      else env[node.v] = old;
      return true;
    }
    case "exists": {
      const old = env[node.v];
      for (let i = 0; i < st.n; i++) {
        env[node.v] = i;
        if (evalFormula(node.body, env, st)) {
          if (old === undefined) delete env[node.v];
          else env[node.v] = old;
          return true;
        }
      }
      if (old === undefined) delete env[node.v];
      else env[node.v] = old;
      return false;
    }
    default:
      return false;
  }
}

function popcount32(x) {
  x >>>= 0;
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

function makeRng(seed) {
  let s = seed >>> 0;
  if (s === 0) s = 0x12345678;
  return function next() {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s >>>= 0;
    s ^= s << 5;
    s >>>= 0;
    return s >>> 0;
  };
}

function mask(bits) {
  return bits >= 31 ? 0xffffffff : (1 << bits) - 1;
}

function makeStruct(n, adjMask, pMask) {
  const nn = n * n;
  const adjLimit = nn >= 31 ? 0xffffffff : (1 << nn) - 1;
  const pLimit = mask(n);
  const adj = adjMask & adjLimit;
  const pm = pMask & pLimit;
  return {
    n,
    adjMask: adj >>> 0,
    pMask: pm >>> 0,
    edge(i, j) {
      const bit = i * n + j;
      return ((adj >>> bit) & 1) === 1;
    },
    inP(i) {
      return ((pm >>> i) & 1) === 1;
    },
  };
}

const SENTENCES = [
  {
    id: "outgoing",
    name: "Everyone has an outgoing edge",
    hint: "∀x ∃y E(x,y)",
    ast: ForAll("x", Exists("y", E(v("x"), v("y")))),
  },
  {
    id: "sink",
    name: "There is a sink",
    hint: "∃x ∀y ¬E(x,y)",
    ast: Exists("x", ForAll("y", Not(E(v("x"), v("y"))))),
  },
  {
    id: "symmetric",
    name: "E is symmetric",
    hint: "∀x∀y (E(x,y) → E(y,x))",
    ast: ForAll("x", ForAll("y", Implies(E(v("x"), v("y")), E(v("y"), v("x"))))),
  },
  {
    id: "transitive",
    name: "E is transitive",
    hint: "∀x∀y∀z ((E(x,y) ∧ E(y,z)) → E(x,z))",
    ast: ForAll(
      "x",
      ForAll(
        "y",
        ForAll("z", Implies(And(E(v("x"), v("y")), E(v("y"), v("z"))), E(v("x"), v("z"))))
      )
    ),
  },
  {
    id: "no2cycle",
    name: "No two cycle",
    hint: "∀x∀y (x≠y → ¬(E(x,y) ∧ E(y,x)))",
    ast: ForAll(
      "x",
      ForAll(
        "y",
        Implies(Not(Eq(v("x"), v("y"))), Not(And(E(v("x"), v("y")), E(v("y"), v("x")))))
      )
    ),
  },
  {
    id: "p-nonempty",
    name: "P is nonempty",
    hint: "∃x P(x)",
    ast: Exists("x", P(v("x"))),
  },
  {
    id: "p-closed-in",
    name: "P is closed under incoming edges",
    hint: "∀x∀y ((P(y) ∧ E(x,y)) → P(x))",
    ast: ForAll("x", ForAll("y", Implies(And(P(v("y")), E(v("x"), v("y"))), P(v("x"))))),
  },
  {
    id: "reachP",
    name: "Everyone points to P",
    hint: "∀x ∃y (E(x,y) ∧ P(y))",
    ast: ForAll("x", Exists("y", And(E(v("x"), v("y")), P(v("y"))))),
  },
  {
    id: "uniqueP",
    name: "Exactly one element is in P",
    hint: "∃x (P(x) ∧ ∀y (P(y) → y=x))",
    ast: Exists(
      "x",
      And(P(v("x")), ForAll("y", Implies(P(v("y")), Eq(v("y"), v("x")))))
    ),
  },
  {
    id: "noLoops",
    name: "No self loops",
    hint: "∀x ¬E(x,x)",
    ast: ForAll("x", Not(E(v("x"), v("x")))),
  },
  {
    id: "functional",
    name: "Each node has exactly one outgoing edge",
    hint: "∀x ∃y (E(x,y) ∧ ∀z (E(x,z) → z=y))",
    ast: ForAll(
      "x",
      Exists(
        "y",
        And(
          E(v("x"), v("y")),
          ForAll("z", Implies(E(v("x"), v("z")), Eq(v("z"), v("y"))))
        )
      )
    ),
  },
  {
    id: "p-fixed",
    name: "P is exactly the fixed points of E",
    hint: "∀x (P(x) ↔ E(x,x))",
    ast: ForAll("x", Iff(P(v("x")), E(v("x"), v("x")))),
  },
];

function findSentence(id) {
  for (let i = 0; i < SENTENCES.length; i++) {
    if (SENTENCES[i].id === id) return SENTENCES[i];
  }
  return SENTENCES[0];
}

function maybePostProgress(state) {
  const now = performance.now();
  if (now - state.lastPost < 80) return;
  state.lastPost = now;
  postMessage({
    type: "progress",
    n: state.n,
    mode: state.mode,
    tried: state.tried,
    total: state.total ?? null,
  });
}

async function hunt(params) {
  const sentence = findSentence(params.sentenceId);
  const goal = params.goal === "satisfy" ? "satisfy" : "refute";
  const maxN = Math.max(1, Math.min(5, params.maxN | 0));
  const exhaustiveMaxN = Math.max(1, Math.min(4, params.exhaustiveMaxN | 0));
  const rng = makeRng(params.seed >>> 0);
  const randomSamplesPerN = Math.max(1000, Math.min(500000, params.randomSamplesPerN | 0));

  postMessage({
    type: "start",
    sentenceId: sentence.id,
    sentenceName: sentence.name,
    sentenceHint: sentence.hint,
    goal,
    maxN,
  });

  for (let n = 1; n <= maxN; n++) {
    if (stopFlag) return;
    const nn = n * n;
    const env = Object.create(null);

    if (n <= exhaustiveMaxN) {
      const adjTotal = 1 << nn;
      const pTotal = 1 << n;
      const total = adjTotal * pTotal;
      const state = { n, mode: "exhaustive", tried: 0, total, lastPost: -1 };

      for (let adj = 0; adj < adjTotal; adj++) {
        for (let pm = 0; pm < pTotal; pm++) {
          if (stopFlag) return;
          const st = makeStruct(n, adj, pm);
          const sat = evalFormula(sentence.ast, env, st);
          const ok = goal === "satisfy" ? sat : !sat;
          state.tried++;
          if ((state.tried & 4095) === 0) maybePostProgress(state);
          if (ok) {
            postMessage({
              type: "found",
              n,
              adjMask: st.adjMask,
              pMask: st.pMask,
              sat,
              sentenceId: sentence.id,
              mode: "exhaustive",
              tried: state.tried,
              edges: popcount32(st.adjMask),
              pCount: popcount32(st.pMask),
            });
            return;
          }
        }
      }
      postMessage({ type: "none", n, mode: "exhaustive", tried: state.tried });
    } else {
      const adjBits = nn;
      const adjLimit = mask(adjBits);
      const pLimit = mask(n);
      const state = { n, mode: "random", tried: 0, total: randomSamplesPerN, lastPost: -1 };

      for (let t = 0; t < randomSamplesPerN; t++) {
        if (stopFlag) return;
        const adj = (rng() & adjLimit) >>> 0;
        const pm = (rng() & pLimit) >>> 0;
        const st = makeStruct(n, adj, pm);
        const sat = evalFormula(sentence.ast, env, st);
        const ok = goal === "satisfy" ? sat : !sat;
        state.tried++;
        if ((state.tried & 8191) === 0) maybePostProgress(state);
        if (ok) {
          postMessage({
            type: "found",
            n,
            adjMask: st.adjMask,
            pMask: st.pMask,
            sat,
            sentenceId: sentence.id,
            mode: "random",
            tried: state.tried,
            edges: popcount32(st.adjMask),
            pCount: popcount32(st.pMask),
          });
          return;
        }
      }
      postMessage({ type: "none", n, mode: "random", tried: state.tried });
    }
  }

  postMessage({ type: "done", found: false });
}

self.onmessage = (ev) => {
  const msg = ev.data || {};
  if (msg.cmd === "stop") {
    stopFlag = true;
    postMessage({ type: "stopped" });
    return;
  }
  if (msg.cmd === "start") {
    stopFlag = false;
    hunt(msg.params).catch((err) => {
      postMessage({ type: "error", message: String(err && err.message ? err.message : err) });
    });
  }
};
