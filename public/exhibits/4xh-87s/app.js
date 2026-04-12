(() => {
  const axiomsEl = document.getElementById("axioms");
  const claimSel = document.getElementById("claim");
  const claimPrettyEl = document.getElementById("claimPretty");
  const maxNEl = document.getElementById("maxN");
  const runBtn = document.getElementById("run");
  const stopBtn = document.getElementById("stop");
  const progressEl = document.getElementById("progress");
  const factsEl = document.getElementById("facts");
  const breaksEl = document.getElementById("breaks");
  const matrixEl = document.getElementById("matrix");
  const notesEl = document.getElementById("notes");

  const edgesG = document.getElementById("edges");
  const nodesG = document.getElementById("nodes");
  const labelsG = document.getElementById("labels");

  const bit = (n) => 1 << n;
  const idx = (i, j, n) => i * n + j;

  function hasR(Rmask, n, i, j) {
    return ((Rmask >>> idx(i, j, n)) & 1) === 1;
  }
  function setR(Rmask, n, i, j) {
    return Rmask | (1 << idx(i, j, n));
  }
  function hasP(Pmask, i) {
    return ((Pmask >>> i) & 1) === 1;
  }
  function popcount(x) {
    let c = 0;
    while (x) {
      x &= x - 1;
      c++;
    }
    return c;
  }

  function rowsFromR(Rmask, n) {
    const rows = new Array(n).fill(0);
    const maskRow = (1 << n) - 1;
    for (let i = 0; i < n; i++) rows[i] = (Rmask >>> (i * n)) & maskRow;
    return rows;
  }
  function colsFromR(Rmask, n) {
    const cols = new Array(n).fill(0);
    for (let j = 0; j < n; j++) {
      let c = 0;
      for (let i = 0; i < n; i++) if (hasR(Rmask, n, i, j)) c |= bit(i);
      cols[j] = c;
    }
    return cols;
  }

  const AXIOMS = [
    {
      id: "serial",
      name: "Serial",
      desc: "Every node has an outgoing arrow.",
      needsP: false,
      pretty: "∀x ∃y R(x,y)",
      check: ({ n, Rmask, rows }) => {
        for (let i = 0; i < n; i++) if (rows[i] === 0) return false;
        return true;
      },
    },
    {
      id: "reflexive",
      name: "Reflexive",
      desc: "Every node points to itself.",
      needsP: false,
      pretty: "∀x R(x,x)",
      check: ({ n, Rmask }) => {
        for (let i = 0; i < n; i++) if (!hasR(Rmask, n, i, i)) return false;
        return true;
      },
    },
    {
      id: "irreflexive",
      name: "Irreflexive",
      desc: "No node points to itself.",
      needsP: false,
      pretty: "∀x ¬R(x,x)",
      check: ({ n, Rmask }) => {
        for (let i = 0; i < n; i++) if (hasR(Rmask, n, i, i)) return false;
        return true;
      },
    },
    {
      id: "symmetric",
      name: "Symmetric",
      desc: "If x points to y, then y points to x.",
      needsP: false,
      pretty: "∀x ∀y (R(x,y) → R(y,x))",
      check: ({ n, Rmask }) => {
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < n; j++) {
            if (hasR(Rmask, n, i, j) && !hasR(Rmask, n, j, i)) return false;
          }
        }
        return true;
      },
    },
    {
      id: "antisymmetric",
      name: "Antisymmetric",
      desc: "Two-way arrows only happen on the same node.",
      needsP: false,
      pretty: "∀x ∀y ((R(x,y) ∧ R(y,x)) → x=y)",
      check: ({ n, Rmask }) => {
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            if (hasR(Rmask, n, i, j) && hasR(Rmask, n, j, i)) return false;
          }
        }
        return true;
      },
    },
    {
      id: "transitive",
      name: "Transitive",
      desc: "If x reaches y and y reaches z, then x reaches z.",
      needsP: false,
      pretty: "∀x ∀y ∀z ((R(x,y) ∧ R(y,z)) → R(x,z))",
      check: ({ n, Rmask }) => {
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < n; j++) {
            if (!hasR(Rmask, n, i, j)) continue;
            for (let k = 0; k < n; k++) {
              if (hasR(Rmask, n, j, k) && !hasR(Rmask, n, i, k)) return false;
            }
          }
        }
        return true;
      },
    },
    {
      id: "p_nonempty",
      name: "P is nonempty",
      desc: "At least one node is marked P.",
      needsP: true,
      pretty: "∃x P(x)",
      check: ({ Pmask }) => Pmask !== 0,
    },
    {
      id: "p_upward",
      name: "P is upward closed",
      desc: "Marked nodes only point to marked nodes.",
      needsP: true,
      pretty: "∀x ∀y ((P(x) ∧ R(x,y)) → P(y))",
      check: ({ n, Rmask, Pmask }) => {
        for (let i = 0; i < n; i++) {
          if (!hasP(Pmask, i)) continue;
          for (let j = 0; j < n; j++) {
            if (hasR(Rmask, n, i, j) && !hasP(Pmask, j)) return false;
          }
        }
        return true;
      },
    },
  ];

  const CLAIMS = [
    {
      id: "all_marked",
      name: "All nodes are marked",
      pretty: "∀x P(x)",
      check: ({ n, Pmask }) => {
        for (let i = 0; i < n; i++) if (!hasP(Pmask, i)) return false;
        return true;
      },
      counterWitness: ({ n, Pmask }) => {
        for (let i = 0; i < n; i++) {
          if (!hasP(Pmask, i)) return { kind: "node", hotNodes: [i], msg: `Node ${i} is not marked.` };
        }
        return { kind: "none", msg: "No witness." };
      },
    },
    {
      id: "exists_hub",
      name: "A hub reaches everyone",
      pretty: "∃x ∀y R(x,y)",
      check: ({ n, rows }) => {
        const all = (1 << n) - 1;
        for (let i = 0; i < n; i++) if (rows[i] === all) return true;
        return false;
      },
      counterWitness: ({ n, rows }) => {
        const all = (1 << n) - 1;
        for (let i = 0; i < n; i++) {
          if (rows[i] !== all) {
            for (let j = 0; j < n; j++) {
              if (((rows[i] >>> j) & 1) === 0) {
                return {
                  kind: "missing_edge",
                  hotNodes: [i, j],
                  missingEdges: [{ from: i, to: j }],
                  msg: `No hub: node ${i} is missing the arrow ${i}→${j}.`,
                };
              }
            }
          }
        }
        return { kind: "none", msg: "No witness." };
      },
    },
    {
      id: "everyone_has_pred",
      name: "Everyone has a predecessor",
      pretty: "∀x ∃y R(y,x)",
      check: ({ n, cols }) => {
        for (let x = 0; x < n; x++) if (cols[x] === 0) return false;
        return true;
      },
      counterWitness: ({ n, cols }) => {
        for (let x = 0; x < n; x++) if (cols[x] === 0) return { kind: "node", hotNodes: [x], msg: `Node ${x} has no incoming arrows.` };
        return { kind: "none", msg: "No witness." };
      },
    },
    {
      id: "reach_marked",
      name: "Everyone reaches a marked node in one step",
      pretty: "∀x ∃y (R(x,y) ∧ P(y))",
      check: ({ n, rows, Pmask }) => {
        for (let x = 0; x < n; x++) {
          let ok = false;
          for (let y = 0; y < n; y++) {
            if (((rows[x] >>> y) & 1) === 1 && hasP(Pmask, y)) {
              ok = true;
              break;
            }
          }
          if (!ok) return false;
        }
        return true;
      },
      counterWitness: ({ n, rows, Pmask }) => {
        for (let x = 0; x < n; x++) {
          let ok = false;
          for (let y = 0; y < n; y++) {
            if (((rows[x] >>> y) & 1) === 1 && hasP(Pmask, y)) {
              ok = true;
              break;
            }
          }
          if (!ok) {
            const marked = [];
            for (let y = 0; y < n; y++) if (hasP(Pmask, y)) marked.push(y);
            return {
              kind: "node",
              hotNodes: [x],
              msg: marked.length
                ? `Node ${x} points nowhere in P. Marked nodes are {${marked.join(", ")}}.`
                : `Node ${x} cannot reach a marked node because P is empty.`,
            };
          }
        }
        return { kind: "none", msg: "No witness." };
      },
    },
    {
      id: "p_is_sink",
      name: "Marked nodes have only marked successors",
      pretty: "∀x ∀y ((P(x) ∧ R(x,y)) → P(y))",
      check: ({ n, Rmask, Pmask }) => {
        for (let x = 0; x < n; x++) {
          if (!hasP(Pmask, x)) continue;
          for (let y = 0; y < n; y++) {
            if (hasR(Rmask, n, x, y) && !hasP(Pmask, y)) return false;
          }
        }
        return true;
      },
      counterWitness: ({ n, Rmask, Pmask }) => {
        for (let x = 0; x < n; x++) {
          if (!hasP(Pmask, x)) continue;
          for (let y = 0; y < n; y++) {
            if (hasR(Rmask, n, x, y) && !hasP(Pmask, y)) {
              return { kind: "edge", hotNodes: [x, y], hotEdges: [{ from: x, to: y }], msg: `Marked node ${x} points to unmarked node ${y}.` };
            }
          }
        }
        return { kind: "none", msg: "No witness." };
      },
    },
  ];

  const DEFAULT_AXIOMS = new Set(["serial", "p_nonempty"]);

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else node.setAttribute(k, String(v));
    }
    for (const c of children) node.appendChild(c);
    return node;
  }

  function renderAxiomList() {
    axiomsEl.textContent = "";
    for (const a of AXIOMS) {
      const input = el("input", { type: "checkbox", value: a.id });
      input.checked = DEFAULT_AXIOMS.has(a.id);
      const box = el("div", {}, [
        el("b", { text: a.name }),
        el("span", { text: a.desc }),
      ]);
      const wrap = el("label", { class: "check" }, [input, box]);
      axiomsEl.appendChild(wrap);
    }
  }

  function renderClaimSelect() {
    claimSel.textContent = "";
    for (const c of CLAIMS) claimSel.appendChild(el("option", { value: c.id, text: c.name }));
    claimSel.value = "reach_marked";
    claimPrettyEl.textContent = CLAIMS.find((c) => c.id === claimSel.value).pretty;
  }

  function selectedAxioms() {
    const ids = [];
    axiomsEl.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      if (cb.checked) ids.push(cb.value);
    });
    return ids;
  }

  function countEdges(Rmask, n) {
    const bits = n * n;
    let c = 0;
    for (let k = 0; k < bits; k++) c += (Rmask >>> k) & 1;
    return c;
  }

  function formatAxiomList(ids) {
    if (!ids.length) return "No axioms.";
    const names = ids.map((id) => AXIOMS.find((a) => a.id === id).name);
    return `Axioms: ${names.join(", ")}.`;
  }

  function clearViz() {
    edgesG.textContent = "";
    nodesG.textContent = "";
    labelsG.textContent = "";
    matrixEl.textContent = "";
    notesEl.textContent = "";
    factsEl.textContent = "No world yet.";
    breaksEl.textContent = "Press Search to start.";
    progressEl.textContent = "Idle.";
  }

  function nodePositions(n) {
    const cx = 500;
    const cy = 325;
    if (n === 1) return [{ x: cx, y: cy }];
    const r = 230;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const t = (Math.PI * 2 * i) / n - Math.PI / 2;
      pts.push({ x: cx + Math.cos(t) * r, y: cy + Math.sin(t) * r });
    }
    return pts;
  }

  function pathForEdge(a, b, reciprocal, selfLoop) {
    if (selfLoop) {
      const x = a.x;
      const y = a.y;
      const r = 26;
      return `M ${x} ${y - 26} C ${x + r} ${y - 56}, ${x + 66} ${y - 8}, ${x} ${y + 2}`;
    }
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    const px = -dy / d;
    const py = dx / d;
    const curve = reciprocal ? 62 : 26;
    const dir = a.x < b.x ? 1 : -1;
    const c = { x: mx + px * curve * dir, y: my + py * curve * dir };
    return `M ${a.x} ${a.y} Q ${c.x} ${c.y} ${b.x} ${b.y}`;
  }

  function renderMatrix({ n, Rmask }, witness) {
    matrixEl.textContent = "";
    matrixEl.style.gridTemplateColumns = `repeat(${n + 1}, 26px)`;
    const hotMissing = new Set((witness?.missingEdges || []).map((e) => `${e.from},${e.to}`));
    for (let j = -1; j < n; j++) {
      matrixEl.appendChild(el("div", { class: "cell hdr", text: j < 0 ? "" : String(j) }));
    }
    for (let i = 0; i < n; i++) {
      matrixEl.appendChild(el("div", { class: "cell hdr", text: String(i) }));
      for (let j = 0; j < n; j++) {
        const on = hasR(Rmask, n, i, j);
        const hot = hotMissing.has(`${i},${j}`);
        const cls = ["cell", on ? "on" : "", hot ? "hot" : ""].filter(Boolean).join(" ");
        matrixEl.appendChild(el("div", { class: cls, text: on ? "1" : "0" }));
      }
    }
  }

  function renderStructure(struct, selectedIds, claim, witness, mode) {
    const { n, Rmask, Pmask } = struct;
    const rows = rowsFromR(Rmask, n);
    const pts = nodePositions(n);

    const hotNodes = new Set(witness?.hotNodes || []);
    const hotEdges = new Set((witness?.hotEdges || []).map((e) => `${e.from},${e.to}`));
    const missingEdges = witness?.missingEdges || [];

    edgesG.textContent = "";
    nodesG.textContent = "";
    labelsG.textContent = "";

    // Edges
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!hasR(Rmask, n, i, j)) continue;
        const reciprocal = i !== j && hasR(Rmask, n, j, i);
        const p = pathForEdge(pts[i], pts[j], reciprocal, i === j);
        const cls = ["edge", hotEdges.has(`${i},${j}`) ? "hot" : "", "ok"].filter(Boolean).join(" ");
        edgesG.appendChild(el("path", { d: p, class: cls }));
      }
    }
    // Missing witness edges (dashed)
    for (const me of missingEdges) {
      const i = me.from;
      const j = me.to;
      if (i < 0 || j < 0 || i >= n || j >= n) continue;
      const reciprocal = i !== j && hasR(Rmask, n, j, i);
      const p = pathForEdge(pts[i], pts[j], reciprocal, i === j);
      const path = el("path", { d: p, class: "edge hot" });
      path.style.strokeDasharray = "10 10";
      path.style.markerEnd = "none";
      edgesG.appendChild(path);
    }

    // Nodes + labels
    for (let i = 0; i < n; i++) {
      const cls = ["node", hasP(Pmask, i) ? "p" : "", hotNodes.has(i) ? "hot" : ""].filter(Boolean).join(" ");
      nodesG.appendChild(el("circle", { cx: pts[i].x, cy: pts[i].y, r: 34, class: cls }));
      labelsG.appendChild(el("text", { x: pts[i].x, y: pts[i].y, class: "nlabel", text: String(i) }));
    }

    const pCount = popcount(Pmask);
    const eCount = countEdges(Rmask, n);
    factsEl.textContent = `n=${n}  |P|=${pCount}  edges=${eCount}`;

    if (mode === "countermodel") {
      breaksEl.textContent = witness?.msg || "Claim is false here.";
    } else if (mode === "no_counterexample") {
      breaksEl.textContent = `No countermodel found up to n=${n}.`;
    } else {
      breaksEl.textContent = "Press Search to start.";
    }

    renderMatrix({ n, Rmask }, witness);

    const aLine = formatAxiomList(selectedIds);
    const claimLine = `Claim: ${claim.name}.`;
    const prettyLine = `Symbols: ${claim.pretty}`;
    const exhaustLine =
      n >= 5
        ? "Search mode: sampling. Size 5 is too big to exhaust here."
        : "Search mode: exhaustive for these sizes.";
    notesEl.innerHTML = "";
    notesEl.appendChild(el("p", { text: aLine }));
    notesEl.appendChild(el("p", { text: claimLine }));
    notesEl.appendChild(el("p", { text: prettyLine }));
    notesEl.appendChild(el("p", { text: exhaustLine }));
  }

  function compileChecks(axIds) {
    const selected = AXIOMS.filter((a) => axIds.includes(a.id));
    const rOnly = selected.filter((a) => !a.needsP);
    const pAlso = selected.filter((a) => a.needsP);
    return { rOnly, pAlso, selected };
  }

  function checkRAxioms(n, Rmask, rows, rOnly) {
    const ctx = { n, Rmask, rows };
    for (const a of rOnly) if (!a.check(ctx)) return false;
    return true;
  }

  function checkPAxioms(n, Rmask, Pmask, pAlso) {
    const ctx = { n, Rmask, Pmask };
    for (const a of pAlso) if (!a.check(ctx)) return false;
    return true;
  }

  function computeColsLazy(n, Rmask) {
    return colsFromR(Rmask, n);
  }

  function claimContext(n, Rmask, Pmask) {
    const rows = rowsFromR(Rmask, n);
    const cols = computeColsLazy(n, Rmask);
    return { n, Rmask, Pmask, rows, cols };
  }

  let abort = false;
  async function search() {
    abort = false;
    runBtn.disabled = true;
    stopBtn.disabled = false;
    progressEl.textContent = "Starting…";
    breaksEl.textContent = "";

    const maxN = Number(maxNEl.value || 4);
    const axIds = selectedAxioms();
    const checks = compileChecks(axIds);
    const claim = CLAIMS.find((c) => c.id === claimSel.value);
    claimPrettyEl.textContent = claim.pretty;

    let tested = 0;
    let shipped = 0;
    let bestModel = null;

    const tick = async (msg) => {
      progressEl.textContent = msg;
      await new Promise((r) => requestAnimationFrame(r));
    };

    for (let n = 1; n <= maxN; n++) {
      if (abort) break;

      const bits = n * n;
      const rLimit = n <= 4 ? 1 << bits : 1 << 16;
      const pLimit = 1 << n;

      if (n <= 4) {
        await tick(`Size ${n}: scanning ${rLimit.toLocaleString()} relations.`);
        for (let Rmask = 0; Rmask < rLimit; Rmask++) {
          if (abort) break;
          const rows = rowsFromR(Rmask, n);
          tested++;
          if (!checkRAxioms(n, Rmask, rows, checks.rOnly)) continue;

          for (let Pmask = 0; Pmask < pLimit; Pmask++) {
            if (!checkPAxioms(n, Rmask, Pmask, checks.pAlso)) continue;
            shipped++;
            const ctx = claimContext(n, Rmask, Pmask);
            if (!bestModel) bestModel = { n, Rmask, Pmask };
            if (!claim.check(ctx)) {
              const witness = claim.counterWitness(ctx);
              renderStructure({ n, Rmask, Pmask }, axIds, claim, witness, "countermodel");
              progressEl.textContent = `Countermodel found at size ${n}. Tested ${tested.toLocaleString()} relations.`;
              stopBtn.disabled = true;
              runBtn.disabled = false;
              return;
            }
          }

          if ((Rmask & 1023) === 0) await tick(`Size ${n}: tested ${Rmask.toLocaleString()}/${rLimit.toLocaleString()} relations.`);
        }
      } else {
        const samples = 45000;
        await tick(`Size ${n}: sampling ${samples.toLocaleString()} candidates.`);
        for (let t = 0; t < samples; t++) {
          if (abort) break;
          let Rmask = 0;
          for (let k = 0; k < bits; k++) if (Math.random() < 0.33) Rmask |= 1 << k;
          const rows = rowsFromR(Rmask, n);
          tested++;
          if (!checkRAxioms(n, Rmask, rows, checks.rOnly)) continue;

          const Pmask = Math.floor(Math.random() * pLimit);
          if (!checkPAxioms(n, Rmask, Pmask, checks.pAlso)) continue;
          shipped++;

          const ctx = claimContext(n, Rmask, Pmask);
          if (!bestModel) bestModel = { n, Rmask, Pmask };
          if (!claim.check(ctx)) {
            const witness = claim.counterWitness(ctx);
            renderStructure({ n, Rmask, Pmask }, axIds, claim, witness, "countermodel");
            progressEl.textContent = `Countermodel found at size ${n} (sampling).`;
            stopBtn.disabled = true;
            runBtn.disabled = false;
            return;
          }

          if ((t & 2047) === 0) await tick(`Size ${n}: sampled ${t.toLocaleString()}/${samples.toLocaleString()} candidates.`);
        }
      }
    }

    if (abort) {
      progressEl.textContent = "Stopped.";
      stopBtn.disabled = true;
      runBtn.disabled = false;
      return;
    }

    if (bestModel) {
      renderStructure(bestModel, axIds, claim, null, "no_counterexample");
      progressEl.textContent = `No countermodel found up to max size. Shipped ${shipped.toLocaleString()} worlds.`;
    } else {
      clearViz();
      progressEl.textContent = "No world satisfies your axioms at these sizes.";
      breaksEl.textContent = "Try fewer axioms.";
    }
    stopBtn.disabled = true;
    runBtn.disabled = false;
  }

  function init() {
    renderAxiomList();
    renderClaimSelect();
    clearViz();

    claimSel.addEventListener("change", () => {
      const claim = CLAIMS.find((c) => c.id === claimSel.value);
      claimPrettyEl.textContent = claim.pretty;
    });

    runBtn.addEventListener("click", () => search());
    stopBtn.addEventListener("click", () => {
      abort = true;
      stopBtn.disabled = true;
    });
  }

  init();
})();

