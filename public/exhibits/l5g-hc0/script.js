(() => {
  const NS = "http://www.w3.org/2000/svg";

  const $ = (id) => document.getElementById(id);
  const svg = $("svg");
  const edgesA = $("edgesA");
  const edgesB = $("edgesB");
  const nodesA = $("nodesA");
  const nodesB = $("nodesB");
  const mapLines = $("mapLines");
  const statusEl = $("status");
  const mappingEl = $("mapping");
  const modeEl = $("mode");

  const btnNewIso = $("newIso");
  const btnNewHard = $("newHard");
  const btnHint = $("hint");
  const btnClear = $("clear");

  const N = 7;
  const P = 0.34;

  let A = [];
  let B = [];
  let modeIso = true;
  let perm = [];
  let userMap = new Array(N).fill(null); // left i -> right j
  let selectedLeft = null;

  function rand01() {
    const c = globalThis.crypto;
    if (c && c.getRandomValues) {
      const u = new Uint32Array(1);
      c.getRandomValues(u);
      return u[0] / 2 ** 32;
    }
    return Math.random();
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand01() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function makeMatrix(n, fill = false) {
    return Array.from({ length: n }, () => Array(n).fill(fill));
  }

  function edgeCount(M) {
    let c = 0;
    for (let i = 0; i < M.length; i++) {
      for (let j = i + 1; j < M.length; j++) if (M[i][j]) c++;
    }
    return c;
  }

  function isConnected(M) {
    const n = M.length;
    const seen = new Array(n).fill(false);
    const q = [0];
    seen[0] = true;
    while (q.length) {
      const u = q.shift();
      for (let v = 0; v < n; v++) {
        if (u !== v && M[u][v] && !seen[v]) {
          seen[v] = true;
          q.push(v);
        }
      }
    }
    return seen.every(Boolean);
  }

  function randomGraph(n, p) {
    const maxEdges = (n * (n - 1)) / 2;
    for (let tries = 0; tries < 60; tries++) {
      const M = makeMatrix(n, false);
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (rand01() < p) {
            M[i][j] = true;
            M[j][i] = true;
          }
        }
      }
      const e = edgeCount(M);
      const notTooSparse = e >= n - 1;
      const notTooDense = e <= maxEdges - (n - 1);
      if (notTooSparse && notTooDense && isConnected(M)) return M;
    }
    return makeMatrix(n, false);
  }

  function permuteGraph(M, perm) {
    const n = M.length;
    const R = makeMatrix(n, false);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!M[i][j]) continue;
        const a = perm[i];
        const b = perm[j];
        R[a][b] = true;
        R[b][a] = true;
      }
    }
    return R;
  }

  function positions(side) {
    const cx = side === "A" ? 250 : 750;
    const cy = 335;
    const r = 195;
    const out = [];
    for (let i = 0; i < N; i++) {
      const t = -Math.PI / 2 + (i * 2 * Math.PI) / N;
      out.push({ x: cx + r * Math.cos(t), y: cy + r * Math.sin(t) });
    }
    return out;
  }

  function clearGroup(g) {
    while (g.firstChild) g.removeChild(g.firstChild);
  }

  function el(name, attrs = {}) {
    const e = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    return e;
  }

  function labelA(i) {
    return `A${i + 1}`;
  }

  function labelB(i) {
    return `B${i + 1}`;
  }

  function renderEdges(M, group, pos) {
    clearGroup(group);
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        if (!M[i][j]) continue;
        group.appendChild(
          el("line", {
            x1: pos[i].x,
            y1: pos[i].y,
            x2: pos[j].x,
            y2: pos[j].y,
          })
        );
      }
    }
  }

  function onNodeActivate(side, idx) {
    if (side === "A") {
      selectedLeft = idx;
      updateUI();
      return;
    }
    if (selectedLeft === null) {
      setStatus("Pick a node in A first.", "warn");
      return;
    }
    // Enforce one-to-one on the right side
    const alreadyLeft = userMap.findIndex((v) => v === idx);
    if (alreadyLeft !== -1) userMap[alreadyLeft] = null;
    userMap[selectedLeft] = idx;
    selectedLeft = null;
    updateUI();
  }

  function renderNodes(side, group, pos) {
    clearGroup(group);
    for (let i = 0; i < N; i++) {
      const g = el("g", {
        transform: `translate(${pos[i].x} ${pos[i].y})`,
        "data-side": side,
        "data-idx": i,
        tabindex: "0",
        role: "button",
        "aria-label": side === "A" ? `Node ${labelA(i)}` : `Node ${labelB(i)}`,
        class: "nodeHot",
      });

      const circle = el("circle", { r: "18", cx: "0", cy: "0", class: "nodeCircle" });
      const text = el("text", { x: "0", y: "5", "text-anchor": "middle", class: "nodeText" });
      text.textContent = side === "A" ? String(i + 1) : String(i + 1);

      g.appendChild(circle);
      g.appendChild(text);

      g.addEventListener("click", () => onNodeActivate(side, i));
      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onNodeActivate(side, i);
        }
      });

      group.appendChild(g);
    }
  }

  function renderMapLines(posA, posB) {
    clearGroup(mapLines);
    const complete = userMap.every((v) => v !== null);
    const ok = complete ? isIsomorphism(userMap) : null;
    for (let i = 0; i < N; i++) {
      const j = userMap[i];
      if (j === null) continue;
      const s = posA[i];
      const t = posB[j];
      const dx = (t.x - s.x) * 0.46;
      const d = `M ${s.x} ${s.y} C ${s.x + dx} ${s.y}, ${t.x - dx} ${t.y}, ${t.x} ${t.y}`;
      const cls = complete ? (ok ? "good" : "bad") : "";
      mapLines.appendChild(el("path", { d, class: cls }));
    }
  }

  function isIsomorphism(map) {
    const seen = new Array(N).fill(false);
    for (let i = 0; i < N; i++) {
      const j = map[i];
      if (j === null || j < 0 || j >= N) return false;
      if (seen[j]) return false;
      seen[j] = true;
    }
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        if (A[i][j] !== B[map[i]][map[j]]) return false;
      }
    }
    return true;
  }

  function setStatus(msg, tone = "muted") {
    const color =
      tone === "ok" ? "var(--ok)" : tone === "bad" ? "var(--bad)" : tone === "warn" ? "var(--warn)" : "var(--text)";
    statusEl.style.color = color;
    statusEl.textContent = msg;
  }

  function updateNodeClasses() {
    const leftMapped = new Array(N).fill(false);
    const rightMappedBy = new Array(N).fill(-1);
    for (let i = 0; i < N; i++) {
      const j = userMap[i];
      if (j === null) continue;
      leftMapped[i] = true;
      rightMappedBy[j] = i;
    }

    for (const g of nodesA.querySelectorAll("g")) {
      const i = Number(g.getAttribute("data-idx"));
      g.classList.toggle("selected", i === selectedLeft);
      g.classList.toggle("mapped", leftMapped[i]);
      g.classList.toggle("conflict", false);
    }
    for (const g of nodesB.querySelectorAll("g")) {
      const j = Number(g.getAttribute("data-idx"));
      g.classList.toggle("selected", false);
      g.classList.toggle("mapped", rightMappedBy[j] !== -1);
      g.classList.toggle("conflict", false);
    }
  }

  function updateMappingList() {
    mappingEl.innerHTML = "";
    for (let i = 0; i < N; i++) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "mapRow";
      row.style.cursor = "pointer";
      row.style.borderColor = i === selectedLeft ? "rgba(140,242,255,.35)" : "rgba(255,255,255,.09)";
      row.style.background = i === selectedLeft ? "rgba(140,242,255,.08)" : "rgba(0,0,0,.10)";
      row.addEventListener("click", () => {
        selectedLeft = i;
        updateUI();
      });

      const left = document.createElement("div");
      left.innerHTML = `<strong>${labelA(i)}</strong>`;
      const right = document.createElement("div");
      const j = userMap[i];
      right.textContent = j === null ? "?" : labelB(j);
      right.style.color = j === null ? "var(--muted2)" : "rgba(255,255,255,.86)";

      row.appendChild(left);
      row.appendChild(right);
      mappingEl.appendChild(row);
    }
  }

  function updateStatusText() {
    const k = userMap.filter((v) => v !== null).length;
    const complete = k === N;
    if (!complete) {
      const extra = selectedLeft === null ? "Select a node in A." : `Now pick a node in B for ${labelA(selectedLeft)}.`;
      setStatus(`Mapped ${k} of ${N}. ${extra}`, selectedLeft === null ? "muted" : "warn");
      return;
    }
    const ok = isIsomorphism(userMap);
    if (ok) setStatus("Nice. Your mapping preserves edges. This is an isomorphism.", "ok");
    else setStatus("Not quite. Some edge does not match under your mapping.", "bad");
  }

  function updateModeText() {
    const a = edgeCount(A);
    const b = edgeCount(B);
    modeEl.textContent = modeIso
      ? `Mode: isomorphic puzzle. Edges: A has ${a}, B has ${b}.`
      : `Mode: maybe not isomorphic. Edges: A has ${a}, B has ${b}.`;
  }

  function updateUI() {
    const posA = positions("A");
    const posB = positions("B");
    renderMapLines(posA, posB);
    updateNodeClasses();
    updateMappingList();
    updateStatusText();
    updateModeText();
  }

  function newPuzzle(iso) {
    modeIso = iso;
    A = randomGraph(N, P);
    userMap = new Array(N).fill(null);
    selectedLeft = null;

    if (iso) {
      perm = shuffle(Array.from({ length: N }, (_, i) => i));
      B = permuteGraph(A, perm);
    } else {
      perm = shuffle(Array.from({ length: N }, (_, i) => i));
      B = randomGraph(N, P);
    }

    const posA = positions("A");
    const posB = positions("B");
    renderEdges(A, edgesA, posA);
    renderEdges(B, edgesB, posB);
    renderNodes("A", nodesA, posA);
    renderNodes("B", nodesB, posB);
    updateUI();
  }

  function doHint() {
    if (!modeIso) {
      setStatus("Hints only work in isomorphic mode.", "warn");
      return;
    }
    const unmapped = [];
    for (let i = 0; i < N; i++) if (userMap[i] === null) unmapped.push(i);
    if (unmapped.length === 0) {
      setStatus("All nodes are already mapped.", "muted");
      return;
    }
    // Prefer a hint that does not collide with an existing right node choice.
    let pick = unmapped[Math.floor(rand01() * unmapped.length)];
    let target = perm[pick];
    const takenBy = userMap.findIndex((v) => v === target);
    if (takenBy !== -1) userMap[takenBy] = null;
    userMap[pick] = target;
    selectedLeft = null;
    updateUI();
  }

  btnNewIso.addEventListener("click", () => newPuzzle(true));
  btnNewHard.addEventListener("click", () => newPuzzle(false));
  btnHint.addEventListener("click", doHint);
  btnClear.addEventListener("click", () => {
    userMap = new Array(N).fill(null);
    selectedLeft = null;
    updateUI();
  });

  newPuzzle(true);
})();
