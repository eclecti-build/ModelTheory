(() => {
  "use strict";

  const STORAGE_KEY = "mt:v0x-w8s";

  const $ = (id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing element: #${id}`);
    return el;
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmtPct = (v) => `${Math.round(v * 100)}%`;

  function nowMs() {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
  }

  function raf() {
    return new Promise((resolve) => requestAnimationFrame(resolve));
  }

  function tinyWait() {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  function makeAdj(n, fill = false) {
    const a = new Array(n);
    for (let i = 0; i < n; i++) {
      const row = new Array(n);
      row.fill(fill);
      a[i] = row;
    }
    return a;
  }

  function copyAdj(adj) {
    return adj.map((r) => r.slice());
  }

  function adjToRows(adj) {
    return adj.map((row) => row.map((b) => (b ? "1" : "0")).join(""));
  }

  function rowsToAdj(rows) {
    const n = rows.length;
    const adj = makeAdj(n, false);
    for (let i = 0; i < n; i++) {
      const s = String(rows[i] ?? "");
      for (let j = 0; j < n; j++) {
        adj[i][j] = s[j] === "1";
      }
    }
    return adj;
  }

  function withConstraints(adj, allowLoops, forceSym) {
    const n = adj.length;
    if (!allowLoops) {
      for (let i = 0; i < n; i++) adj[i][i] = false;
    }
    if (forceSym) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const v = !!(adj[i][j] || adj[j][i]);
          adj[i][j] = v;
          adj[j][i] = v;
        }
      }
    }
    return adj;
  }

  function randomizeAdj(n, p, allowLoops, forceSym) {
    const adj = makeAdj(n, false);
    if (forceSym) {
      for (let i = 0; i < n; i++) {
        for (let j = i; j < n; j++) {
          if (!allowLoops && i === j) {
            adj[i][j] = false;
            continue;
          }
          const v = Math.random() < p;
          adj[i][j] = v;
          adj[j][i] = v;
        }
      }
      return adj;
    }

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!allowLoops && i === j) continue;
        adj[i][j] = Math.random() < p;
      }
    }
    return adj;
  }

  function R(adj, x, y) {
    return !!adj[x]?.[y];
  }

  const SENTENCES = [
    {
      id: "Ax_Ey_Rxy",
      name: "Each x has an outgoing edge",
      pretty: "∀x ∃y R(x,y)",
      kind: "AxEy",
      body: (adj, x, y) => R(adj, x, y),
      witnessEdge: (x, y) => ({ from: x, to: y }),
    },
    {
      id: "Ax_Ey_xNeqY_and_Rxy",
      name: "Each x points to a different y",
      pretty: "∀x ∃y (x≠y ∧ R(x,y))",
      kind: "AxEy",
      body: (adj, x, y) => x !== y && R(adj, x, y),
      witnessEdge: (x, y) => ({ from: x, to: y }),
    },
    {
      id: "Ex_Ay_Rxy",
      name: "There is an x that points to all y",
      pretty: "∃x ∀y R(x,y)",
      kind: "ExAy",
      body: (adj, x, y) => R(adj, x, y),
      witnessEdge: (x, y) => ({ from: x, to: y }),
    },
    {
      id: "Ex_Ay_Ryx",
      name: "There is an x that every y points to",
      pretty: "∃x ∀y R(y,x)",
      kind: "ExAy_swap",
      body: (adj, x, y) => R(adj, y, x),
      witnessEdge: (x, y) => ({ from: y, to: x }),
    },
    {
      id: "Ax_not_Rxx",
      name: "No loops",
      pretty: "∀x ¬R(x,x)",
      kind: "Ax",
      body1: (adj, x) => !R(adj, x, x),
    },
    {
      id: "AxAy_Rxy_imp_Ryx",
      name: "Symmetry (as an implication)",
      pretty: "∀x ∀y (R(x,y) → R(y,x))",
      kind: "AxAy",
      body: (adj, x, y) => (!R(adj, x, y)) || R(adj, y, x),
      counterEdges: (x, y) => [
        { from: x, to: y },
        { from: y, to: x },
      ],
    },
    {
      id: "Ax_existsUniqueY_Rxy",
      name: "Exactly one outgoing per x",
      pretty: "∀x ∃!y R(x,y)",
      kind: "AxUniqueY",
      body: (adj, x, y) => R(adj, x, y),
      witnessEdge: (x, y) => ({ from: x, to: y }),
    },
    {
      id: "ExEy_Rxy",
      name: "The relation is not empty",
      pretty: "∃x ∃y R(x,y)",
      kind: "ExEy",
      body: (adj, x, y) => R(adj, x, y),
      witnessEdge: (x, y) => ({ from: x, to: y }),
    },
  ];

  const SENTENCE_BY_ID = new Map(SENTENCES.map((s) => [s.id, s]));

  function evaluateSentence(sentence, adj) {
    const n = adj.length;

    const ok = (extra = {}) => ({ ok: true, ...extra });
    const no = (extra = {}) => ({ ok: false, ...extra });

    if (sentence.kind === "Ax") {
      for (let x = 0; x < n; x++) {
        if (!sentence.body1(adj, x)) return no({ counterexample: { x } });
      }
      return ok({});
    }

    if (sentence.kind === "AxAy") {
      for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
          if (!sentence.body(adj, x, y)) return no({ counterexample: { x, y } });
        }
      }
      return ok({});
    }

    if (sentence.kind === "ExEy") {
      for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
          if (sentence.body(adj, x, y)) return ok({ witness: { x, y } });
        }
      }
      return no({});
    }

    if (sentence.kind === "AxEy") {
      const witnesses = new Array(n).fill(null);
      for (let x = 0; x < n; x++) {
        let found = null;
        for (let y = 0; y < n; y++) {
          if (sentence.body(adj, x, y)) {
            found = y;
            break;
          }
        }
        if (found === null) return no({ counterexample: { x } });
        witnesses[x] = found;
      }
      return ok({ witnesses });
    }

    if (sentence.kind === "ExAy" || sentence.kind === "ExAy_swap") {
      for (let x = 0; x < n; x++) {
        let all = true;
        for (let y = 0; y < n; y++) {
          if (!sentence.body(adj, x, y)) {
            all = false;
            break;
          }
        }
        if (all) return ok({ witness: { x } });
      }
      return no({});
    }

    if (sentence.kind === "AxUniqueY") {
      const witnesses = new Array(n).fill(null);
      for (let x = 0; x < n; x++) {
        let count = 0;
        let only = null;
        for (let y = 0; y < n; y++) {
          if (sentence.body(adj, x, y)) {
            count++;
            only = y;
            if (count > 1) break;
          }
        }
        if (count !== 1) return no({ counterexample: { x, count } });
        witnesses[x] = only;
      }
      return ok({ witnesses });
    }

    return no({ error: "Unknown sentence kind." });
  }

  function resultToText(sentence, res) {
    if (res.error) {
      return {
        headline: "Error",
        detail: String(res.error),
      };
    }

    if (res.ok) {
      if (sentence.kind === "AxEy" || sentence.kind === "AxUniqueY") {
        const pairs = res.witnesses
          .map((y, x) => `x=${x} → y=${y}`)
          .join("\n");
        return {
          headline: "True. Witnesses were found.",
          detail: pairs,
        };
      }

      if (sentence.kind === "ExEy") {
        return {
          headline: "True. A witness pair exists.",
          detail: `x=${res.witness.x}, y=${res.witness.y}`,
        };
      }

      if (sentence.kind === "ExAy" || sentence.kind === "ExAy_swap") {
        return {
          headline: "True. A witness x exists.",
          detail: `x=${res.witness.x}`,
        };
      }

      return {
        headline: "True.",
        detail: "No counterexample was found.",
      };
    }

    if (res.counterexample) {
      if (sentence.kind === "Ax") {
        return {
          headline: "False. Counterexample found.",
          detail: `x=${res.counterexample.x}`,
        };
      }
      if (sentence.kind === "AxAy") {
        return {
          headline: "False. Counterexample found.",
          detail: `x=${res.counterexample.x}, y=${res.counterexample.y}`,
        };
      }
      if (sentence.kind === "AxEy") {
        return {
          headline: "False. Some x has no witness y.",
          detail: `x=${res.counterexample.x}`,
        };
      }
      if (sentence.kind === "AxUniqueY") {
        return {
          headline: "False. Uniqueness fails for some x.",
          detail: `x=${res.counterexample.x}, number of y with R(x,y) is ${res.counterexample.count}`,
        };
      }
    }

    return {
      headline: "False.",
      detail: "No witness exists.",
    };
  }

  function collectHighlights(sentence, res, domainSize) {
    const edges = [];
    const nodes = [];
    if (!res || res.error) return { edges, nodes };

    if (res.ok) {
      if (res.witnesses && sentence.witnessEdge) {
        for (let x = 0; x < res.witnesses.length; x++) {
          const y = res.witnesses[x];
          if (y === null || y === undefined) continue;
          edges.push({ ...sentence.witnessEdge(x, y), style: "good" });
        }
      } else if (res.witness && sentence.kind === "ExEy" && sentence.witnessEdge) {
        edges.push({ ...sentence.witnessEdge(res.witness.x, res.witness.y), style: "good" });
      } else if (res.witness && (sentence.kind === "ExAy" || sentence.kind === "ExAy_swap")) {
        nodes.push({ i: res.witness.x, style: "good" });
        if (sentence.witnessEdge) {
          const n = Math.max(0, Number(domainSize) || 0);
          for (let y = 0; y < n; y++) {
            edges.push({ ...sentence.witnessEdge(res.witness.x, y), style: "good-faint" });
          }
        }
      }
      return { edges, nodes };
    }

    if (res.counterexample) {
      if (sentence.kind === "AxAy" && sentence.counterEdges) {
        const ce = res.counterexample;
        for (const e of sentence.counterEdges(ce.x, ce.y)) edges.push({ ...e, style: "bad" });
      } else if (sentence.kind === "AxEy") {
        nodes.push({ i: res.counterexample.x, style: "bad" });
      } else if (sentence.kind === "Ax") {
        nodes.push({ i: res.counterexample.x, style: "bad" });
      } else if (sentence.kind === "AxUniqueY") {
        nodes.push({ i: res.counterexample.x, style: "bad" });
      }
    }

    return { edges, nodes };
  }

  function evaluateTheory(theoryIds, adj) {
    const results = theoryIds.map((id) => {
      const s = SENTENCE_BY_ID.get(id);
      if (!s) return { id, ok: false, error: "Unknown sentence id." };
      const res = evaluateSentence(s, adj);
      return { id, ok: !!res.ok, res };
    });
    return {
      allOk: results.every((r) => r.ok),
      results,
    };
  }

  const ui = {
    canvas: $("view"),
    statusPill: $("statusPill"),
    stageNote: $("stageNote"),
    size: $("size"),
    sizeVal: $("sizeVal"),
    density: $("density"),
    densityVal: $("densityVal"),
    allowLoops: $("allowLoops"),
    forceSym: $("forceSym"),
    randomize: $("randomize"),
    clear: $("clear"),
    search: $("search"),
    searchNote: $("searchNote"),
    sentence: $("sentence"),
    formulaPreview: $("formulaPreview"),
    addToTheory: $("addToTheory"),
    setAsFocus: $("setAsFocus"),
    theoryList: $("theoryList"),
    theoryMeta: $("theoryMeta"),
    clearTheory: $("clearTheory"),
    result: $("result"),
    detail: $("detail"),
    matrixWrap: $("matrixWrap"),
    hint: $("hint"),
  };

  const state = {
    n: 7,
    p: 0.22,
    allowLoops: false,
    forceSym: false,
    adj: makeAdj(7, false),
    theory: [],
    selectedSentenceId: SENTENCES[0].id,
    focusSentenceId: SENTENCES[0].id,
    selectedNode: null,
    searching: false,
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      const n = clamp(Number(data.n ?? state.n), 2, 12);
      const p = clamp(Number(data.p ?? state.p), 0, 1);
      const allowLoops = !!data.allowLoops;
      const forceSym = !!data.forceSym;
      const rows = Array.isArray(data.rows) ? data.rows : null;
      const theory = Array.isArray(data.theory) ? data.theory.filter((id) => SENTENCE_BY_ID.has(id)) : [];
      const selectedSentenceId = SENTENCE_BY_ID.has(data.selectedSentenceId)
        ? data.selectedSentenceId
        : state.selectedSentenceId;
      const focusSentenceId = SENTENCE_BY_ID.has(data.focusSentenceId) ? data.focusSentenceId : selectedSentenceId;

      state.n = n;
      state.p = p;
      state.allowLoops = allowLoops;
      state.forceSym = forceSym;
      state.theory = theory;
      state.selectedSentenceId = selectedSentenceId;
      state.focusSentenceId = focusSentenceId;

      if (rows && rows.length === n) {
        state.adj = withConstraints(rowsToAdj(rows), allowLoops, forceSym);
      } else {
        state.adj = withConstraints(makeAdj(n, false), allowLoops, forceSym);
      }
    } catch {
      // ignore
    }
  }

  let saveTimer = null;
  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      try {
        const data = {
          n: state.n,
          p: state.p,
          allowLoops: state.allowLoops,
          forceSym: state.forceSym,
          rows: adjToRows(state.adj),
          theory: state.theory.slice(),
          selectedSentenceId: state.selectedSentenceId,
          focusSentenceId: state.focusSentenceId,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch {
        // ignore
      }
    }, 250);
  }

  function setStatus(text, mood = "neutral") {
    ui.statusPill.textContent = text;
    if (mood === "good") {
      ui.statusPill.style.borderColor = "rgba(111,241,194,.55)";
      ui.statusPill.style.color = "rgba(111,241,194,.90)";
      return;
    }
    if (mood === "bad") {
      ui.statusPill.style.borderColor = "rgba(255,111,145,.55)";
      ui.statusPill.style.color = "rgba(255,111,145,.90)";
      return;
    }
    ui.statusPill.style.borderColor = "rgba(255,255,255,.10)";
    ui.statusPill.style.color = "rgba(245,245,255,.65)";
  }

  function sentenceById(id) {
    return SENTENCE_BY_ID.get(id) ?? SENTENCES[0];
  }

  function renderSentencePicker() {
    ui.sentence.innerHTML = "";
    for (const s of SENTENCES) {
      const opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = s.pretty;
      ui.sentence.appendChild(opt);
    }
    ui.sentence.value = state.selectedSentenceId;
    ui.formulaPreview.textContent = `${sentenceById(state.selectedSentenceId).pretty}\n${sentenceById(state.selectedSentenceId).name}`;
  }

  function setSelectedSentence(id) {
    state.selectedSentenceId = SENTENCE_BY_ID.has(id) ? id : SENTENCES[0].id;
    ui.sentence.value = state.selectedSentenceId;
    ui.formulaPreview.textContent = `${sentenceById(state.selectedSentenceId).pretty}\n${sentenceById(state.selectedSentenceId).name}`;
    scheduleSave();
    renderAll();
  }

  function setFocusSentence(id) {
    state.focusSentenceId = SENTENCE_BY_ID.has(id) ? id : state.selectedSentenceId;
    scheduleSave();
    renderAll();
  }

  function ensureModelSize(n) {
    if (state.n === n) return;
    state.n = n;
    state.selectedNode = null;
    const adj = makeAdj(n, false);
    const old = state.adj;
    const m = Math.min(old.length, n);
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < m; j++) adj[i][j] = !!old[i][j];
    }
    state.adj = withConstraints(adj, state.allowLoops, state.forceSym);
    scheduleSave();
    renderAll();
  }

  function toggleEdge(i, j) {
    if (!state.allowLoops && i === j) return;
    const next = !state.adj[i][j];
    state.adj[i][j] = next;
    if (state.forceSym && i !== j) state.adj[j][i] = next;
    scheduleSave();
    renderAll();
  }

  function clearModel() {
    state.adj = withConstraints(makeAdj(state.n, false), state.allowLoops, state.forceSym);
    state.selectedNode = null;
    scheduleSave();
    renderAll();
  }

  function randomizeModel() {
    state.adj = withConstraints(
      randomizeAdj(state.n, state.p, state.allowLoops, state.forceSym),
      state.allowLoops,
      state.forceSym,
    );
    state.selectedNode = null;
    scheduleSave();
    renderAll();
  }

  function renderTheory() {
    const t = evaluateTheory(state.theory, state.adj);
    const okCount = t.results.filter((r) => r.ok).length;
    if (state.theory.length === 0) {
      ui.theoryMeta.textContent = "Empty theory. Add a sentence, then search for a model.";
    } else {
      ui.theoryMeta.textContent = `${okCount}/${state.theory.length} satisfied`;
    }

    ui.theoryList.innerHTML = "";
    for (const item of t.results) {
      const s = sentenceById(item.id);
      const li = document.createElement("li");
      li.className = "theoryItem";

      const left = document.createElement("div");
      left.className = "theoryBadge";
      left.style.cursor = "pointer";
      left.title = "Click to focus in the canvas";

      const dot = document.createElement("span");
      dot.className = `dot ${item.ok ? "dot--good" : "dot--bad"}`;
      left.appendChild(dot);

      const txt = document.createElement("span");
      txt.className = "mono";
      txt.textContent = s.pretty;
      left.appendChild(txt);

      left.addEventListener("click", () => setFocusSentence(item.id));

      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.addEventListener("click", (e) => {
        e.stopPropagation();
        state.theory = state.theory.filter((x) => x !== item.id);
        scheduleSave();
        renderAll();
      });

      li.appendChild(left);
      li.appendChild(remove);
      ui.theoryList.appendChild(li);
    }

    return t;
  }

  function renderFocusResult() {
    const s = sentenceById(state.focusSentenceId);
    const res = evaluateSentence(s, state.adj);
    const txt = resultToText(s, res);
    ui.result.textContent = txt.headline;
    ui.detail.textContent = txt.detail;
    if (res.ok) setStatus("True", "good");
    else setStatus("False", "bad");
    return { sentence: s, res, txt };
  }

  function renderMatrix() {
    const n = state.n;
    const table = document.createElement("table");
    table.className = "matrix";
    const thead = document.createElement("thead");
    const hr = document.createElement("tr");

    const blank = document.createElement("th");
    blank.textContent = "x\\y";
    hr.appendChild(blank);
    for (let j = 0; j < n; j++) {
      const th = document.createElement("th");
      th.textContent = String(j);
      hr.appendChild(th);
    }
    thead.appendChild(hr);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    for (let i = 0; i < n; i++) {
      const tr = document.createElement("tr");
      const th = document.createElement("td");
      th.textContent = String(i);
      tr.appendChild(th);
      for (let j = 0; j < n; j++) {
        const td = document.createElement("td");
        td.className = "cell";
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = state.adj[i][j] ? "1" : "0";
        b.className = [
          state.adj[i][j] ? "on" : "",
          i === j ? "diag" : "",
        ]
          .filter(Boolean)
          .join(" ");
        b.title = `Toggle R(${i},${j})`;
        b.addEventListener("click", () => toggleEdge(i, j));
        td.appendChild(b);
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);

    ui.matrixWrap.innerHTML = "";
    ui.matrixWrap.appendChild(table);
  }

  function addSelectedToTheory() {
    const id = state.selectedSentenceId;
    if (!state.theory.includes(id)) state.theory.push(id);
    scheduleSave();
    renderAll();
  }

  function clearTheory() {
    state.theory = [];
    scheduleSave();
    renderAll();
  }

  async function searchForModel() {
    if (state.searching) return;
    state.searching = true;
    ui.search.disabled = true;
    ui.randomize.disabled = true;
    ui.clear.disabled = true;
    ui.addToTheory.disabled = true;
    ui.setAsFocus.disabled = true;
    ui.clearTheory.disabled = true;

    const maxAttempts = 700;
    const need = state.theory.slice();
    if (need.length === 0) {
      ui.searchNote.textContent = "Your theory is empty. I will just randomize once.";
      randomizeModel();
      state.searching = false;
      ui.search.disabled = false;
      ui.randomize.disabled = false;
      ui.clear.disabled = false;
      ui.addToTheory.disabled = false;
      ui.setAsFocus.disabled = false;
      ui.clearTheory.disabled = false;
      return;
    }

    ui.searchNote.textContent = "Searching...";
    setStatus("Searching", "neutral");

    const start = nowMs();
    let bestOk = 0;
    for (let k = 1; k <= maxAttempts; k++) {
      state.adj = withConstraints(
        randomizeAdj(state.n, state.p, state.allowLoops, state.forceSym),
        state.allowLoops,
        state.forceSym,
      );
      const t = evaluateTheory(need, state.adj);
      const okCount = t.results.filter((r) => r.ok).length;
      bestOk = Math.max(bestOk, okCount);

      if (t.allOk) {
        ui.searchNote.textContent = `Found a model after ${k} tries.`;
        setStatus("Found", "good");
        scheduleSave();
        renderAll();
        break;
      }

      if (k % 25 === 0) {
        ui.searchNote.textContent = `Tried ${k}/${maxAttempts}. Best so far: ${bestOk}/${need.length}.`;
        scheduleSave();
        renderAll();
        await tinyWait();
      }
      if (k % 80 === 0) await raf();
    }

    const dur = Math.round(nowMs() - start);
    if (!evaluateTheory(need, state.adj).allOk) {
      ui.searchNote.textContent = `No model found in ${maxAttempts} tries (${dur}ms). Try lowering domain size, changing density, or removing sentences.`;
      setStatus("Not found", "bad");
      renderAll();
    }

    state.searching = false;
    ui.search.disabled = false;
    ui.randomize.disabled = false;
    ui.clear.disabled = false;
    ui.addToTheory.disabled = false;
    ui.setAsFocus.disabled = false;
    ui.clearTheory.disabled = false;
  }

  function resizeCanvasToDisplaySize(canvas) {
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      return true;
    }
    return false;
  }

  function pickNodeAt(pos, nodes, radius) {
    let best = null;
    let bestD2 = Infinity;
    for (const n of nodes) {
      const dx = pos.x - n.x;
      const dy = pos.y - n.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < radius * radius && d2 < bestD2) {
        best = n;
        bestD2 = d2;
      }
    }
    return best;
  }

  function drawArrow(ctx, ax, ay, bx, by, color, width, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.restore();
  }

  function draw() {
    const canvas = ui.canvas;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    resizeCanvasToDisplaySize(canvas);
    const w = canvas.width;
    const h = canvas.height;
    const t = nowMs() * 0.001;

    const bg1 = ctx.createLinearGradient(0, 0, 0, h);
    bg1.addColorStop(0, "#080818");
    bg1.addColorStop(1, "#050510");
    ctx.fillStyle = bg1;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const baseR = Math.min(w, h) * 0.34;
    const n = state.n;

    const nodes = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const wobble = 1 + 0.03 * Math.sin(t * 0.9 + i * 1.7);
      nodes.push({
        i,
        x: cx + Math.cos(a) * baseR * wobble,
        y: cy + Math.sin(a) * baseR * wobble,
      });
    }

    const focusSentence = sentenceById(state.focusSentenceId);
    const focusRes = evaluateSentence(focusSentence, state.adj);
    const hl = collectHighlights(focusSentence, focusRes, state.n);

    const edgeKey = (e) => `${e.from}->${e.to}`;
    const highlightEdges = new Map();
    for (const e of hl.edges) highlightEdges.set(edgeKey(e), e);

    const highlightNodes = new Map();
    for (const nn of hl.nodes) highlightNodes.set(nn.i, nn);

    function edgeColor(style) {
      if (style === "good") return "rgba(111,241,194,.95)";
      if (style === "good-faint") return "rgba(111,241,194,.22)";
      if (style === "bad") return "rgba(255,111,145,.95)";
      return "rgba(245,245,255,.18)";
    }

    function edgeWidth(style) {
      if (style === "good" || style === "bad") return Math.max(1.5, Math.min(3.5, w * 0.003));
      if (style === "good-faint") return Math.max(1, Math.min(2.2, w * 0.0022));
      return Math.max(1, Math.min(2, w * 0.002));
    }

    // Edges
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!state.adj[i][j]) continue;
        const a = nodes[i];
        const b = nodes[j];
        const both = i !== j && state.adj[j][i];
        const key = `${i}->${j}`;
        const he = highlightEdges.get(key);
        const style = he ? he.style : "base";

        if (i === j) {
          const r = Math.min(w, h) * 0.045;
          ctx.save();
          ctx.strokeStyle = edgeColor(style);
          ctx.lineWidth = edgeWidth(style);
          ctx.globalAlpha = he ? 1 : 0.7;
          ctx.beginPath();
          ctx.arc(a.x, a.y - r * 0.7, r, 0.2 * Math.PI, 2.1 * Math.PI);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;

        const bend = both ? (i < j ? 1 : -1) : 0;
        const cp = {
          x: mx + nx * bend * Math.min(24, len * 0.12),
          y: my + ny * bend * Math.min(24, len * 0.12),
        };

        const col = edgeColor(style);
        const lw = edgeWidth(style);
        const alpha = he ? 1 : 0.65;

        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.globalAlpha = alpha;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(cp.x, cp.y, b.x, b.y);
        ctx.stroke();

        // Arrowhead
        const tt = 0.92;
        const qx =
          (1 - tt) * (1 - tt) * a.x + 2 * (1 - tt) * tt * cp.x + tt * tt * b.x;
        const qy =
          (1 - tt) * (1 - tt) * a.y + 2 * (1 - tt) * tt * cp.y + tt * tt * b.y;
        const ddx = 2 * (1 - tt) * (cp.x - a.x) + 2 * tt * (b.x - cp.x);
        const ddy = 2 * (1 - tt) * (cp.y - a.y) + 2 * tt * (b.y - cp.y);
        const dlen = Math.hypot(ddx, ddy) || 1;
        const ux = ddx / dlen;
        const uy = ddy / dlen;
        const ah = Math.max(8, Math.min(14, w * 0.012));
        const aw = ah * 0.65;
        const px = -uy;
        const py = ux;
        ctx.fillStyle = col;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(qx + ux * ah, qy + uy * ah);
        ctx.lineTo(qx - ux * ah * 0.2 + px * aw, qy - uy * ah * 0.2 + py * aw);
        ctx.lineTo(qx - ux * ah * 0.2 - px * aw, qy - uy * ah * 0.2 - py * aw);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }
    }

    // Nodes
    for (const n0 of nodes) {
      const i = n0.i;
      const r = Math.max(14, Math.min(22, Math.min(w, h) * 0.04));
      const isSel = state.selectedNode === i;
      const hn = highlightNodes.get(i);

      const glow = hn?.style === "good" ? "rgba(111,241,194,.42)" : hn?.style === "bad" ? "rgba(255,111,145,.42)" : null;
      if (glow) {
        ctx.save();
        ctx.fillStyle = glow;
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(n0.x, n0.y, r * 1.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const g = ctx.createRadialGradient(n0.x - r * 0.3, n0.y - r * 0.3, 2, n0.x, n0.y, r);
      g.addColorStop(0, "rgba(245,245,255,.95)");
      g.addColorStop(1, "rgba(167,199,255,.22)");
      ctx.fillStyle = g;
      ctx.strokeStyle = isSel ? "rgba(167,199,255,.95)" : "rgba(255,255,255,.18)";
      ctx.lineWidth = isSel ? 2.5 : 1.25;
      ctx.beginPath();
      ctx.arc(n0.x, n0.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "rgba(5,5,16,.88)";
      ctx.font = `${Math.floor(r * 0.9)}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), n0.x, n0.y + 0.5);
    }

    // Small annotation
    const sTxt = focusSentence.pretty;
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = "rgba(245,245,255,.26)";
    ctx.font = `12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const pad = 14;
    const lines = [
      sTxt,
      focusRes.ok ? "true" : "false",
    ];
    let yy = 14;
    for (const line of lines) {
      ctx.fillText(line, pad, yy);
      yy += 16;
    }
    ctx.restore();
  }

  function renderAll() {
    ui.size.value = String(state.n);
    ui.sizeVal.textContent = String(state.n);
    ui.density.value = String(state.p);
    ui.densityVal.textContent = fmtPct(state.p);
    ui.allowLoops.checked = state.allowLoops;
    ui.forceSym.checked = state.forceSym;

    const t = renderTheory();
    const fr = renderFocusResult();

    if (state.selectedNode === null) ui.stageNote.textContent = "";
    else ui.stageNote.textContent = `Selected node: ${state.selectedNode}`;

    if (state.theory.length > 0 && t.allOk) {
      ui.searchNote.textContent = "All sentences in your theory are satisfied by this model.";
    }

    if (!state.searching) {
      ui.addToTheory.disabled = false;
      ui.setAsFocus.disabled = false;
    }

    renderMatrix();

    // keep preview in sync even if sentences were removed by load filter
    ui.formulaPreview.textContent = `${sentenceById(state.selectedSentenceId).pretty}\n${sentenceById(state.selectedSentenceId).name}`;

    // Also sync status with focus sentence result
    if (fr.res.ok) setStatus("True", "good");
    else setStatus("False", "bad");
  }

  function initEvents() {
    ui.size.addEventListener("input", () => ensureModelSize(Number(ui.size.value)));
    ui.density.addEventListener("input", () => {
      state.p = clamp(Number(ui.density.value), 0, 1);
      ui.densityVal.textContent = fmtPct(state.p);
      scheduleSave();
    });

    ui.allowLoops.addEventListener("change", () => {
      state.allowLoops = ui.allowLoops.checked;
      state.adj = withConstraints(copyAdj(state.adj), state.allowLoops, state.forceSym);
      scheduleSave();
      renderAll();
    });

    ui.forceSym.addEventListener("change", () => {
      state.forceSym = ui.forceSym.checked;
      state.adj = withConstraints(copyAdj(state.adj), state.allowLoops, state.forceSym);
      scheduleSave();
      renderAll();
    });

    ui.randomize.addEventListener("click", () => randomizeModel());
    ui.clear.addEventListener("click", () => clearModel());
    ui.search.addEventListener("click", () => searchForModel());

    ui.sentence.addEventListener("change", () => setSelectedSentence(ui.sentence.value));
    ui.addToTheory.addEventListener("click", () => addSelectedToTheory());
    ui.setAsFocus.addEventListener("click", () => setFocusSentence(state.selectedSentenceId));
    ui.clearTheory.addEventListener("click", () => clearTheory());

    // Canvas interaction (toggle edges by picking nodes)
    ui.canvas.addEventListener("pointerdown", (ev) => {
      const rect = ui.canvas.getBoundingClientRect();
      const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      const pos = {
        x: (ev.clientX - rect.left) * dpr,
        y: (ev.clientY - rect.top) * dpr,
      };

      const w = ui.canvas.width;
      const h = ui.canvas.height;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const baseR = Math.min(w, h) * 0.34;
      const nodes = [];
      for (let i = 0; i < state.n; i++) {
        const a = (i / state.n) * Math.PI * 2 - Math.PI / 2;
        nodes.push({
          i,
          x: cx + Math.cos(a) * baseR,
          y: cy + Math.sin(a) * baseR,
        });
      }
      const picked = pickNodeAt(pos, nodes, Math.max(18, Math.min(32, Math.min(w, h) * 0.06)));
      if (!picked) {
        state.selectedNode = null;
        renderAll();
        return;
      }

      if (state.selectedNode === null) {
        state.selectedNode = picked.i;
        renderAll();
        return;
      }

      const from = state.selectedNode;
      const to = picked.i;
      state.selectedNode = null;
      toggleEdge(from, to);
    });

    window.addEventListener("resize", () => {
      renderAll();
    });
  }

  function main() {
    loadState();
    renderSentencePicker();
    initEvents();
    renderAll();

    let last = 0;
    function loop(ts) {
      if (ts - last > 16) {
        draw();
        last = ts;
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", main);
  } else {
    main();
  }
})();
