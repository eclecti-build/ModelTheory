(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

  const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));

  const elFormula = /** @type {HTMLInputElement} */ ($("#formula"));
  const elApply = /** @type {HTMLButtonElement} */ ($("#apply"));
  const elRandomize = /** @type {HTMLButtonElement} */ ($("#randomize"));
  const elClear = /** @type {HTMLButtonElement} */ ($("#clear"));
  const elHelp = /** @type {HTMLButtonElement} */ ($("#help"));
  const elOverlay = /** @type {HTMLDivElement} */ ($("#overlay"));
  const elCloseHelp = /** @type {HTMLButtonElement} */ ($("#closeHelp"));
  const elStatus = $("#status");

  const elSelId = $("#selId");
  const elSelHolds = $("#selHolds");
  const elChips = $("#chips");
  const elSelHint = $("#selHint");

  const STORAGE_KEY = "6mh-4xv:modal-weather:v1";

  const DPR = () => Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const TAU = Math.PI * 2;

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const dist2 = (ax, ay, bx, by) => {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  };

  /** @typedef {{id:string,x:number,y:number,props:{p:boolean,q:boolean,r:boolean}}} World */
  /** @typedef {{from:string,to:string}} Edge */

  /** @type {World[]} */
  let worlds = [];
  /** @type {Edge[]} */
  let edges = [];
  let idSeq = 1;

  /** @type {string|null} */
  let selectedId = null;

  /** @type {{sourceId:string, x:number, y:number, active:boolean}} */
  let linkDrag = { sourceId: "", x: 0, y: 0, active: false };

  /** @type {{id:string, offsetX:number, offsetY:number, active:boolean}} */
  let nodeDrag = { id: "", offsetX: 0, offsetY: 0, active: false };

  /** @type {{ast:any|null, ok:boolean, error:string}} */
  let currentFormula = { ast: null, ok: true, error: "" };

  /** @type {Map<string, boolean>} */
  let holds = new Map();

  /** @type {Map<string, string[]>} */
  let succ = new Map();

  /** @type {{ctx: AudioContext|null, enabled:boolean, last:number}} */
  let audio = { ctx: null, enabled: true, last: 0 };

  function setStatus(msg) {
    elStatus.textContent = msg;
  }

  function saveState() {
    try {
      const payload = {
        idSeq,
        worlds,
        edges,
        selectedId,
        formula: elFormula.value,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.worlds) || !Array.isArray(parsed.edges)) return false;
      worlds = parsed.worlds
        .filter((w) => w && typeof w.id === "string")
        .map((w) => ({
          id: w.id,
          x: Number(w.x) || 0,
          y: Number(w.y) || 0,
          props: {
            p: !!(w.props && w.props.p),
            q: !!(w.props && w.props.q),
            r: !!(w.props && w.props.r),
          },
        }));
      edges = parsed.edges
        .filter((e) => e && typeof e.from === "string" && typeof e.to === "string")
        .map((e) => ({ from: e.from, to: e.to }));
      idSeq = Math.max(1, Number(parsed.idSeq) || 1);
      selectedId = typeof parsed.selectedId === "string" ? parsed.selectedId : null;
      if (typeof parsed.formula === "string" && parsed.formula.trim()) elFormula.value = parsed.formula;
      return true;
    } catch {
      return false;
    }
  }

  function worldById(id) {
    return worlds.find((w) => w.id === id) || null;
  }

  function nextId() {
    const id = `w${idSeq}`;
    idSeq += 1;
    return id;
  }

  function addWorld(x, y) {
    const id = nextId();
    worlds.push({
      id,
      x,
      y,
      props: { p: false, q: false, r: false },
    });
    selectWorld(id);
    rebuildSucc();
    recomputeHolds();
    saveState();
    return id;
  }

  function deleteWorld(id) {
    const idx = worlds.findIndex((w) => w.id === id);
    if (idx === -1) return;
    worlds.splice(idx, 1);
    edges = edges.filter((e) => e.from !== id && e.to !== id);
    if (selectedId === id) selectedId = null;
    rebuildSucc();
    recomputeHolds();
    updatePanel();
    saveState();
  }

  function hasEdge(a, b) {
    return edges.some((e) => e.from === a && e.to === b);
  }

  function addEdge(a, b) {
    if (!a || !b || a === b) return;
    if (!worldById(a) || !worldById(b)) return;
    if (hasEdge(a, b)) return;
    edges.push({ from: a, to: b });
    rebuildSucc();
    recomputeHolds();
    saveState();
  }

  function rebuildSucc() {
    succ = new Map();
    for (const w of worlds) succ.set(w.id, []);
    for (const e of edges) {
      const arr = succ.get(e.from);
      if (!arr) continue;
      arr.push(e.to);
    }
  }

  function selectWorld(id) {
    selectedId = id;
    updatePanel();
    saveState();
  }

  function toggleProp(id, prop) {
    const w = worldById(id);
    if (!w) return;
    w.props[prop] = !w.props[prop];
    recomputeHolds();
    updatePanel();
    saveState();
    playTick();
  }

  function clearAll() {
    worlds = [];
    edges = [];
    selectedId = null;
    idSeq = 1;
    rebuildSucc();
    recomputeHolds();
    updatePanel();
    saveState();
    setStatus("Cleared.");
  }

  function randomize() {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const n = 7 + Math.floor(Math.random() * 5);
    worlds = [];
    edges = [];
    selectedId = null;
    idSeq = 1;
    for (let i = 0; i < n; i++) {
      const id = nextId();
      worlds.push({
        id,
        x: (0.08 + Math.random() * 0.78) * w,
        y: (0.12 + Math.random() * 0.76) * h,
        props: { p: Math.random() < 0.35, q: Math.random() < 0.35, r: Math.random() < 0.25 },
      });
    }
    const m = n + Math.floor(Math.random() * n * 1.5);
    for (let i = 0; i < m; i++) {
      const a = worlds[Math.floor(Math.random() * worlds.length)].id;
      const b = worlds[Math.floor(Math.random() * worlds.length)].id;
      if (a !== b && !hasEdge(a, b)) edges.push({ from: a, to: b });
    }
    rebuildSucc();
    recomputeHolds();
    selectWorld(worlds[0]?.id || null);
    saveState();
    setStatus("Random frame generated.");
    playChord();
  }

  function updatePanel() {
    if (!selectedId) {
      elSelId.textContent = "none";
      elSelHolds.textContent = "-";
      elChips.innerHTML = "";
      elSelHint.textContent = "Click a world to select it.";
      return;
    }
    const w = worldById(selectedId);
    if (!w) {
      elSelId.textContent = "none";
      elSelHolds.textContent = "-";
      elChips.innerHTML = "";
      elSelHint.textContent = "Click a world to select it.";
      return;
    }
    elSelId.textContent = w.id;
    const h = holds.get(w.id);
    elSelHolds.textContent = typeof h === "boolean" ? (h ? "true" : "false") : "-";
    elSelHolds.style.color = h ? "rgba(184,255,143,0.9)" : "rgba(255,111,145,0.9)";
    elSelHint.textContent = "Click chips or press P/Q/R to toggle.";

    const mk = (prop, label) => {
      const btn = document.createElement("button");
      btn.className = `chip ${prop} ${w.props[prop] ? "on" : ""}`;
      btn.type = "button";
      btn.textContent = label;
      btn.addEventListener("click", () => toggleProp(w.id, prop));
      return btn;
    };
    elChips.innerHTML = "";
    elChips.appendChild(mk("p", "p"));
    elChips.appendChild(mk("q", "q"));
    elChips.appendChild(mk("r", "r"));
  }

  // ---- Modal formula parsing and evaluation ----

  /** @typedef {{type:string, value?:string}} Tok */

  function tokenize(input) {
    /** @type {Tok[]} */
    const t = [];
    let i = 0;
    const s = input;
    const isAlpha = (c) => /[A-Za-z]/.test(c);

    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) {
        i += 1;
        continue;
      }
      if (c === "(" || c === ")" || c === "&" || c === "|" || c === "!") {
        t.push({ type: c });
        i += 1;
        continue;
      }
      if (c === "-" && s[i + 1] === ">") {
        t.push({ type: "->" });
        i += 2;
        continue;
      }
      if (c === "[" && s[i + 1] === "]") {
        t.push({ type: "BOX" });
        i += 2;
        continue;
      }
      if (c === "<" && s[i + 1] === ">") {
        t.push({ type: "DIA" });
        i += 2;
        continue;
      }
      if (isAlpha(c)) {
        let j = i + 1;
        while (j < s.length && /[A-Za-z0-9_]/.test(s[j])) j += 1;
        const word = s.slice(i, j);
        t.push({ type: "ID", value: word });
        i = j;
        continue;
      }
      throw new Error(`Unexpected character "${c}" at ${i + 1}`);
    }
    t.push({ type: "EOF" });
    return t;
  }

  let nodeIdSeq = 1;
  function astId() {
    nodeIdSeq += 1;
    return nodeIdSeq;
  }

  function parseFormula(input) {
    nodeIdSeq = 1;
    const tokens = tokenize(input);
    let p = 0;
    const peek = () => tokens[p];
    const eat = (type) => {
      const tok = tokens[p];
      if (tok.type !== type) throw new Error(`Expected ${type}, got ${tok.type}`);
      p += 1;
      return tok;
    };
    const match = (type) => peek().type === type;

    const parsePrimary = () => {
      if (match("(")) {
        eat("(");
        const x = parseImp();
        eat(")");
        return x;
      }
      if (match("ID")) {
        const w = eat("ID").value || "";
        const lw = w.toLowerCase();
        if (lw === "true") return { t: "const", v: true, _id: astId() };
        if (lw === "false") return { t: "const", v: false, _id: astId() };
        if (lw !== "p" && lw !== "q" && lw !== "r") {
          throw new Error(`Unknown atom "${w}". Use p, q, r, true, false.`);
        }
        return { t: "atom", name: lw, _id: astId() };
      }
      throw new Error(`Expected atom or "(", got ${peek().type}`);
    };

    const parseUnary = () => {
      if (match("!")) {
        eat("!");
        return { t: "not", a: parseUnary(), _id: astId() };
      }
      if (match("BOX")) {
        eat("BOX");
        return { t: "box", a: parseUnary(), _id: astId() };
      }
      if (match("DIA")) {
        eat("DIA");
        return { t: "dia", a: parseUnary(), _id: astId() };
      }
      return parsePrimary();
    };

    const parseAnd = () => {
      let left = parseUnary();
      while (match("&")) {
        eat("&");
        left = { t: "and", a: left, b: parseUnary(), _id: astId() };
      }
      return left;
    };

    const parseOr = () => {
      let left = parseAnd();
      while (match("|")) {
        eat("|");
        left = { t: "or", a: left, b: parseAnd(), _id: astId() };
      }
      return left;
    };

    const parseImp = () => {
      let left = parseOr();
      if (match("->")) {
        eat("->");
        const right = parseImp();
        return { t: "imp", a: left, b: right, _id: astId() };
      }
      return left;
    };

    const root = parseImp();
    if (!match("EOF")) throw new Error(`Unexpected token ${peek().type}`);
    return root;
  }

  function evalAt(node, wid, memo) {
    const key = `${node._id}|${wid}`;
    if (memo.has(key)) return memo.get(key);
    let out = false;
    switch (node.t) {
      case "const":
        out = !!node.v;
        break;
      case "atom": {
        const w = worldById(wid);
        out = !!(w && w.props && w.props[node.name]);
        break;
      }
      case "not":
        out = !evalAt(node.a, wid, memo);
        break;
      case "and":
        out = evalAt(node.a, wid, memo) && evalAt(node.b, wid, memo);
        break;
      case "or":
        out = evalAt(node.a, wid, memo) || evalAt(node.b, wid, memo);
        break;
      case "imp":
        out = !evalAt(node.a, wid, memo) || evalAt(node.b, wid, memo);
        break;
      case "box": {
        const s = succ.get(wid) || [];
        out = true;
        for (const v of s) {
          if (!evalAt(node.a, v, memo)) {
            out = false;
            break;
          }
        }
        break;
      }
      case "dia": {
        const s = succ.get(wid) || [];
        out = false;
        for (const v of s) {
          if (evalAt(node.a, v, memo)) {
            out = true;
            break;
          }
        }
        break;
      }
      default:
        out = false;
    }
    memo.set(key, out);
    return out;
  }

  function recomputeHolds() {
    holds = new Map();
    if (!currentFormula.ast) {
      for (const w of worlds) holds.set(w.id, false);
      updatePanel();
      return;
    }
    const memo = new Map();
    for (const w of worlds) {
      holds.set(w.id, evalAt(currentFormula.ast, w.id, memo));
    }
    updatePanel();
  }

  function applyFormula() {
    const raw = elFormula.value || "";
    const s = raw.trim();
    if (!s) {
      currentFormula = { ast: null, ok: false, error: "Empty formula." };
      setStatus("Type a formula first.");
      recomputeHolds();
      return;
    }
    try {
      const ast = parseFormula(s);
      currentFormula = { ast, ok: true, error: "" };
      rebuildSucc();
      recomputeHolds();
      const total = worlds.length;
      const yes = [...holds.values()].filter(Boolean).length;
      setStatus(`OK. ${yes}/${total} worlds satisfy.`);
      saveState();
      playChord();
    } catch (err) {
      currentFormula = { ast: null, ok: false, error: err instanceof Error ? err.message : String(err) };
      setStatus(`Parse error: ${currentFormula.error}`);
      recomputeHolds();
    }
  }

  // ---- Audio (optional, polite) ----

  function ensureAudio() {
    if (!audio.enabled) return null;
    if (audio.ctx) return audio.ctx;
    try {
      audio.ctx = new (window.AudioContext || window.webkitAudioContext)();
      return audio.ctx;
    } catch {
      audio.enabled = false;
      return null;
    }
  }

  function playTick() {
    const now = performance.now();
    if (now - audio.last < 60) return;
    audio.last = now;
    const ac = ensureAudio();
    if (!ac) return;
    if (ac.state === "suspended") ac.resume().catch(() => {});
    const t0 = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "triangle";
    o.frequency.value = 520 + Math.random() * 60;
    g.gain.setValueAtTime(0.0, t0);
    g.gain.linearRampToValueAtTime(0.06, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
    o.connect(g);
    g.connect(ac.destination);
    o.start(t0);
    o.stop(t0 + 0.16);
  }

  function playChord() {
    const ac = ensureAudio();
    if (!ac) return;
    if (ac.state === "suspended") ac.resume().catch(() => {});
    const total = Math.max(1, worlds.length);
    const yes = [...holds.values()].filter(Boolean).length;
    const ratio = yes / total;
    const base = 140 + ratio * 180;
    const freqs = [1, 1.25, 1.5, 2].map((k) => base * k);

    const t0 = ac.currentTime;
    const master = ac.createGain();
    master.gain.setValueAtTime(0.0001, t0);
    master.gain.exponentialRampToValueAtTime(0.07, t0 + 0.03);
    master.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);

    const filt = ac.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.setValueAtTime(900 + ratio * 1200, t0);
    filt.Q.value = 0.9;

    master.connect(filt);
    filt.connect(ac.destination);

    for (let i = 0; i < freqs.length; i++) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = i % 2 === 0 ? "sine" : "triangle";
      o.frequency.value = freqs[i];
      g.gain.value = 0.16 / freqs.length;
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + 0.62);
    }
  }

  // ---- Canvas + interaction ----

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = DPR();
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function hitWorld(x, y) {
    const r = 18;
    for (let i = worlds.length - 1; i >= 0; i--) {
      const w = worlds[i];
      if (dist2(x, y, w.x, w.y) <= r * r) return w;
    }
    return null;
  }

  function pointerPos(ev) {
    const rect = canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    const { x, y } = pointerPos(ev);
    const w = hitWorld(x, y);
    if (ev.shiftKey && w) {
      linkDrag = { sourceId: w.id, x, y, active: true };
      selectWorld(w.id);
      playTick();
      return;
    }
    if (w) {
      nodeDrag = { id: w.id, offsetX: x - w.x, offsetY: y - w.y, active: true };
      selectWorld(w.id);
      playTick();
      return;
    }
    addWorld(x, y);
    playTick();
  });

  canvas.addEventListener("pointermove", (ev) => {
    const { x, y } = pointerPos(ev);
    if (nodeDrag.active) {
      const w = worldById(nodeDrag.id);
      if (w) {
        w.x = x - nodeDrag.offsetX;
        w.y = y - nodeDrag.offsetY;
        saveState();
      }
      return;
    }
    if (linkDrag.active) {
      linkDrag.x = x;
      linkDrag.y = y;
    }
  });

  function endPointer(ev) {
    if (nodeDrag.active) {
      nodeDrag.active = false;
      return;
    }
    if (linkDrag.active) {
      const { x, y } = pointerPos(ev);
      const w = hitWorld(x, y);
      if (w && w.id !== linkDrag.sourceId) addEdge(linkDrag.sourceId, w.id);
      linkDrag.active = false;
      return;
    }
  }

  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      if (!elOverlay.hidden) hideHelp();
      return;
    }
    if (!selectedId) return;
    if (ev.key === "Backspace" || ev.key === "Delete") {
      ev.preventDefault();
      deleteWorld(selectedId);
      playTick();
      return;
    }
    const k = ev.key.toLowerCase();
    if (k === "p" || k === "q" || k === "r") {
      if (document.activeElement === elFormula) return;
      toggleProp(selectedId, k);
      return;
    }
  });

  elFormula.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      applyFormula();
    }
  });

  elApply.addEventListener("click", () => applyFormula());
  elRandomize.addEventListener("click", () => randomize());
  elClear.addEventListener("click", () => clearAll());

  let helpBound = false;
  function bindHelpOnce() {
    if (helpBound) return;
    helpBound = true;
    const buttons = /** @type {NodeListOf<HTMLButtonElement>} */ (elOverlay.querySelectorAll("button.ex"));
    for (const b of buttons) {
      b.addEventListener("click", () => {
        const ex = b.getAttribute("data-ex");
        if (ex) elFormula.value = ex;
        applyFormula();
        hideHelp();
      });
    }
  }

  function showHelp() {
    bindHelpOnce();
    elOverlay.hidden = false;
  }

  function hideHelp() {
    elOverlay.hidden = true;
  }

  elHelp.addEventListener("click", () => showHelp());
  elCloseHelp.addEventListener("click", () => hideHelp());
  elOverlay.addEventListener("click", (ev) => {
    if (ev.target === elOverlay) hideHelp();
  });

  // ---- Rendering ----

  /** @type {{x:number,y:number,vx:number,vy:number,a:number}[]} */
  const mist = [];

  function initMist() {
    mist.length = 0;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const n = 110;
    for (let i = 0; i < n; i++) {
      mist.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() * 2 - 1) * 18,
        vy: (Math.random() * 2 - 1) * 10,
        a: 0.06 + Math.random() * 0.14,
      });
    }
  }

  function drawArrow(ax, ay, bx, by, col, alpha) {
    const dx = bx - ax;
    const dy = by - ay;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    const pad = 18;
    const sx = ax + ux * pad;
    const sy = ay + uy * pad;
    const ex = bx - ux * pad;
    const ey = by - uy * pad;
    ctx.strokeStyle = col;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const ah = 8;
    const aw = 6;
    const px = -uy;
    const py = ux;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - ux * ah + px * aw, ey - uy * ah + py * aw);
    ctx.lineTo(ex - ux * ah - px * aw, ey - uy * ah - py * aw);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawWorld(w, t) {
    const ok = holds.get(w.id);
    const isSel = selectedId === w.id;
    const r = 16;
    const pulse = 1 + (isSel ? 0.06 * Math.sin(t * 2.1) : 0);

    const glow = ok ? 0.85 : 0.18;
    ctx.save();
    ctx.translate(w.x, w.y);

    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 18 * pulse);
    grad.addColorStop(0, `rgba(233,233,242,${0.16 + glow * 0.16})`);
    grad.addColorStop(1, `rgba(10,10,20,${0.95})`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r * pulse, 0, TAU);
    ctx.fill();

    ctx.lineWidth = isSel ? 2.2 : 1.4;
    ctx.strokeStyle = ok
      ? "rgba(184,255,143,0.65)"
      : "rgba(255,255,255,0.18)";
    ctx.beginPath();
    ctx.arc(0, 0, r * pulse, 0, TAU);
    ctx.stroke();

    // Weather hints: small arcs
    const arc = (on, col, a0, a1) => {
      if (!on) return;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.18, a0, a1);
      ctx.stroke();
    };
    arc(w.props.p, "rgba(255,184,107,0.9)", -0.1, 1.25);
    arc(w.props.q, "rgba(123,212,255,0.9)", 1.5, 2.65);
    arc(w.props.r, "rgba(215,178,255,0.9)", 2.85, 4.05);

    ctx.fillStyle = ok ? "rgba(233,233,242,0.95)" : "rgba(233,233,242,0.6)";
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(w.id, 0, 0);

    ctx.restore();
  }

  function stepMist(dt) {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const total = Math.max(1, worlds.length);
    const yes = [...holds.values()].filter(Boolean).length;
    const ratio = yes / total;
    const windX = 12 + ratio * 24;
    const windY = -4 + ratio * 8;

    for (const p of mist) {
      p.x += (p.vx + windX) * dt;
      p.y += (p.vy + windY) * dt;
      if (p.x < -60) p.x = w + 60;
      if (p.x > w + 60) p.x = -60;
      if (p.y < -60) p.y = h + 60;
      if (p.y > h + 60) p.y = -60;
    }
  }

  function drawMist() {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of mist) {
      ctx.globalAlpha = p.a;
      ctx.fillStyle = "rgba(123,212,255,1)";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 22, 10, 0.4, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  let lastRenderMs = performance.now();
  function render(t, nowMs) {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;

    const dt = clamp((nowMs - lastRenderMs) / 1000, 0, 0.05);
    lastRenderMs = nowMs;
    stepMist(dt);

    // base
    ctx.fillStyle = "#050510";
    ctx.fillRect(0, 0, w, h);

    // mist
    drawMist();

    // edges
    for (const e of edges) {
      const a = worldById(e.from);
      const b = worldById(e.to);
      if (!a || !b) continue;
      const aOk = holds.get(a.id);
      const col = aOk ? "rgba(123,212,255,0.85)" : "rgba(233,233,242,0.45)";
      const alpha = aOk ? 0.55 : 0.26;
      drawArrow(a.x, a.y, b.x, b.y, col, alpha);
    }

    // link preview
    if (linkDrag.active) {
      const a = worldById(linkDrag.sourceId);
      if (a) drawArrow(a.x, a.y, linkDrag.x, linkDrag.y, "rgba(255,255,255,0.65)", 0.32);
    }

    // worlds
    for (const ww of worlds) drawWorld(ww, t);

    requestAnimationFrame((tt) => render(tt / 1000, tt));
  }

  // ---- Boot ----

  function ensureSomeWorlds() {
    if (worlds.length) return;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const a = addWorld(w * 0.28, h * 0.42);
    const b = addWorld(w * 0.48, h * 0.32);
    const c = addWorld(w * 0.44, h * 0.62);
    const d = addWorld(w * 0.66, h * 0.44);
    addEdge(a, b);
    addEdge(b, c);
    addEdge(c, d);
    addEdge(d, b);
    const wa = worldById(a);
    const wb = worldById(b);
    const wc = worldById(c);
    if (wa) wa.props.p = true;
    if (wb) wb.props.q = true;
    if (wc) wc.props.p = true;
    if (wc) wc.props.r = true;
    rebuildSucc();
  }

  function boot() {
    resize();
    initMist();

    const loaded = loadState();
    if (!loaded) setStatus("Ready.");
    rebuildSucc();
    ensureSomeWorlds();

    applyFormula();
    updatePanel();
    const start = performance.now();
    lastRenderMs = start;
    render(start / 1000, start);
  }

  window.addEventListener("resize", () => {
    resize();
    initMist();
  });

  // First user gesture may be needed for audio, so warm it up on any click.
  window.addEventListener(
    "pointerdown",
    () => {
      ensureAudio();
    },
    { once: true }
  );

  boot();
})();
