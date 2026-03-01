const $ = (sel) => {
  const el = document.querySelector(sel);
  if (!el) throw new Error(`Missing element: ${sel}`);
  return el;
};

const nInput = $("#n");
const nValue = $("#nValue");
const pToggles = $("#pToggles");
const matrix = $("#matrix");
const sentencesEl = $("#sentences");
const sentenceRowTpl = $("#sentenceRow");

const btnClear = $("#clear");
const btnRandomize = $("#randomize");
const btnShuffle = $("#shuffle");

const btnMakeReflexive = $("#makeReflexive");
const btnClearDiagonal = $("#clearDiagonal");
const btnTranspose = $("#transpose");
const btnComplement = $("#complement");

const DEFAULT_NAMES = ["a", "b", "c", "d", "e", "f", "g"];

/** @type {{n:number, names:string[], P:boolean[], R:boolean[][]}} */
const state = {
  n: clampInt(parseInt(nInput.value, 10), 1, 7),
  names: DEFAULT_NAMES.slice(0, clampInt(parseInt(nInput.value, 10), 1, 7)),
  P: [],
  R: [],
};

/** @type {{p:Set<number>, r:Set<string>}} */
let activeHighlights = { p: new Set(), r: new Set() };

initState();
renderAll();

nInput.addEventListener("input", () => {
  const nextN = clampInt(parseInt(nInput.value, 10), 1, 7);
  setN(nextN);
});

btnClear.addEventListener("click", () => {
  for (let i = 0; i < state.n; i++) state.P[i] = false;
  for (let i = 0; i < state.n; i++) for (let j = 0; j < state.n; j++) state.R[i][j] = false;
  renderAll();
});

btnRandomize.addEventListener("click", () => {
  const pProb = 0.45;
  const rProb = 0.22;
  for (let i = 0; i < state.n; i++) state.P[i] = Math.random() < pProb;
  for (let i = 0; i < state.n; i++) {
    for (let j = 0; j < state.n; j++) {
      state.R[i][j] = Math.random() < rProb;
    }
  }
  renderAll();
});

btnShuffle.addEventListener("click", () => {
  state.names = shuffle(state.names.slice());
  renderAll();
});

btnMakeReflexive.addEventListener("click", () => {
  for (let i = 0; i < state.n; i++) state.R[i][i] = true;
  renderAll();
});

btnClearDiagonal.addEventListener("click", () => {
  for (let i = 0; i < state.n; i++) state.R[i][i] = false;
  renderAll();
});

btnTranspose.addEventListener("click", () => {
  const n = state.n;
  const next = makeMatrix(n, false);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) next[i][j] = state.R[j][i];
  state.R = next;
  renderAll();
});

btnComplement.addEventListener("click", () => {
  const n = state.n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) state.R[i][j] = !state.R[i][j];
  renderAll();
});

function initState() {
  const n = state.n;
  state.P = Array.from({ length: n }, () => false);
  state.R = makeMatrix(n, false);
}

function setN(nextN) {
  nextN = clampInt(nextN, 1, 7);
  if (nextN === state.n) {
    renderAll();
    return;
  }

  const oldN = state.n;
  const oldP = state.P.slice();
  const oldR = state.R.map((row) => row.slice());
  const oldNames = state.names.slice();

  state.n = nextN;
  state.names = DEFAULT_NAMES.slice(0, nextN);
  for (let i = 0; i < Math.min(oldNames.length, nextN); i++) state.names[i] = oldNames[i];

  state.P = Array.from({ length: nextN }, (_, i) => oldP[i] ?? false);
  state.R = makeMatrix(nextN, false);
  for (let i = 0; i < Math.min(oldN, nextN); i++) {
    for (let j = 0; j < Math.min(oldN, nextN); j++) {
      state.R[i][j] = oldR[i]?.[j] ?? false;
    }
  }

  renderAll();
}

function renderAll() {
  nValue.textContent = String(state.n);
  renderPredicate();
  renderMatrix();
  renderSentences();
  applyHighlights(activeHighlights);
}

function renderPredicate() {
  pToggles.innerHTML = "";
  for (let i = 0; i < state.n; i++) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `pill${state.P[i] ? " on" : ""}`;
    btn.dataset.idx = String(i);
    btn.setAttribute("aria-pressed", state.P[i] ? "true" : "false");
    btn.innerHTML = `<span class="node" aria-hidden="true"></span><span class="text">${escapeHtml(
      state.names[i]
    )}</span>`;
    btn.addEventListener("click", () => {
      state.P[i] = !state.P[i];
      renderAll();
    });
    pToggles.appendChild(btn);
  }
}

function renderMatrix() {
  const n = state.n;
  matrix.innerHTML = "";
  matrix.style.gridTemplateColumns = `repeat(${n + 1}, 42px)`;

  // Corner
  matrix.appendChild(makeHead(""));

  // Column headers
  for (let j = 0; j < n; j++) matrix.appendChild(makeHead(state.names[j]));

  for (let i = 0; i < n; i++) {
    matrix.appendChild(makeHead(state.names[i]));
    for (let j = 0; j < n; j++) {
      const cell = document.createElement("div");
      cell.className = `mCell${state.R[i][j] ? " on" : ""}`;
      cell.dataset.x = String(i);
      cell.dataset.y = String(j);
      cell.setAttribute("role", "button");
      cell.setAttribute("tabindex", "0");
      cell.setAttribute("aria-label", `R(${state.names[i]},${state.names[j]})`);
      cell.setAttribute("aria-pressed", state.R[i][j] ? "true" : "false");
      cell.textContent = state.R[i][j] ? "1" : "";
      cell.addEventListener("click", () => {
        state.R[i][j] = !state.R[i][j];
        renderAll();
      });
      cell.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          state.R[i][j] = !state.R[i][j];
          renderAll();
        }
      });
      matrix.appendChild(cell);
    }
  }
}

function makeHead(text) {
  const el = document.createElement("div");
  el.className = "mHead mono";
  el.textContent = text;
  return el;
}

function renderSentences() {
  sentencesEl.innerHTML = "";
  clearHighlights();

  const results = SENTENCES.map((s) => evaluateSentence(s));

  for (let idx = 0; idx < results.length; idx++) {
    const res = results[idx];
    const row = sentenceRowTpl.content.firstElementChild.cloneNode(true);

    const nameEl = row.querySelector(".name");
    const formulaEl = row.querySelector(".formula");
    const explainEl = row.querySelector(".explain");
    const badgeEl = row.querySelector(".badge");

    nameEl.textContent = res.title;
    formulaEl.textContent = res.formula;
    explainEl.textContent = res.explain;

    badgeEl.textContent = res.truth ? "TRUE" : "FALSE";
    badgeEl.classList.toggle("good", res.truth);
    badgeEl.classList.toggle("bad", !res.truth);

    row.addEventListener("mouseenter", () => {
      activeHighlights = res.highlights;
      applyHighlights(activeHighlights);
    });
    row.addEventListener("mouseleave", () => {
      activeHighlights = { p: new Set(), r: new Set() };
      applyHighlights(activeHighlights);
    });
    row.addEventListener("focusin", () => {
      activeHighlights = res.highlights;
      applyHighlights(activeHighlights);
    });
    row.addEventListener("focusout", () => {
      activeHighlights = { p: new Set(), r: new Set() };
      applyHighlights(activeHighlights);
    });

    sentencesEl.appendChild(row);
  }
}

function clearHighlights() {
  activeHighlights = { p: new Set(), r: new Set() };
}

function applyHighlights(hl) {
  for (const el of pToggles.querySelectorAll(".pill")) {
    const idx = parseInt(el.dataset.idx || "-1", 10);
    el.classList.toggle("hl", hl.p.has(idx));
  }
  for (const el of matrix.querySelectorAll(".mCell")) {
    const x = el.dataset.x;
    const y = el.dataset.y;
    const key = x && y ? `${x},${y}` : "";
    el.classList.toggle("hl", key ? hl.r.has(key) : false);
  }
}

function evaluateSentence(s) {
  const n = state.n;
  const names = state.names;
  const P = state.P;
  const R = state.R;

  /** @type {{p:Set<number>, r:Set<string>}} */
  const highlights = { p: new Set(), r: new Set() };

  const nameOf = (i) => names[i] ?? `#${i}`;
  const pairKey = (x, y) => `${x},${y}`;

  const pick = () => {
    const out = s.eval({ n, P, R });
    if (out.witness?.p) for (const i of out.witness.p) highlights.p.add(i);
    if (out.witness?.r) for (const [x, y] of out.witness.r) highlights.r.add(pairKey(x, y));

    const explain = out.explain
      .replaceAll("{n}", String(n))
      .replaceAll("{names}", names.join(", "))
      .replaceAll(/\{x:(\d+)\}/g, (_, d) => nameOf(parseInt(d, 10)))
      .replaceAll(/\{y:(\d+)\}/g, (_, d) => nameOf(parseInt(d, 10)))
      .replaceAll(/\{z:(\d+)\}/g, (_, d) => nameOf(parseInt(d, 10)));

    return {
      title: s.title,
      formula: s.formula,
      truth: out.truth,
      explain,
      highlights,
    };
  };

  return pick();
}

const SENTENCES = [
  {
    title: "P is nonempty",
    formula: "∃x P(x)",
    eval: ({ n, P }) => {
      for (let x = 0; x < n; x++) {
        if (P[x]) return { truth: true, explain: "Witness: x = {x:" + x + "}.", witness: { p: [x] } };
      }
      return { truth: false, explain: "No witness. P is empty.", witness: { p: [] } };
    },
  },
  {
    title: "P is everything",
    formula: "∀x P(x)",
    eval: ({ n, P }) => {
      for (let x = 0; x < n; x++) {
        if (!P[x]) return { truth: false, explain: "Counterexample: x = {x:" + x + "} is not in P.", witness: { p: [x] } };
      }
      return { truth: true, explain: "Every element is in P.", witness: { p: Array.from({ length: n }, (_, i) => i) } };
    },
  },
  {
    title: "R has a loop",
    formula: "∃x R(x,x)",
    eval: ({ n, R }) => {
      for (let x = 0; x < n; x++) {
        if (R[x][x]) return { truth: true, explain: "Witness: x = {x:" + x + "} with R(x,x).", witness: { r: [[x, x]] } };
      }
      return { truth: false, explain: "No witness. All diagonal cells are off.", witness: { r: [] } };
    },
  },
  {
    title: "R is irreflexive",
    formula: "∀x ¬R(x,x)",
    eval: ({ n, R }) => {
      for (let x = 0; x < n; x++) {
        if (R[x][x]) return { truth: false, explain: "Counterexample: x = {x:" + x + "} has R(x,x).", witness: { r: [[x, x]] } };
      }
      return { truth: true, explain: "All loops are absent.", witness: { r: [] } };
    },
  },
  {
    title: "R is symmetric",
    formula: "∀x∀y (R(x,y) → R(y,x))",
    eval: ({ n, R }) => {
      for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
          if (R[x][y] && !R[y][x]) {
            return {
              truth: false,
              explain: "Counterexample: R({x:" + x + "},{y:" + y + "}) holds but R({y:" + y + "},{x:" + x + "}) does not.",
              witness: { r: [[x, y], [y, x]] },
            };
          }
        }
      }
      return { truth: true, explain: "Every edge is mirrored.", witness: { r: [] } };
    },
  },
  {
    title: "R is transitive",
    formula: "∀x∀y∀z ((R(x,y) ∧ R(y,z)) → R(x,z))",
    eval: ({ n, R }) => {
      for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
          if (!R[x][y]) continue;
          for (let z = 0; z < n; z++) {
            if (R[y][z] && !R[x][z]) {
              return {
                truth: false,
                explain:
                  "Counterexample: R({x:" +
                  x +
                  "},{y:" +
                  y +
                  "}) and R({y:" +
                  y +
                  "},{z:" +
                  z +
                  "}) hold, but R({x:" +
                  x +
                  "},{z:" +
                  z +
                  "}) does not.",
                witness: { r: [[x, y], [y, z], [x, z]] },
              };
            }
          }
        }
      }
      return { truth: true, explain: "No transitivity breaks were found.", witness: { r: [] } };
    },
  },
  {
    title: "Every P has a P-successor",
    formula: "∀x (P(x) → ∃y (P(y) ∧ R(x,y)))",
    eval: ({ n, P, R }) => {
      for (let x = 0; x < n; x++) {
        if (!P[x]) continue;
        let ok = false;
        for (let y = 0; y < n; y++) {
          if (P[y] && R[x][y]) {
            ok = true;
            break;
          }
        }
        if (!ok) {
          return {
            truth: false,
            explain: "Counterexample: x = {x:" + x + "} is in P, but it has no y in P with R(x,y).",
            witness: { p: [x] },
          };
        }
      }
      // pick a witness pair for flavor if possible
      for (let x = 0; x < n; x++) {
        if (!P[x]) continue;
        for (let y = 0; y < n; y++) {
          if (P[y] && R[x][y]) {
            return {
              truth: true,
              explain: "Checked all x in P. Example: x = {x:" + x + "}, y = {y:" + y + "}.",
              witness: { p: [x, y], r: [[x, y]] },
            };
          }
        }
      }
      return { truth: true, explain: "Vacuously true. P is empty.", witness: { p: [] } };
    },
  },
  {
    title: "There is a P sink",
    formula: "∃x (P(x) ∧ ∀y ¬R(x,y))",
    eval: ({ n, P, R }) => {
      for (let x = 0; x < n; x++) {
        if (!P[x]) continue;
        let hasOut = false;
        for (let y = 0; y < n; y++) {
          if (R[x][y]) {
            hasOut = true;
            break;
          }
        }
        if (!hasOut) {
          return {
            truth: true,
            explain: "Witness: x = {x:" + x + "} is in P and has no outgoing R edges.",
            witness: { p: [x] },
          };
        }
      }
      if (n === 0) return { truth: false, explain: "Empty domain.", witness: { p: [] } };
      return { truth: false, explain: "No witness. Every P element has at least one outgoing edge, or P is empty.", witness: { p: [] } };
    },
  },
  {
    title: "There are two distinct elements",
    formula: "∃x∃y (x ≠ y)",
    eval: ({ n }) => {
      if (n >= 2) return { truth: true, explain: "Witness: x = {x:0}, y = {y:1}.", witness: { p: [0, 1] } };
      return { truth: false, explain: "False when the domain has size 1.", witness: { p: [0] } };
    },
  },
  {
    title: "R is total",
    formula: "∀x∀y R(x,y)",
    eval: ({ n, R }) => {
      for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
          if (!R[x][y]) {
            return {
              truth: false,
              explain: "Counterexample: R({x:" + x + "},{y:" + y + "}) is off.",
              witness: { r: [[x, y]] },
            };
          }
        }
      }
      return { truth: true, explain: "All matrix cells are on.", witness: { r: [] } };
    },
  },
  {
    title: "There is a 3-cycle",
    formula: "∃x∃y∃z (x≠y ∧ y≠z ∧ x≠z ∧ R(x,y) ∧ R(y,z) ∧ R(z,x))",
    eval: ({ n, R }) => {
      for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
          if (y === x) continue;
          if (!R[x][y]) continue;
          for (let z = 0; z < n; z++) {
            if (z === x || z === y) continue;
            if (R[y][z] && R[z][x]) {
              return {
                truth: true,
                explain: "Witness: x = {x:" + x + "}, y = {y:" + y + "}, z = {z:" + z + "}.",
                witness: { r: [[x, y], [y, z], [z, x]] },
              };
            }
          }
        }
      }
      return { truth: false, explain: "No witness. Try turning on three edges that form a directed cycle.", witness: { r: [] } };
    },
  },
];

function clampInt(x, a, b) {
  if (!Number.isFinite(x)) return a;
  return Math.max(a, Math.min(b, Math.trunc(x)));
}

function makeMatrix(n, value) {
  return Array.from({ length: n }, () => Array.from({ length: n }, () => value));
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

