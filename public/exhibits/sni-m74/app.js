const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function clamp(x, a, b) {
  return Math.max(a, Math.min(b, x));
}

function randInt(a, b) {
  return Math.floor(a + Math.random() * (b - a + 1));
}

function pick(arr) {
  return arr[randInt(0, arr.length - 1)];
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function choose(p = 0.5) {
  return Math.random() < p;
}

function makeStructure(n, pP = 0.45, pQ = 0.45, pR = 0.22) {
  const P = Array.from({ length: n }, () => choose(pP));
  const Q = Array.from({ length: n }, () => choose(pQ));
  const R = Array.from({ length: n }, () => Array.from({ length: n }, () => choose(pR)));
  for (let i = 0; i < n; i++) R[i][i] = false;
  return { n, P, Q, R };
}

function permuteStructure(S, perm) {
  const n = S.n;
  const inv = Array(n).fill(0);
  for (let i = 0; i < n; i++) inv[perm[i]] = i;

  const P = Array(n).fill(false);
  const Q = Array(n).fill(false);
  const R = Array.from({ length: n }, () => Array(n).fill(false));

  for (let i = 0; i < n; i++) {
    const pre = inv[i];
    P[i] = S.P[pre];
    Q[i] = S.Q[pre];
  }

  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) {
      const preA = inv[a];
      const preB = inv[b];
      R[a][b] = S.R[preA][preB];
    }
  }

  return { n, P, Q, R };
}

function deepCopy(S) {
  return {
    n: S.n,
    P: S.P.slice(),
    Q: S.Q.slice(),
    R: S.R.map((row) => row.slice()),
  };
}

function flipOneFact(S) {
  const T = deepCopy(S);
  const n = T.n;
  const kind = pick(["P", "Q", "R"]);
  if (kind === "P") {
    const x = randInt(0, n - 1);
    T.P[x] = !T.P[x];
    return { T, clue: { kind: "P", x } };
  }
  if (kind === "Q") {
    const x = randInt(0, n - 1);
    T.Q[x] = !T.Q[x];
    return { T, clue: { kind: "Q", x } };
  }
  let a = randInt(0, n - 1);
  let b = randInt(0, n - 1);
  if (n > 1) {
    let guard = 0;
    while (a === b && guard++ < 20) b = randInt(0, n - 1);
  }
  T.R[a][b] = !T.R[a][b];
  return { T, clue: { kind: "R", a, b } };
}

function isPartialIsomorphism(A, B, pairs) {
  // pairs: [{a, b}]
  const usedA = new Map();
  const usedB = new Map();
  for (const p of pairs) {
    if (usedA.has(p.a) && usedA.get(p.a) !== p.b) return { ok: false, why: "Not a function on A." };
    if (usedB.has(p.b) && usedB.get(p.b) !== p.a) return { ok: false, why: "Not injective into B." };
    usedA.set(p.a, p.b);
    usedB.set(p.b, p.a);
    if (A.P[p.a] !== B.P[p.b]) return { ok: false, why: `P differs on (${p.a}↔${p.b}).` };
    if (A.Q[p.a] !== B.Q[p.b]) return { ok: false, why: `Q differs on (${p.a}↔${p.b}).` };
  }

  // relation preservation on already paired elements
  for (const p1 of pairs) {
    for (const p2 of pairs) {
      const ra = A.R[p1.a][p2.a];
      const rb = B.R[p1.b][p2.b];
      if (ra !== rb) {
        return {
          ok: false,
          why: `R differs on (${p1.a},${p2.a}) vs (${p1.b},${p2.b}).`,
        };
      }
    }
  }
  return { ok: true, why: "" };
}

function duplicatorReply(A, B, pairs, side, picked) {
  // side: "A" means spoiler picked in A, so reply is in B
  const n = A.n;
  const usedA = new Set(pairs.map((p) => p.a));
  const usedB = new Set(pairs.map((p) => p.b));

  const targetPredP = side === "A" ? A.P[picked] : B.P[picked];
  const targetPredQ = side === "A" ? A.Q[picked] : B.Q[picked];

  const candidates = [];
  for (let y = 0; y < n; y++) {
    if ((side === "A" && usedB.has(y)) || (side === "B" && usedA.has(y))) continue;
    const predP = side === "A" ? B.P[y] : A.P[y];
    const predQ = side === "A" ? B.Q[y] : A.Q[y];
    if (predP !== targetPredP) continue;
    if (predQ !== targetPredQ) continue;
    candidates.push(y);
  }
  const pool = candidates.length ? candidates : Array.from({ length: n }, (_, i) => i).filter((y) => (side === "A" ? !usedB.has(y) : !usedA.has(y)));
  if (!pool.length) return 0;

  // Score by how well it matches R links to already paired elements
  let best = pool[0];
  let bestScore = -1e9;
  for (const y of pool) {
    let score = 0;
    for (const p of pairs) {
      const a = p.a, b = p.b;
      if (side === "A") {
        // picked is in A, y is in B
        if (A.R[picked][a] === B.R[y][b]) score += 2;
        else score -= 3;
        if (A.R[a][picked] === B.R[b][y]) score += 2;
        else score -= 3;
      } else {
        // picked is in B, y is in A
        if (B.R[picked][b] === A.R[y][a]) score += 2;
        else score -= 3;
        if (B.R[b][picked] === A.R[a][y]) score += 2;
        else score -= 3;
      }
    }
    score += (choose(0.5) ? 0.15 : -0.15); // break ties
    if (score > bestScore) {
      bestScore = score;
      best = y;
    }
  }
  return best;
}

function renderDeck(host, S, label, state) {
  host.innerHTML = "";
  for (let i = 0; i < S.n; i++) {
    const btn = document.createElement("button");
    btn.className = "elt";
    btn.type = "button";
    btn.dataset.side = label;
    btn.dataset.idx = String(i);
    btn.setAttribute("aria-disabled", state.locked ? "true" : "false");

    const marks = [];
    if (S.P[i]) marks.push('<span class="mark p" title="In P"></span>');
    if (S.Q[i]) marks.push('<span class="mark q" title="In Q"></span>');
    btn.innerHTML = `<span>${label}${i}</span><span class="marks">${marks.join("")}</span>`;

    if (state.selected && state.selected.side === label && state.selected.idx === i) btn.classList.add("selected");
    if (state.mapped.has(label === "A" ? `A${i}` : `B${i}`)) btn.classList.add("mapped");

    host.appendChild(btn);
  }
}

function renderGrid(host, S, highlightPairs) {
  // highlightPairs: Set of "i,j" entries to highlight
  const n = S.n;
  host.style.gridTemplateColumns = `repeat(${n + 1}, minmax(0, 1fr))`;
  host.innerHTML = "";

  host.appendChild(document.createElement("div")); // corner
  for (let j = 0; j < n; j++) {
    const a = document.createElement("div");
    a.className = "axis top";
    a.textContent = String(j);
    host.appendChild(a);
  }

  for (let i = 0; i < n; i++) {
    const a = document.createElement("div");
    a.className = "axis left";
    a.textContent = String(i);
    host.appendChild(a);
    for (let j = 0; j < n; j++) {
      const c = document.createElement("div");
      c.className = "cell";
      if (i === j) c.classList.add("diag");
      if (S.R[i][j]) c.classList.add("on");
      if (highlightPairs && highlightPairs.has(`${i},${j}`)) c.classList.add("hi");
      host.appendChild(c);
    }
  }
}

function setStatus(kind, html) {
  const el = $("#status");
  el.classList.remove("ok", "bad", "warn");
  if (kind) el.classList.add(kind);
  el.innerHTML = html;
}

function addLog(html) {
  const host = $("#log");
  const item = document.createElement("div");
  item.className = "item";
  item.innerHTML = html;
  host.prepend(item);
}

function clearLog() {
  $("#log").innerHTML = "";
}

function fmtMove(r, side, a, b) {
  if (side === "A") return `Round ${r}: You picked <strong>A${a}</strong>, Duplicator replied <strong>B${b}</strong>.`;
  return `Round ${r}: You picked <strong>B${b}</strong>, Duplicator replied <strong>A${a}</strong>.`;
}

function main() {
  const size = $("#size");
  const rounds = $("#rounds");
  const bias = $("#bias");
  const sizeOut = $("#sizeOut");
  const roundsOut = $("#roundsOut");
  const biasOut = $("#biasOut");
  const newBtn = $("#newBtn");
  const revealBtn = $("#revealBtn");

  let A = null;
  let B = null;
  let clue = null;

  let rMax = Number(rounds.value);
  let rNow = 0;
  let pairs = []; // [{a,b}]
  let locked = false;
  let selected = null; // {side, idx}
  let mapped = new Set(); // "A3", "B2"
  let revealed = false;

  function syncOut() {
    sizeOut.textContent = String(size.value);
    roundsOut.textContent = String(rounds.value);
    biasOut.textContent = String(bias.value);
  }

  function computeHighlights() {
    // highlight relation checks between paired elements
    const hiA = new Set();
    const hiB = new Set();
    for (const p1 of pairs) {
      for (const p2 of pairs) {
        hiA.add(`${p1.a},${p2.a}`);
        hiB.add(`${p1.b},${p2.b}`);
      }
    }
    return { hiA, hiB };
  }

  function render() {
    const state = { locked, selected, mapped };
    renderDeck($("#deckA"), A, "A", state);
    renderDeck($("#deckB"), B, "B", state);
    const { hiA, hiB } = computeHighlights();
    renderGrid($("#gridA"), A, hiA);
    renderGrid($("#gridB"), B, hiB);
    $("#roundLine").textContent = locked
      ? "Game over."
      : `Round ${rNow + 1} of ${rMax}. Click an element in A or B.`;
  }

  function startGame() {
    syncOut();
    rMax = Number(rounds.value);
    rNow = 0;
    pairs = [];
    mapped = new Set();
    locked = false;
    selected = null;
    revealed = false;
    clearLog();

    const n = Number(size.value);
    const base = makeStructure(n, 0.44, 0.44, 0.22);
    const perm = shuffle(Array.from({ length: n }, (_, i) => i));
    A = base;
    B = permuteStructure(base, perm);

    const trick = Number(bias.value) / 100;
    if (choose(trick)) {
      const out = flipOneFact(B);
      B = out.T;
      clue = out.clue;
    } else {
      clue = null;
    }

    setStatus(
      "warn",
      `<strong>Your move.</strong> Try to break the match within ${rMax} rounds.`
    );
    render();
  }

  function endGame(kind, msg) {
    locked = true;
    selected = null;
    setStatus(kind, msg);
    render();
  }

  function applyMove(side, idx) {
    if (locked) return;
    if (rNow >= rMax) return;

    const n = A.n;
    idx = clamp(idx, 0, n - 1);
    selected = { side, idx };
    render();

    const picked = idx;
    const reply = duplicatorReply(A, B, pairs, side, picked);
    let a, b;
    if (side === "A") {
      a = picked;
      b = reply;
    } else {
      b = picked;
      a = reply;
    }

    pairs = pairs.concat([{ a, b }]);
    mapped.add(`A${a}`);
    mapped.add(`B${b}`);
    rNow++;
    addLog(fmtMove(rNow, side, a, b));

    const iso = isPartialIsomorphism(A, B, pairs);
    if (!iso.ok) {
      endGame(
        "ok",
        `<strong>You win.</strong> The map stopped being a partial isomorphism. ${escapeHtml(iso.why)}`
      );
      return;
    }

    if (rNow >= rMax) {
      endGame(
        "bad",
        `<strong>Duplicator holds.</strong> After ${rMax} rounds, everything still matches on the chosen elements.`
      );
      return;
    }

    selected = null;
    setStatus("warn", `<strong>Still matching.</strong> Round ${rNow + 1} next.`);
    render();
  }

  function escapeHtml(s) {
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  document.addEventListener("click", (e) => {
    const t = e.target instanceof Element ? e.target.closest(".elt") : null;
    if (!t) return;
    if (t.getAttribute("aria-disabled") === "true") return;
    const side = t.dataset.side;
    const idx = Number(t.dataset.idx);
    if (side !== "A" && side !== "B") return;
    if (!Number.isFinite(idx)) return;
    applyMove(side, idx);
  });

  newBtn.addEventListener("click", startGame);
  size.addEventListener("input", () => {
    syncOut();
    startGame();
  });
  rounds.addEventListener("input", () => {
    syncOut();
    startGame();
  });
  bias.addEventListener("input", () => {
    syncOut();
  });

  revealBtn.addEventListener("click", () => {
    if (locked) return;
    if (revealed) {
      setStatus("warn", "<strong>Clue already shown.</strong> Keep playing.");
      return;
    }
    if (!clue) {
      revealed = true;
      setStatus("warn", "<strong>No mismatch was planted.</strong> This one might really be isomorphic.");
      return;
    }
    revealed = true;
    if (clue.kind === "P" || clue.kind === "Q") {
      setStatus(
        "warn",
        `<strong>Clue.</strong> Look at ${clue.kind} on element B${clue.x}.`
      );
    } else {
      setStatus(
        "warn",
        `<strong>Clue.</strong> Look at R at (B${clue.a}, B${clue.b}).`
      );
    }
  });

  syncOut();
  startGame();
}

main();
