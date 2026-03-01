(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

  const canvas = /** @type {HTMLCanvasElement} */ ($("#world"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));

  const ui = {
    formula: /** @type {HTMLTextAreaElement} */ ($("#formula")),
    truth: $("#truth"),
    freevars: $("#freevars"),
    randomize: /** @type {HTMLButtonElement} */ ($("#randomize")),
    step: /** @type {HTMLButtonElement} */ ($("#step")),
    run: /** @type {HTMLButtonElement} */ ($("#run")),
    sound: /** @type {HTMLButtonElement} */ ($("#sound")),
    n: /** @type {HTMLInputElement} */ ($("#n")),
    rd: /** @type {HTMLInputElement} */ ($("#rd")),
    pd: /** @type {HTMLInputElement} */ ($("#pd")),
    nVal: $("#nVal"),
    rdVal: $("#rdVal"),
    pdVal: $("#pdVal"),
  };

  const VAR_COLORS = {
    x: "#ff6b9a",
    y: "#6df2c1",
    z: "#7aa2ff",
    w: "#ffd166",
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function rand() {
      t += 0x6d2b79f5;
      let x = t;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function fmtNum(x, digits = 2) {
    if (!Number.isFinite(x)) return "0";
    return x.toFixed(digits);
  }

  function resize() {
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    state.view.dpr = dpr;
    state.view.w = w;
    state.view.h = h;
  }

  function tokenize(input) {
    const s = input;
    /** @type {{type:string, value?:string}[]} */
    const tokens = [];
    let i = 0;
    const isSpace = (c) => c === " " || c === "\n" || c === "\t" || c === "\r";
    const isAlpha = (c) => (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || c === "_";
    const isDigit = (c) => c >= "0" && c <= "9";

    const push = (type, value) => tokens.push(value === undefined ? { type } : { type, value });

    while (i < s.length) {
      const c = s[i];
      if (isSpace(c)) {
        i++;
        continue;
      }
      if (c === "(" || c === ")" || c === "," || c === "." || c === ":" ) {
        push(c);
        i++;
        continue;
      }
      if (c === "&") {
        push("AND");
        i++;
        continue;
      }
      if (c === "|") {
        push("OR");
        i++;
        continue;
      }
      if (c === "!") {
        if (s[i + 1] === "=") {
          push("NEQ");
          i += 2;
        } else {
          push("NOT");
          i++;
        }
        continue;
      }
      if (c === "=") {
        push("EQ");
        i++;
        continue;
      }
      if (isAlpha(c)) {
        let j = i + 1;
        while (j < s.length && (isAlpha(s[j]) || isDigit(s[j]))) j++;
        const word = s.slice(i, j);
        const lower = word.toLowerCase();
        if (lower === "forall") push("FORALL");
        else if (lower === "exists") push("EXISTS");
        else if (lower === "and") push("AND");
        else if (lower === "or") push("OR");
        else if (lower === "not") push("NOT");
        else push("NAME", word);
        i = j;
        continue;
      }
      throw new Error(`Unexpected character "${c}"`);
    }
    push("EOF");
    return tokens;
  }

  function parseFormula(input) {
    const tokens = tokenize(input);
    let k = 0;
    const peek = () => tokens[k];
    const next = () => tokens[k++];
    const accept = (t) => (peek().type === t ? (k++, true) : false);
    const expect = (t) => {
      const tok = next();
      if (tok.type !== t) throw new Error(`Expected ${t} but found ${tok.type}`);
      return tok;
    };

    const isVarName = (name) => /^[a-z]$/.test(name);

    function parseExpr() {
      return parseOr();
    }

    function parseOr() {
      let node = parseAnd();
      while (peek().type === "OR") {
        next();
        node = { type: "or", left: node, right: parseAnd() };
      }
      return node;
    }

    function parseAnd() {
      let node = parseUnary();
      while (peek().type === "AND") {
        next();
        node = { type: "and", left: node, right: parseUnary() };
      }
      return node;
    }

    function parseUnary() {
      const t = peek().type;
      if (t === "NOT") {
        next();
        return { type: "not", value: parseUnary() };
      }
      if (t === "FORALL" || t === "EXISTS") {
        next();
        const v = expect("NAME").value || "";
        if (!isVarName(v)) throw new Error(`Quantifier variable must be a single letter, got "${v}"`);
        accept(".") || accept(":");
        const body = parseUnary();
        return { type: t === "FORALL" ? "forall" : "exists", v, body };
      }
      return parseAtom();
    }

    function parseAtom() {
      if (accept("(")) {
        const inside = parseExpr();
        expect(")");
        return inside;
      }
      const tok = peek();
      if (tok.type !== "NAME") throw new Error(`Expected a name or "(" but found ${tok.type}`);
      const name = next().value || "";

      if (accept("(")) {
        /** @type {string[]} */
        const args = [];
        if (!accept(")")) {
          while (true) {
            const aTok = expect("NAME").value || "";
            if (!isVarName(aTok)) throw new Error(`Argument must be a variable like x, y, z, got "${aTok}"`);
            args.push(aTok);
            if (accept(")")) break;
            expect(",");
          }
        }
        return { type: "pred", name, args };
      }

      if (peek().type === "EQ" || peek().type === "NEQ") {
        const op = next().type;
        const right = expect("NAME").value || "";
        if (!isVarName(name) || !isVarName(right)) {
          throw new Error(`Equality needs variables like x = y`);
        }
        return { type: "eq", a: name, b: right, neg: op === "NEQ" };
      }

      if (!isVarName(name)) throw new Error(`Bare names must be variables, got "${name}"`);
      throw new Error(`Unexpected bare variable "${name}". Use P(x) or x = y`);
    }

    const ast = parseExpr();
    expect("EOF");
    return ast;
  }

  function collectFreeVars(ast) {
    /** @type {Set<string>} */
    const free = new Set();
    /** @type {Set<string>} */
    const bound = new Set();

    function walk(node) {
      if (!node) return;
      switch (node.type) {
        case "forall":
        case "exists": {
          const prev = new Set(bound);
          bound.add(node.v);
          walk(node.body);
          bound.clear();
          for (const x of prev) bound.add(x);
          return;
        }
        case "and":
        case "or":
          walk(node.left);
          walk(node.right);
          return;
        case "not":
          walk(node.value);
          return;
        case "pred":
          for (const a of node.args) if (!bound.has(a)) free.add(a);
          return;
        case "eq":
          if (!bound.has(node.a)) free.add(node.a);
          if (!bound.has(node.b)) free.add(node.b);
          return;
        default:
          return;
      }
    }

    walk(ast);
    return [...free].sort();
  }

  function makeStructure(seed, n, rDensity, pDensity) {
    const rand = mulberry32(seed);
    /** @type {boolean[][]} */
    const R = Array.from({ length: n }, () => Array.from({ length: n }, () => rand() < rDensity));
    /** @type {boolean[]} */
    const P = Array.from({ length: n }, () => rand() < pDensity);
    const c = Math.floor(rand() * n);
    return { seed, n, rDensity, pDensity, R, P, c, rand };
  }

  function evalAst(ast, st, env) {
    switch (ast.type) {
      case "and":
        return evalAst(ast.left, st, env) && evalAst(ast.right, st, env);
      case "or":
        return evalAst(ast.left, st, env) || evalAst(ast.right, st, env);
      case "not":
        return !evalAst(ast.value, st, env);
      case "forall": {
        for (let i = 0; i < st.n; i++) {
          env[ast.v] = i;
          if (!evalAst(ast.body, st, env)) return false;
        }
        return true;
      }
      case "exists": {
        for (let i = 0; i < st.n; i++) {
          env[ast.v] = i;
          if (evalAst(ast.body, st, env)) return true;
        }
        return false;
      }
      case "pred": {
        const name = String(ast.name);
        if (name === "P") {
          if (ast.args.length !== 1) throw new Error("P(x) takes one argument");
          const x = env[ast.args[0]];
          if (x === undefined) throw new Error(`Unbound variable "${ast.args[0]}"`);
          return !!st.P[x];
        }
        if (name === "R") {
          if (ast.args.length !== 2) throw new Error("R(x,y) takes two arguments");
          const a = env[ast.args[0]];
          const b = env[ast.args[1]];
          if (a === undefined || b === undefined) throw new Error("Unbound variable in R(x,y)");
          return !!st.R[a][b];
        }
        throw new Error(`Unknown predicate "${name}". Use P or R`);
      }
      case "eq": {
        const a = env[ast.a];
        const b = env[ast.b];
        if (a === undefined || b === undefined) throw new Error("Unbound variable in equality");
        const ok = a === b;
        return ast.neg ? !ok : ok;
      }
      default:
        throw new Error("Unknown AST node");
    }
  }

  function cartesianAssignments(vars, n, cb) {
    /** @type {Record<string, number>} */
    const env = {};
    function rec(i) {
      if (i >= vars.length) return cb(env);
      const v = vars[i];
      for (let x = 0; x < n; x++) {
        env[v] = x;
        const out = rec(i + 1);
        if (out === false) return false;
      }
      return true;
    }
    rec(0);
  }

  function analyzeFormula(input) {
    const cleaned = input.trim();
    if (!cleaned) {
      return {
        ok: true,
        ast: null,
        error: "",
        free: [],
        truthText: "Type a formula",
        truthValue: null,
        fraction: null,
        witness: null,
      };
    }
    try {
      const ast = parseFormula(cleaned);
      const free = collectFreeVars(ast);
      return {
        ok: true,
        ast,
        error: "",
        free,
        truthText: "…",
        truthValue: null,
        fraction: null,
        witness: null,
      };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return {
        ok: false,
        ast: null,
        error: msg,
        free: [],
        truthText: "Parse error",
        truthValue: null,
        fraction: null,
        witness: null,
      };
    }
  }

  function evaluateAnalysis(analysis, st) {
    if (!analysis.ok || !analysis.ast) return analysis;
    const ast = analysis.ast;
    const free = analysis.free;
    if (free.length === 0) {
      const env = {};
      const v = evalAst(ast, st, env);
      return {
        ...analysis,
        truthValue: v,
        truthText: v ? "true" : "false",
        fraction: v ? 1 : 0,
        witness: {},
      };
    }

    if (free.length > 3) {
      return {
        ...analysis,
        truthValue: null,
        truthText: `Free vars: ${free.length} (too many to scan)`,
        fraction: null,
        witness: null,
      };
    }

    let total = 0;
    let sat = 0;
    /** @type {Record<string, number> | null} */
    let witness = null;

    cartesianAssignments(free, st.n, (env) => {
      total++;
      const ok = evalAst(ast, st, env);
      if (ok) {
        sat++;
        if (!witness) witness = { ...env };
      }
      return true;
    });

    const frac = total > 0 ? sat / total : 0;
    const pct = Math.round(frac * 100);
    return {
      ...analysis,
      truthValue: sat > 0,
      truthText: `${pct}% (${sat}/${total})`,
      fraction: frac,
      witness,
    };
  }

  function draw(st, report, t) {
    const { w, h } = state.view;
    ctx.fillStyle = "#070a12";
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.52;
    const cy = h * 0.52;
    const r = Math.min(w, h) * 0.27;
    const rot = t * 0.00006;

    /** @type {{x:number,y:number}[]} */
    const pos = [];
    for (let i = 0; i < st.n; i++) {
      const a = rot + (i / st.n) * Math.PI * 2;
      const wobble = 0.06 * Math.sin(t * 0.001 + i * 1.7);
      const rr = r * (1 + wobble);
      pos.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr });
    }

    // R edges
    ctx.lineWidth = Math.max(1, state.view.dpr * 0.9);
    for (let i = 0; i < st.n; i++) {
      for (let j = 0; j < st.n; j++) {
        if (!st.R[i][j]) continue;
        const a = pos[i];
        const b = pos[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = dx / dist;
        const ny = dy / dist;
        const bend = 0.12 * (i === j ? 2.2 : 1);
        const mx = (a.x + b.x) * 0.5 + -ny * dist * bend;
        const my = (a.y + b.y) * 0.5 + nx * dist * bend;

        const alpha = 0.08 + 0.18 * clamp(st.rDensity, 0, 1);
        ctx.strokeStyle = `rgba(122,162,255,${alpha})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(mx, my, b.x, b.y);
        ctx.stroke();
      }
    }

    // Nodes
    for (let i = 0; i < st.n; i++) {
      const p = pos[i];
      const base = st.P[i] ? "rgba(109,242,193,0.92)" : "rgba(232,236,255,0.82)";
      const glow = st.P[i] ? "rgba(109,242,193,0.22)" : "rgba(232,236,255,0.12)";
      const rad = Math.max(8, Math.min(16, r * 0.08)) * state.view.dpr;

      ctx.beginPath();
      ctx.fillStyle = glow;
      ctx.arc(p.x, p.y, rad * 1.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.fillStyle = base;
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.font = `${Math.round(12 * state.view.dpr)}px ${getComputedStyle(document.documentElement).getPropertyValue("--mono")}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), p.x, p.y);
    }

    // Constant c
    {
      const p = pos[st.c];
      const rad = Math.max(11, Math.min(20, r * 0.1)) * state.view.dpr;
      ctx.lineWidth = Math.max(1, state.view.dpr * 1.2);
      ctx.strokeStyle = "rgba(255,209,102,0.62)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad * 1.6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Witness assignment highlight
    if (report && report.witness) {
      const env = report.witness;
      for (const v of Object.keys(env)) {
        const idx = env[v];
        if (idx === undefined) continue;
        const p = pos[idx];
        const col = VAR_COLORS[v] || "#7aa2ff";
        const rad = Math.max(10, Math.min(22, r * 0.11)) * state.view.dpr;
        ctx.lineWidth = Math.max(1, state.view.dpr * 1.8);
        ctx.strokeStyle = `${col}cc`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad * 1.8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Caption text in canvas corner for structure signature
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = "rgba(232,236,255,0.55)";
    ctx.font = `${Math.round(11 * state.view.dpr)}px ${getComputedStyle(document.documentElement).getPropertyValue("--mono")}`;
    const sig = `n=${st.n}  R≈${fmtNum(st.rDensity)}  P≈${fmtNum(st.pDensity)}  seed=${st.seed}`;
    ctx.fillText(sig, 14 * state.view.dpr, h - 14 * state.view.dpr);
  }

  function flipOneEdge(st) {
    const i = Math.floor(st.rand() * st.n);
    const j = Math.floor(st.rand() * st.n);
    st.R[i][j] = !st.R[i][j];
    if (st.rand() < 0.22) st.P[i] = !st.P[i];
    if (st.rand() < 0.12) st.c = Math.floor(st.rand() * st.n);
  }

  // Sound
  let audio = {
    enabled: false,
    ctx: /** @type {AudioContext | null} */ (null),
    unlocked: false,
  };

  function ensureAudio() {
    if (!audio.enabled) return;
    if (audio.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio.ctx = new Ctx();
  }

  function ping(freq, dur = 0.06, gain = 0.03) {
    if (!audio.enabled) return;
    ensureAudio();
    if (!audio.ctx) return;
    const ac = audio.ctx;
    const now = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.00001, now);
    g.gain.exponentialRampToValueAtTime(gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.00001, now + dur);
    o.connect(g).connect(ac.destination);
    o.start(now);
    o.stop(now + dur + 0.02);
  }

  function playReportTone(prev, next) {
    if (!audio.enabled) return;
    const a = prev && prev.fraction != null ? prev.fraction : null;
    const b = next && next.fraction != null ? next.fraction : null;
    if (a === b) return;
    const frac = b == null ? 0 : clamp(b, 0, 1);
    const base = 220 + frac * 260;
    ping(base, 0.06, 0.028);
    if (frac > 0.001) ping(base * 1.25, 0.05, 0.018);
  }

  const state = {
    view: { w: 1, h: 1, dpr: 1 },
    running: false,
    tick: 0,
    seed: 0,
    st: null,
    analysis: null,
    report: null,
    lastReport: null,
    pendingEval: 0,
  };

  function updateSliderText() {
    ui.nVal.textContent = ui.n.value;
    ui.rdVal.textContent = fmtNum(parseFloat(ui.rd.value), 2);
    ui.pdVal.textContent = fmtNum(parseFloat(ui.pd.value), 2);
  }

  function buildStructure(newSeed) {
    const n = parseInt(ui.n.value, 10);
    const rd = parseFloat(ui.rd.value);
    const pd = parseFloat(ui.pd.value);
    const seed = newSeed != null ? newSeed : (state.seed >>> 0);
    state.seed = seed >>> 0;
    state.st = makeStructure(seed, n, rd, pd);
  }

  function scheduleEval() {
    state.pendingEval++;
    const token = state.pendingEval;
    window.setTimeout(() => {
      if (token !== state.pendingEval) return;
      recompute();
    }, 70);
  }

  function recompute() {
    const st = state.st;
    if (!st) return;
    const analysis = analyzeFormula(ui.formula.value);
    state.analysis = analysis;
    if (!analysis.ok) {
      state.lastReport = state.report;
      state.report = { ...analysis, fraction: null, witness: null };
      ui.truth.textContent = analysis.truthText;
      ui.truth.style.color = "var(--bad)";
      ui.freevars.textContent = analysis.error || "-";
      ui.freevars.style.color = "var(--bad)";
      playReportTone(state.lastReport, state.report);
      return;
    }

    const report = evaluateAnalysis(analysis, st);
    state.lastReport = state.report;
    state.report = report;

    ui.truth.textContent = report.truthText;
    if (report.truthValue === true) ui.truth.style.color = "var(--good)";
    else if (report.truthValue === false) ui.truth.style.color = "var(--bad)";
    else ui.truth.style.color = "var(--muted)";

    ui.freevars.textContent = report.free.length ? report.free.join(", ") : "(none)";
    ui.freevars.style.color = "var(--muted)";
    playReportTone(state.lastReport, report);
  }

  function randomSeed() {
    const a = Math.random() * 1e9;
    const b = Date.now() % 1e9;
    return (Math.floor(a) ^ Math.floor(b)) >>> 0;
  }

  function stepOnce() {
    if (!state.st) return;
    flipOneEdge(state.st);
    recompute();
  }

  function frame(t) {
    resize();
    const st = state.st;
    if (st && state.running) {
      if ((state.tick++ % 2) === 0) flipOneEdge(st);
      if ((state.tick % 6) === 0) recompute();
    }
    draw(st, state.report, t);
    requestAnimationFrame(frame);
  }

  function setRunning(on) {
    state.running = !!on;
    ui.run.setAttribute("aria-pressed", state.running ? "true" : "false");
    ui.run.textContent = state.running ? "Pause" : "Run";
  }

  function setSound(on) {
    audio.enabled = !!on;
    ui.sound.setAttribute("aria-pressed", audio.enabled ? "true" : "false");
    ui.sound.textContent = audio.enabled ? "Sound on" : "Sound";
    if (audio.enabled) ensureAudio();
  }

  function init() {
    updateSliderText();
    ui.formula.value = "forall x . exists y . R(x,y)";
    state.seed = hash32(ui.formula.value) ^ 0xa5a5a5a5;
    buildStructure(state.seed);
    recompute();
    setRunning(false);
    setSound(false);

    ui.formula.addEventListener("input", () => {
      state.seed = hash32(ui.formula.value) ^ (state.seed >>> 0);
      scheduleEval();
    });

    ui.randomize.addEventListener("click", () => {
      buildStructure(randomSeed());
      recompute();
    });

    ui.step.addEventListener("click", () => stepOnce());

    ui.run.addEventListener("click", () => setRunning(!state.running));

    ui.sound.addEventListener("click", async () => {
      setSound(!audio.enabled);
      ensureAudio();
      if (audio.ctx && audio.ctx.state === "suspended") {
        try {
          await audio.ctx.resume();
        } catch {
          // ignore
        }
      }
      ping(330, 0.05, 0.02);
    });

    const onParamChange = () => {
      updateSliderText();
      buildStructure(state.seed);
      recompute();
    };

    ui.n.addEventListener("input", onParamChange);
    ui.rd.addEventListener("input", onParamChange);
    ui.pd.addEventListener("input", onParamChange);

    canvas.addEventListener("pointerdown", async () => {
      if (audio.enabled) {
        ensureAudio();
        if (audio.ctx && audio.ctx.state === "suspended") {
          try {
            await audio.ctx.resume();
          } catch {
            // ignore
          }
        }
      }
    });

    requestAnimationFrame(frame);
    window.addEventListener("resize", resize);
  }

  init();
})();
