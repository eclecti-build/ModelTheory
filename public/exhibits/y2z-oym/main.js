/* Structure Garden
   One finite domain A with one binary relation R ⊆ A×A. */

(() => {
  "use strict";

  const STORAGE_KEY = "mt_y2z-oym:v1";

  /** @type {HTMLCanvasElement} */
  const canvas = mustGet("canvas");
  /** @type {HTMLSelectElement} */
  const presetEl = mustGet("preset");
  const sentencesEl = mustGet("sentences");
  const theoryStatusEl = mustGet("theoryStatus");

  const btnAdd = mustGet("btnAdd");
  const btnRandom = mustGet("btnRandom");
  const btnClearEdges = mustGet("btnClearEdges");
  const btnReset = mustGet("btnReset");
  const btnStep = mustGet("btnStep");
  const toggleDirectedEl = mustGet("toggleDirected");
  const toggleSoundEl = mustGet("toggleSound");

  const btnHelp = mustGet("btnHelp");
  const helpPanel = mustGet("helpPanel");
  const btnCloseHelp = mustGet("btnCloseHelp");

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("2D canvas not supported");

  const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  const state = {
    directed: true,
    sound: false,
    nodes: /** @type {{x:number,y:number}[]} */ ([]),
    edgeSet: /** @type {Set<string>} */ (new Set()),
    undirectedSet: /** @type {Set<string>} */ (new Set()),
    selected: /** @type {number|null} */ (null),
    shiftFrom: /** @type {number|null} */ (null),
    dragging: /** @type {{idx:number,dx:number,dy:number}|null} */ (null),
    lastAllOk: false,
    lastPreset: "none",
  };

  // Audio
  let audioCtx = /** @type {AudioContext|null} */ (null);
  let audioUnlocked = false;
  function ensureAudio() {
    if (!state.sound) return;
    if (audioCtx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
  }
  async function unlockAudioIfNeeded() {
    if (!state.sound) return;
    ensureAudio();
    if (!audioCtx || audioUnlocked) return;
    try {
      await audioCtx.resume();
      audioUnlocked = true;
    } catch {
      // ignore
    }
  }
  function beep(kind) {
    if (!state.sound) return;
    ensureAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    const base = kind === "win" ? 740 : kind === "bad" ? 220 : 520;
    o.type = "sine";
    o.frequency.setValueAtTime(base, now);
    o.frequency.exponentialRampToValueAtTime(base * 1.08, now + 0.08);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.14, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    o.connect(g).connect(audioCtx.destination);
    o.start(now);
    o.stop(now + 0.18);
  }

  // Geometry and drawing config
  const NODE_R = 16;
  const HIT_R = 22;
  const LOOP_R = 14;
  const EDGE_W = 2;

  // Scheduling
  let needsDraw = true;
  let needsRecalc = true;
  let saveTimer = /** @type {number|null} */ (null);

  // Setup and load
  hydrateFromStorage();
  bindUI();
  resizeCanvasToDisplaySize();
  requestAnimationFrame(frame);

  function bindUI() {
    btnAdd.addEventListener("click", async () => {
      await unlockAudioIfNeeded();
      addNodeAt(canvas.clientWidth * 0.5, canvas.clientHeight * 0.5);
      beep("tap");
    });

    btnRandom.addEventListener("click", async () => {
      await unlockAudioIfNeeded();
      randomizeEdges();
      beep("tap");
    });

    btnClearEdges.addEventListener("click", async () => {
      await unlockAudioIfNeeded();
      clearEdges();
      beep("tap");
    });

    btnReset.addEventListener("click", async () => {
      await unlockAudioIfNeeded();
      resetAll();
      beep("tap");
    });

    btnStep.addEventListener("click", async () => {
      await unlockAudioIfNeeded();
      nudgeOnce();
    });

    toggleDirectedEl.addEventListener("change", async () => {
      await unlockAudioIfNeeded();
      setDirected(toggleDirectedEl.checked);
      beep("tap");
    });

    toggleSoundEl.addEventListener("change", async () => {
      state.sound = toggleSoundEl.checked;
      if (state.sound) {
        ensureAudio();
        await unlockAudioIfNeeded();
        beep("tap");
      }
      scheduleSave();
      requestRecalc();
    });

    presetEl.addEventListener("change", async () => {
      await unlockAudioIfNeeded();
      const p = presetEl.value;
      applyPresetSideEffects(p);
      state.lastPreset = p;
      beep("tap");
      requestRecalc();
      scheduleSave();
    });

    btnHelp.addEventListener("click", async () => {
      await unlockAudioIfNeeded();
      const expanded = btnHelp.getAttribute("aria-expanded") === "true";
      setHelpOpen(!expanded);
      beep("tap");
    });
    btnCloseHelp.addEventListener("click", async () => {
      await unlockAudioIfNeeded();
      setHelpOpen(false);
      beep("tap");
    });
    helpPanel.addEventListener("click", (e) => {
      if (e.target === helpPanel) setHelpOpen(false);
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") setHelpOpen(false);
    });

    // Canvas interactions
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    window.addEventListener("resize", () => {
      resizeCanvasToDisplaySize();
      requestDraw();
    });
  }

  function setHelpOpen(open) {
    btnHelp.setAttribute("aria-expanded", String(open));
    helpPanel.hidden = !open;
    requestDraw();
  }

  function applyPresetSideEffects(p) {
    // Nudge the mode to match typical reading of the preset.
    if (p === "graph") setDirected(false);
    if (p === "equivalence" || p === "partialOrder" || p === "strictOrder" || p === "function") setDirected(true);
    if (p === "function") {
      // keep loops off by default
      // no structural enforcement, just a hint
    }
  }

  function requestDraw() {
    needsDraw = true;
  }
  function requestRecalc() {
    needsRecalc = true;
    needsDraw = true;
  }

  function scheduleSave() {
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      persistToStorage();
    }, 250);
  }

  function resizeCanvasToDisplaySize() {
    const dpr = DPR();
    const { clientWidth: w, clientHeight: h } = canvas;
    const nw = Math.max(1, Math.floor(w * dpr));
    const nh = Math.max(1, Math.floor(h * dpr));
    if (canvas.width !== nw || canvas.height !== nh) {
      canvas.width = nw;
      canvas.height = nh;
    }
  }

  function frame() {
    if (needsRecalc) {
      needsRecalc = false;
      updateUI();
    }
    if (needsDraw) {
      needsDraw = false;
      draw();
    }
    requestAnimationFrame(frame);
  }

  // Model helpers
  function key(i, j) {
    return `${i},${j}`;
  }
  function ukey(i, j) {
    const a = Math.min(i, j);
    const b = Math.max(i, j);
    return `${a},${b}`;
  }

  function hasEdge(i, j) {
    if (state.directed) return state.edgeSet.has(key(i, j));
    return state.undirectedSet.has(ukey(i, j));
  }
  function setEdge(i, j, on) {
    if (state.directed) {
      const k = key(i, j);
      if (on) state.edgeSet.add(k);
      else state.edgeSet.delete(k);
    } else {
      const k = ukey(i, j);
      if (on) state.undirectedSet.add(k);
      else state.undirectedSet.delete(k);
    }
  }

  function toggleEdge(i, j) {
    setEdge(i, j, !hasEdge(i, j));
    requestRecalc();
    scheduleSave();
  }

  function clearEdges() {
    state.edgeSet.clear();
    state.undirectedSet.clear();
    requestRecalc();
    scheduleSave();
  }

  function setDirected(on) {
    if (state.directed === on) return;
    if (on) {
      // undirected -> directed: expand each pair to two directions
      const next = new Set();
      for (const pair of state.undirectedSet) {
        const [aS, bS] = pair.split(",");
        const a = Number(aS);
        const b = Number(bS);
        next.add(key(a, b));
        if (a !== b) next.add(key(b, a));
      }
      state.edgeSet = next;
      state.undirectedSet.clear();
      state.directed = true;
    } else {
      // directed -> undirected: keep if either direction exists
      const next = new Set();
      for (const e of state.edgeSet) {
        const [iS, jS] = e.split(",");
        const i = Number(iS);
        const j = Number(jS);
        next.add(ukey(i, j));
      }
      state.undirectedSet = next;
      state.edgeSet.clear();
      state.directed = false;
    }
    toggleDirectedEl.checked = state.directed;
    requestRecalc();
    scheduleSave();
  }

  function addNodeAt(x, y) {
    const maxNodes = 32;
    if (state.nodes.length >= maxNodes) return;
    state.nodes.push({ x, y });
    // edges stay valid, new node has no edges
    requestRecalc();
    scheduleSave();
  }

  function removeNode(idx) {
    if (idx < 0 || idx >= state.nodes.length) return;
    state.nodes.splice(idx, 1);

    if (state.directed) {
      const next = new Set();
      for (const e of state.edgeSet) {
        const [iS, jS] = e.split(",");
        let i = Number(iS);
        let j = Number(jS);
        if (i === idx || j === idx) continue;
        if (i > idx) i -= 1;
        if (j > idx) j -= 1;
        next.add(key(i, j));
      }
      state.edgeSet = next;
    } else {
      const next = new Set();
      for (const p of state.undirectedSet) {
        const [aS, bS] = p.split(",");
        let a = Number(aS);
        let b = Number(bS);
        if (a === idx || b === idx) continue;
        if (a > idx) a -= 1;
        if (b > idx) b -= 1;
        next.add(ukey(a, b));
      }
      state.undirectedSet = next;
    }

    if (state.selected === idx) state.selected = null;
    if (state.selected !== null && state.selected > idx) state.selected -= 1;
    if (state.shiftFrom === idx) state.shiftFrom = null;
    if (state.shiftFrom !== null && state.shiftFrom > idx) state.shiftFrom -= 1;

    requestRecalc();
    scheduleSave();
  }

  function randomizeEdges() {
    clearEdges();
    const n = state.nodes.length;
    if (n <= 1) return;
    const density = n <= 8 ? 0.22 : 0.14;
    if (state.directed) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          if (Math.random() < density) state.edgeSet.add(key(i, j));
        }
      }
      if (Math.random() < 0.35) {
        for (let i = 0; i < n; i++) if (Math.random() < 0.10) state.edgeSet.add(key(i, i));
      }
    } else {
      for (let i = 0; i < n; i++) {
        for (let j = i; j < n; j++) {
          if (i === j) continue;
          if (Math.random() < density) state.undirectedSet.add(ukey(i, j));
        }
      }
    }
    requestRecalc();
    scheduleSave();
  }

  // Canvas interaction
  function eventToLocal(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function findNodeAt(x, y) {
    let best = -1;
    let bestD = Infinity;
    for (let i = state.nodes.length - 1; i >= 0; i--) {
      const p = state.nodes[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d <= HIT_R && d < bestD) {
        best = i;
        bestD = d;
      }
    }
    return best;
  }

  async function onPointerDown(e) {
    await unlockAudioIfNeeded();
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = eventToLocal(e);
    const idx = findNodeAt(x, y);

    if (idx !== -1) {
      // Alt click toggles loop
      if (e.altKey) {
        toggleEdge(idx, idx);
        beep("tap");
        return;
      }

      // Shift click sets edge endpoints
      if (e.shiftKey) {
        if (state.shiftFrom === null) {
          state.shiftFrom = idx;
          state.selected = idx;
          requestDraw();
          beep("tap");
        } else {
          toggleEdge(state.shiftFrom, idx);
          state.shiftFrom = idx;
          state.selected = idx;
          beep("tap");
        }
        return;
      }

      // Normal select + drag
      state.selected = idx;
      state.shiftFrom = null;
      const p = state.nodes[idx];
      state.dragging = { idx, dx: p.x - x, dy: p.y - y };
      requestDraw();
      return;
    }

    // click empty space
    state.selected = null;
    state.shiftFrom = null;
    addNodeAt(x, y);
    beep("tap");
  }

  function onPointerMove(e) {
    const drag = state.dragging;
    if (!drag) return;
    const { x, y } = eventToLocal(e);
    const p = state.nodes[drag.idx];
    if (!p) return;
    p.x = clamp(x + drag.dx, NODE_R + 8, canvas.clientWidth - NODE_R - 8);
    p.y = clamp(y + drag.dy, NODE_R + 8, canvas.clientHeight - NODE_R - 8);
    requestDraw();
    scheduleSave();
  }

  function onPointerUp(e) {
    if (state.dragging) {
      state.dragging = null;
      requestDraw();
      scheduleSave();
    }
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }

  // Sentences and nudges
  function sentencesForPreset(p) {
    const base = {
      reflexive: sentenceReflexive(),
      irreflexive: sentenceIrreflexive(),
      symmetric: sentenceSymmetric(),
      antisymmetric: sentenceAntisymmetric(),
      transitive: sentenceTransitive(),
      serial: sentenceSerial(),
      functional: sentenceFunctional(),
      acyclic: sentenceAcyclic(),
      connected: sentenceConnected(),
    };

    if (p === "equivalence") return [base.reflexive, base.symmetric, base.transitive];
    if (p === "partialOrder") return [base.reflexive, base.antisymmetric, base.transitive];
    if (p === "strictOrder") return [base.irreflexive, base.transitive, base.acyclic];
    if (p === "function") return [base.serial, base.functional];
    if (p === "graph") return [base.irreflexive, base.symmetric, base.connected];
    return [base.reflexive, base.irreflexive, base.symmetric, base.antisymmetric, base.transitive, base.serial, base.functional, base.acyclic, base.connected];
  }

  function sentenceReflexive() {
    return {
      id: "reflexive",
      name: "Reflexive",
      formula: "∀x R(x,x)",
      hint: "Every node has a loop.",
      check() {
        const n = state.nodes.length;
        for (let i = 0; i < n; i++) if (!hasEdge(i, i)) return { ok: false, witness: i };
        return { ok: true };
      },
      nudge() {
        const n = state.nodes.length;
        for (let i = 0; i < n; i++) {
          if (!hasEdge(i, i)) {
            setEdge(i, i, true);
            return { changed: true, message: `Added loop at ${label(i)}.` };
          }
        }
        return { changed: false, message: "Already reflexive." };
      },
    };
  }

  function sentenceIrreflexive() {
    return {
      id: "irreflexive",
      name: "Irreflexive",
      formula: "∀x ¬R(x,x)",
      hint: "No loops.",
      check() {
        const n = state.nodes.length;
        for (let i = 0; i < n; i++) if (hasEdge(i, i)) return { ok: false, witness: i };
        return { ok: true };
      },
      nudge() {
        const n = state.nodes.length;
        for (let i = 0; i < n; i++) {
          if (hasEdge(i, i)) {
            setEdge(i, i, false);
            return { changed: true, message: `Removed loop at ${label(i)}.` };
          }
        }
        return { changed: false, message: "No loops to remove." };
      },
    };
  }

  function sentenceSymmetric() {
    return {
      id: "symmetric",
      name: "Symmetric",
      formula: "∀x∀y (R(x,y) → R(y,x))",
      hint: "Every edge has its reverse.",
      check() {
        const n = state.nodes.length;
        if (!state.directed) return { ok: true };
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < n; j++) {
            if (hasEdge(i, j) && !hasEdge(j, i)) return { ok: false, witness: [i, j] };
          }
        }
        return { ok: true };
      },
      nudge() {
        const n = state.nodes.length;
        if (!state.directed) return { changed: false, message: "Undirected mode is already symmetric." };
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < n; j++) {
            if (hasEdge(i, j) && !hasEdge(j, i)) {
              setEdge(j, i, true);
              return { changed: true, message: `Added reverse edge ${label(j)}→${label(i)}.` };
            }
          }
        }
        return { changed: false, message: "Already symmetric." };
      },
    };
  }

  function sentenceAntisymmetric() {
    return {
      id: "antisymmetric",
      name: "Antisymmetric",
      formula: "∀x∀y ((R(x,y) ∧ R(y,x)) → x=y)",
      hint: "No two distinct nodes point at each other.",
      check() {
        const n = state.nodes.length;
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            if (hasEdge(i, j) && hasEdge(j, i)) return { ok: false, witness: [i, j] };
          }
        }
        return { ok: true };
      },
      nudge() {
        const n = state.nodes.length;
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            if (hasEdge(i, j) && hasEdge(j, i)) {
              // remove one direction, prefer keeping lower -> higher for a mild bias
              setEdge(j, i, false);
              return { changed: true, message: `Removed edge ${label(j)}→${label(i)}.` };
            }
          }
        }
        return { changed: false, message: "Already antisymmetric." };
      },
    };
  }

  function sentenceTransitive() {
    return {
      id: "transitive",
      name: "Transitive",
      formula: "∀x∀y∀z ((R(x,y) ∧ R(y,z)) → R(x,z))",
      hint: "Two steps imply one step.",
      check() {
        const n = state.nodes.length;
        for (let x = 0; x < n; x++) {
          for (let y = 0; y < n; y++) {
            if (!hasEdge(x, y)) continue;
            for (let z = 0; z < n; z++) {
              if (!hasEdge(y, z)) continue;
              if (!hasEdge(x, z)) return { ok: false, witness: [x, y, z] };
            }
          }
        }
        return { ok: true };
      },
      nudge() {
        const n = state.nodes.length;
        for (let x = 0; x < n; x++) {
          for (let y = 0; y < n; y++) {
            if (!hasEdge(x, y)) continue;
            for (let z = 0; z < n; z++) {
              if (!hasEdge(y, z)) continue;
              if (!hasEdge(x, z)) {
                setEdge(x, z, true);
                return { changed: true, message: `Added edge ${label(x)}→${label(z)}.` };
              }
            }
          }
        }
        return { changed: false, message: "Already transitive." };
      },
    };
  }

  function sentenceSerial() {
    return {
      id: "serial",
      name: "Serial",
      formula: "∀x ∃y R(x,y)",
      hint: "Every node has an outgoing edge.",
      check() {
        const n = state.nodes.length;
        if (n === 0) return { ok: true };
        for (let x = 0; x < n; x++) {
          let ok = false;
          for (let y = 0; y < n; y++) {
            if (hasEdge(x, y)) {
              ok = true;
              break;
            }
          }
          if (!ok) return { ok: false, witness: x };
        }
        return { ok: true };
      },
      nudge() {
        const n = state.nodes.length;
        if (n === 0) return { changed: false, message: "Add a node first." };
        for (let x = 0; x < n; x++) {
          let ok = false;
          for (let y = 0; y < n; y++) if (hasEdge(x, y)) ok = true;
          if (!ok) {
            const y = Math.floor(Math.random() * n);
            setEdge(x, y, true);
            return { changed: true, message: `Added edge ${label(x)}→${label(y)}.` };
          }
        }
        return { changed: false, message: "Already serial." };
      },
    };
  }

  function sentenceFunctional() {
    return {
      id: "functional",
      name: "Functional",
      formula: "∀x ∀y∀z ((R(x,y) ∧ R(x,z)) → y=z)",
      hint: "Each node points to at most one node.",
      check() {
        const n = state.nodes.length;
        for (let x = 0; x < n; x++) {
          let count = 0;
          for (let y = 0; y < n; y++) if (hasEdge(x, y)) count++;
          if (count > 1) return { ok: false, witness: x };
        }
        return { ok: true };
      },
      nudge() {
        const n = state.nodes.length;
        for (let x = 0; x < n; x++) {
          const ys = [];
          for (let y = 0; y < n; y++) if (hasEdge(x, y)) ys.push(y);
          if (ys.length > 1) {
            // keep first, remove one other
            const drop = ys[ys.length - 1];
            setEdge(x, drop, false);
            return { changed: true, message: `Removed edge ${label(x)}→${label(drop)}.` };
          }
        }
        return { changed: false, message: "Already functional." };
      },
    };
  }

  function sentenceAcyclic() {
    return {
      id: "acyclic",
      name: "Acyclic",
      formula: "No directed cycle",
      hint: "You cannot come back by following edges.",
      check() {
        const n = state.nodes.length;
        if (n <= 1) return { ok: true };
        if (!state.directed) {
          // undirected acyclic = forest: edges = nodes - components
          const { edges, components } = undirectedCounts();
          return edges <= n - components ? { ok: true } : { ok: false, witness: null };
        }
        const res = findDirectedCycle();
        return res ? { ok: false, witness: res } : { ok: true };
      },
      nudge() {
        if (!state.directed) {
          // remove one edge if there is a cycle
          const n = state.nodes.length;
          if (n <= 1) return { changed: false, message: "Too small to have a cycle." };
          const { edges, components } = undirectedCounts();
          if (edges <= n - components) return { changed: false, message: "Already acyclic." };
          const first = state.undirectedSet.values().next().value;
          if (first) {
            state.undirectedSet.delete(first);
            return { changed: true, message: "Removed one undirected edge." };
          }
          return { changed: false, message: "Nothing to remove." };
        }
        const cyc = findDirectedCycle();
        if (!cyc) return { changed: false, message: "Already acyclic." };
        const [a, b] = cyc;
        setEdge(a, b, false);
        return { changed: true, message: `Removed edge ${label(a)}→${label(b)}.` };
      },
    };
  }

  function sentenceConnected() {
    return {
      id: "connected",
      name: "Connected",
      formula: state.directed ? "Weakly connected" : "Connected",
      hint: "All nodes are in one piece (ignoring direction in directed mode).",
      check() {
        const n = state.nodes.length;
        if (n === 0) return { ok: true };
        const seen = new Set([0]);
        const q = [0];
        while (q.length) {
          const v = q.pop();
          for (let u = 0; u < n; u++) {
            if (u === v) continue;
            const adj = state.directed ? hasEdge(v, u) || hasEdge(u, v) : hasEdge(v, u);
            if (!adj) continue;
            if (!seen.has(u)) {
              seen.add(u);
              q.push(u);
            }
          }
        }
        return seen.size === n ? { ok: true } : { ok: false, witness: seen.size };
      },
      nudge() {
        const n = state.nodes.length;
        if (n <= 1) return { changed: false, message: "Too small to disconnect." };
        const comps = componentsUndirectedView();
        if (comps.length <= 1) return { changed: false, message: "Already connected." };
        // connect two components by adding an edge between representative nodes
        const a = comps[0][0];
        const b = comps[1][0];
        if (state.directed) {
          setEdge(a, b, true);
          return { changed: true, message: `Added edge ${label(a)}→${label(b)}.` };
        }
        setEdge(a, b, true);
        return { changed: true, message: `Added undirected edge ${label(a)} to ${label(b)}.` };
      },
    };
  }

  function componentsUndirectedView() {
    const n = state.nodes.length;
    const seen = new Array(n).fill(false);
    /** @type {number[][]} */
    const comps = [];
    for (let s = 0; s < n; s++) {
      if (seen[s]) continue;
      const comp = [];
      const q = [s];
      seen[s] = true;
      while (q.length) {
        const v = q.pop();
        comp.push(v);
        for (let u = 0; u < n; u++) {
          if (seen[u]) continue;
          const adj = state.directed ? hasEdge(v, u) || hasEdge(u, v) : hasEdge(v, u);
          if (!adj) continue;
          seen[u] = true;
          q.push(u);
        }
      }
      comps.push(comp);
    }
    return comps;
  }

  function undirectedCounts() {
    const n = state.nodes.length;
    const comps = componentsUndirectedView();
    let edges = 0;
    if (state.directed) {
      // count undirected edges in the weak view
      const seen = new Set();
      for (let i = 0; i < n; i++) {
        for (let j = i; j < n; j++) {
          if (i === j) continue;
          if (hasEdge(i, j) || hasEdge(j, i)) seen.add(ukey(i, j));
        }
      }
      edges = seen.size;
    } else {
      // ignore loops for forest test
      let c = 0;
      for (const p of state.undirectedSet) {
        const [aS, bS] = p.split(",");
        if (aS !== bS) c++;
      }
      edges = c;
    }
    return { edges, components: comps.length };
  }

  function findDirectedCycle() {
    const n = state.nodes.length;
    const color = new Array(n).fill(0); // 0 unvisited, 1 in stack, 2 done
    const parent = new Array(n).fill(-1);
    for (let s = 0; s < n; s++) {
      if (color[s] !== 0) continue;
      const stack = [[s, 0]];
      parent[s] = -1;
      while (stack.length) {
        const top = stack[stack.length - 1];
        const v = top[0];
        if (color[v] === 0) color[v] = 1;
        let progressed = false;
        for (let u = top[1]; u < n; u++) {
          top[1] = u + 1;
          if (!hasEdge(v, u)) continue;
          if (u === v) return [v, v];
          if (color[u] === 0) {
            parent[u] = v;
            stack.push([u, 0]);
            progressed = true;
            break;
          }
          if (color[u] === 1) {
            // found back edge v -> u
            return [v, u];
          }
        }
        if (!progressed) {
          color[v] = 2;
          stack.pop();
        }
      }
    }
    return null;
  }

  function nudgeOnce() {
    const p = presetEl.value;
    const list = sentencesForPreset(p);
    for (const s of list) {
      const res = s.check();
      if (!res.ok) {
        const out = s.nudge();
        if (out.changed) {
          requestRecalc();
          scheduleSave();
          beep("tap");
        } else {
          beep("bad");
        }
        theoryStatusEl.textContent = out.message;
        return;
      }
    }
    theoryStatusEl.textContent = "All sentences in this preset are already true.";
    beep("win");
  }

  function updateUI() {
    toggleDirectedEl.checked = state.directed;
    toggleSoundEl.checked = state.sound;

    const p = presetEl.value;
    const list = sentencesForPreset(p);
    const n = state.nodes.length;
    const m = edgeCount();

    sentencesEl.innerHTML = "";
    let allOk = true;
    for (const s of list) {
      const res = s.check();
      if (!res.ok) allOk = false;
      sentencesEl.appendChild(renderSentence(s, res.ok));
    }

    const modeLine = state.directed ? "Directed relation" : "Undirected relation";
    const presetName = presetEl.selectedOptions[0]?.textContent || "Preset";
    const sel = state.selected === null ? "none" : label(state.selected);
    const from = state.shiftFrom === null ? "none" : label(state.shiftFrom);

    let msg = `${modeLine}. Nodes: ${n}. Edges: ${m}. Preset: ${presetName}.`;
    msg += ` Selected: ${sel}.`;
    if (state.shiftFrom !== null) msg += ` Edge source: ${from}.`;
    if (n > 20) msg += " Larger domains make transitivity slower.";

    if (allOk && list.length) msg += " All true.";
    if (!list.length) msg += " No sentences selected.";

    theoryStatusEl.textContent = msg;

    if (!state.lastAllOk && allOk && list.length) beep("win");
    state.lastAllOk = allOk && list.length;

    requestDraw();
  }

  function edgeCount() {
    if (state.directed) return state.edgeSet.size;
    return state.undirectedSet.size;
  }

  function renderSentence(s, ok) {
    const wrap = document.createElement("div");
    wrap.className = "sentence";
    const chip = document.createElement("div");
    chip.className = `chip ${ok ? "ok" : "bad"}`;
    chip.textContent = ok ? "true" : "false";
    const text = document.createElement("div");
    text.className = "sentenceText";
    const name = document.createElement("div");
    name.className = "name";
    name.textContent = s.name;
    const formula = document.createElement("div");
    formula.className = "formula";
    formula.textContent = s.formula;
    const hint = document.createElement("div");
    hint.className = "hint";
    hint.textContent = s.hint;
    text.appendChild(name);
    text.appendChild(formula);
    text.appendChild(hint);
    wrap.appendChild(chip);
    wrap.appendChild(text);
    return wrap;
  }

  // Drawing
  function draw() {
    resizeCanvasToDisplaySize();
    const dpr = DPR();
    const w = canvas.width;
    const h = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#05070c";
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.scale(dpr, dpr);
    drawGrid(canvas.clientWidth, canvas.clientHeight);
    drawEdges();
    drawNodes();
    ctx.restore();
  }

  function drawGrid(w, h) {
    const step = 28;
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.beginPath();
    for (let x = 0.5; x < w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = 0.5; y < h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.strokeStyle = "rgba(138,169,255,0.08)";
    ctx.beginPath();
    const step2 = step * 4;
    for (let x = 0.5; x < w; x += step2) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = 0.5; y < h; y += step2) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
  }

  function drawEdges() {
    const n = state.nodes.length;
    ctx.lineWidth = EDGE_W;
    ctx.strokeStyle = "rgba(138,169,255,0.66)";
    ctx.fillStyle = "rgba(138,169,255,0.66)";

    if (state.directed) {
      for (const e of state.edgeSet) {
        const [iS, jS] = e.split(",");
        const i = Number(iS);
        const j = Number(jS);
        if (i < 0 || j < 0 || i >= n || j >= n) continue;
        const a = state.nodes[i];
        const b = state.nodes[j];
        if (!a || !b) continue;
        if (i === j) {
          drawLoop(a.x, a.y, i === state.selected);
        } else {
          drawArrow(a.x, a.y, b.x, b.y, i === state.shiftFrom);
        }
      }
    } else {
      for (const p of state.undirectedSet) {
        const [aS, bS] = p.split(",");
        const i = Number(aS);
        const j = Number(bS);
        if (i < 0 || j < 0 || i >= n || j >= n) continue;
        const a = state.nodes[i];
        const b = state.nodes[j];
        if (!a || !b) continue;
        if (i === j) {
          drawLoop(a.x, a.y, i === state.selected);
        } else {
          drawLine(a.x, a.y, b.x, b.y);
        }
      }
    }
  }

  function drawLine(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    const ax = x1 + ux * (NODE_R + 2);
    const ay = y1 + uy * (NODE_R + 2);
    const bx = x2 - ux * (NODE_R + 2);
    const by = y2 - uy * (NODE_R + 2);

    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }

  function drawArrow(x1, y1, x2, y2, highlight) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    const ax = x1 + ux * (NODE_R + 2);
    const ay = y1 + uy * (NODE_R + 2);
    const bx = x2 - ux * (NODE_R + 8);
    const by = y2 - uy * (NODE_R + 8);

    ctx.save();
    if (highlight) {
      ctx.strokeStyle = "rgba(255,211,106,0.72)";
      ctx.fillStyle = "rgba(255,211,106,0.72)";
    }

    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();

    const head = 10;
    const px = -uy;
    const py = ux;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - ux * head + px * (head * 0.58), by - uy * head + py * (head * 0.58));
    ctx.lineTo(bx - ux * head - px * (head * 0.58), by - uy * head - py * (head * 0.58));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawLoop(x, y, selected) {
    ctx.save();
    if (selected) ctx.strokeStyle = "rgba(255,211,106,0.72)";
    ctx.beginPath();
    ctx.arc(x + NODE_R * 0.78, y - NODE_R * 0.78, LOOP_R, Math.PI * 0.05, Math.PI * 1.75);
    ctx.stroke();
    // arrow head on loop
    const angle = Math.PI * 0.05;
    const hx = x + NODE_R * 0.78 + Math.cos(angle) * LOOP_R;
    const hy = y - NODE_R * 0.78 + Math.sin(angle) * LOOP_R;
    const tx = -Math.sin(angle);
    const ty = Math.cos(angle);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx - Math.cos(angle) * 10 + tx * 6, hy - Math.sin(angle) * 10 + ty * 6);
    ctx.lineTo(hx - Math.cos(angle) * 10 - tx * 6, hy - Math.sin(angle) * 10 - ty * 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawNodes() {
    const n = state.nodes.length;
    for (let i = 0; i < n; i++) {
      const p = state.nodes[i];
      const selected = i === state.selected;
      const asFrom = i === state.shiftFrom;
      const r = NODE_R;
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      const g = ctx.createRadialGradient(p.x - 6, p.y - 8, 2, p.x, p.y, r + 10);
      g.addColorStop(0, "rgba(255,255,255,0.22)");
      g.addColorStop(1, "rgba(255,255,255,0.06)");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = selected ? 3 : 1.5;
      ctx.strokeStyle = selected
        ? "rgba(255,211,106,0.78)"
        : asFrom
          ? "rgba(102,246,182,0.66)"
          : "rgba(255,255,255,0.14)";
      ctx.stroke();

      // label
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.font = "12px " + getComputedStyle(document.documentElement).getPropertyValue("--mono");
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label(i), p.x, p.y + 0.5);
      ctx.restore();
    }
  }

  // Storage
  function persistToStorage() {
    const payload = {
      v: 1,
      directed: state.directed,
      sound: state.sound,
      preset: presetEl.value,
      nodes: state.nodes.map((p) => ({ x: round2(p.x), y: round2(p.y) })),
      edges: serializeEdges(),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function serializeEdges() {
    if (state.directed) {
      const out = [];
      for (const e of state.edgeSet) {
        const [iS, jS] = e.split(",");
        out.push([Number(iS), Number(jS)]);
      }
      return out;
    }
    const out = [];
    for (const p of state.undirectedSet) {
      const [aS, bS] = p.split(",");
      out.push([Number(aS), Number(bS)]);
    }
    return out;
  }

  function hydrateFromStorage() {
    const raw = safeParse(localStorage.getItem(STORAGE_KEY));
    if (!raw || raw.v !== 1) {
      seedDefault();
      return;
    }
    state.nodes = Array.isArray(raw.nodes) ? raw.nodes.filter(isPoint).slice(0, 32) : [];
    state.sound = !!raw.sound;
    const directed = !!raw.directed;
    const p = typeof raw.preset === "string" ? raw.preset : "none";
    presetEl.value = p;
    state.lastPreset = p;
    setDirected(directed);
    clearEdges();
    const edges = Array.isArray(raw.edges) ? raw.edges : [];
    for (const pair of edges) {
      if (!Array.isArray(pair) || pair.length !== 2) continue;
      const i = pair[0] | 0;
      const j = pair[1] | 0;
      if (i < 0 || j < 0 || i >= state.nodes.length || j >= state.nodes.length) continue;
      setEdge(i, j, true);
    }
    toggleSoundEl.checked = state.sound;
    applyPresetSideEffects(presetEl.value);
    requestRecalc();
  }

  function seedDefault() {
    state.directed = true;
    state.sound = false;
    presetEl.value = "none";
    toggleDirectedEl.checked = state.directed;
    toggleSoundEl.checked = state.sound;
    state.nodes = [];
    state.edgeSet = new Set();
    state.undirectedSet = new Set();

    const w = canvas.clientWidth || 720;
    const h = canvas.clientHeight || 480;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = Math.min(w, h) * 0.22;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      state.nodes.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
    state.selected = 0;
    state.shiftFrom = null;
    requestRecalc();
    scheduleSave();
  }

  function resetAll() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    seedDefault();
  }

  // Utility
  function label(i) {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    if (i < alphabet.length) return alphabet[i];
    return "N" + String(i);
  }
  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }
  function round2(x) {
    return Math.round(x * 100) / 100;
  }
  function isPoint(p) {
    return p && typeof p.x === "number" && typeof p.y === "number" && isFinite(p.x) && isFinite(p.y);
  }
  function safeParse(s) {
    if (!s) return null;
    try {
      return JSON.parse(s);
    } catch {
      return null;
    }
  }
  function mustGet(id) {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing element #${id}`);
    return el;
  }
})();
