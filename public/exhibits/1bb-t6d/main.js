(() => {
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d', { alpha: false });

  const sizeEl = document.getElementById('size');
  const edgesEl = document.getElementById('edges');
  const predEl = document.getElementById('pred');

  const formulaEl = document.getElementById('formula');
  const evalEl = document.getElementById('eval');
  const sampleEl = document.getElementById('sample');
  const resultEl = document.getElementById('result');

  const randomizeEl = document.getElementById('randomize');
  const clearEl = document.getElementById('clear');
  const resetViewEl = document.getElementById('resetView');

  const moreEl = document.getElementById('more');
  const autoEl = document.getElementById('auto');
  const clearSentencesEl = document.getElementById('clearSentences');
  const sentencesEl = document.getElementById('sentences');

  const modeButtons = Array.from(document.querySelectorAll('button.mode'));

  const STORAGE_KEY = 'mt:1bb-t6d:v2';

  const DPR = () => Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function mulberry32(a) {
    return () => {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function xmur3(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return () => {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      h ^= h >>> 16;
      return h >>> 0;
    };
  }

  function nowSeed() {
    return (Date.now() ^ (performance.now() * 1000)) >>> 0;
  }

  const rng = mulberry32(xmur3(`${location.pathname}|${nowSeed()}`)());

  function resize() {
    const dpr = DPR();
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function toCanvasPos(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) * DPR();
    const y = (ev.clientY - rect.top) * DPR();
    return { x, y };
  }

  function normFromCanvas(x, y) {
    return { x: x / canvas.width, y: y / canvas.height };
  }

  function canvasFromNorm(p) {
    return { x: p.x * canvas.width, y: p.y * canvas.height };
  }

  const state = {
    mode: 'move',
    nodes: [],
    P: [],
    E: [],
    edgeFrom: null,
    dragging: null,
    dragOffset: { x: 0, y: 0 },
    sentences: [],
    auto: false,
    formula: 'forall x. exists y. (E(x,y) and P(y))',
    lastEvalText: '',
  };

  function emptyMatrix(n) {
    const E = [];
    for (let i = 0; i < n; i++) E.push(Array(n).fill(false));
    return E;
  }

  function addNode(nx, ny) {
    const n = state.nodes.length;
    state.nodes.push({ x: clamp(nx, 0.05, 0.95), y: clamp(ny, 0.06, 0.94) });
    state.P.push(false);
    for (let i = 0; i < n; i++) state.E[i].push(false);
    state.E.push(Array(n + 1).fill(false));
    scheduleRecompute();
    persist();
  }

  function removeNode(i) {
    state.nodes.splice(i, 1);
    state.P.splice(i, 1);
    state.E.splice(i, 1);
    for (const row of state.E) row.splice(i, 1);
    if (state.edgeFrom === i) state.edgeFrom = null;
    if (typeof state.edgeFrom === 'number' && state.edgeFrom > i) state.edgeFrom--;
    scheduleRecompute();
    persist();
  }

  function clearStructure() {
    state.nodes = [];
    state.P = [];
    state.E = [];
    state.edgeFrom = null;
    scheduleRecompute();
    persist();
  }

  function randomizeStructure(targetN = 6) {
    const n = clamp(targetN | 0, 2, 9);
    state.nodes = [];
    state.P = [];
    state.E = emptyMatrix(n);
    const cx = 0.5;
    const cy = 0.5;
    const r = 0.28 + rng() * 0.08;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng() * 0.25;
      state.nodes.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.82 });
      state.P.push(rng() < 0.35);
    }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const p = i === j ? 0.14 : 0.22;
        state.E[i][j] = rng() < p;
      }
    }
    state.edgeFrom = null;
    scheduleRecompute();
    persist();
  }

  function recenterLayout() {
    if (state.nodes.length === 0) return;
    let mx = 0;
    let my = 0;
    for (const p of state.nodes) {
      mx += p.x;
      my += p.y;
    }
    mx /= state.nodes.length;
    my /= state.nodes.length;
    for (const p of state.nodes) {
      p.x = clamp(p.x - (mx - 0.5), 0.06, 0.94);
      p.y = clamp(p.y - (my - 0.5), 0.08, 0.92);
    }
    persist();
  }

  function edgeCount() {
    let c = 0;
    for (let i = 0; i < state.E.length; i++) {
      for (let j = 0; j < state.E.length; j++) if (state.E[i][j]) c++;
    }
    return c;
  }

  function predCount() {
    let c = 0;
    for (let i = 0; i < state.P.length; i++) if (state.P[i]) c++;
    return c;
  }

  function nodeLabel(i) {
    const letters = 'abcdefghijklmnopqrstuvwxyz';
    if (i < letters.length) return letters[i];
    return `a${i}`;
  }

  function findNodeAt(x, y) {
    const r = 15 * DPR();
    for (let i = state.nodes.length - 1; i >= 0; i--) {
      const p = canvasFromNorm(state.nodes[i]);
      const dx = x - p.x;
      const dy = y - p.y;
      if (dx * dx + dy * dy <= r * r) return i;
    }
    return null;
  }

  function setMode(mode) {
    state.mode = mode;
    if (mode !== 'edge') state.edgeFrom = null;
    for (const b of modeButtons) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    persist();
  }

  modeButtons.forEach((b) => {
    b.addEventListener('click', () => setMode(b.dataset.mode));
  });

  function persist() {
    const out = {
      mode: state.mode,
      nodes: state.nodes,
      P: state.P,
      E: state.E,
      edgeFrom: state.edgeFrom,
      sentences: state.sentences.map((s) => ({ text: s.text, pinned: !!s.pinned })),
      auto: state.auto,
      formula: state.formula,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
    } catch {}
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return false;
      if (Array.isArray(data.nodes) && Array.isArray(data.P) && Array.isArray(data.E)) {
        state.nodes = data.nodes.map((p) => ({
          x: clamp(Number(p.x) || 0.5, 0.06, 0.94),
          y: clamp(Number(p.y) || 0.5, 0.08, 0.92),
        }));
        state.P = data.P.map((v) => !!v).slice(0, state.nodes.length);
        const n = state.nodes.length;
        state.E = emptyMatrix(n);
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < n; j++) {
            state.E[i][j] = !!(data.E[i] && data.E[i][j]);
          }
        }
        state.mode = ['move', 'edge', 'pred', 'delete'].includes(data.mode) ? data.mode : 'move';
        state.edgeFrom = typeof data.edgeFrom === 'number' ? data.edgeFrom : null;
        state.auto = !!data.auto;
        state.formula = typeof data.formula === 'string' ? data.formula : state.formula;
        if (Array.isArray(data.sentences)) {
          state.sentences = data.sentences
            .filter((s) => s && typeof s.text === 'string')
            .slice(0, 30)
            .map((s) => ({ id: cryptoId(), text: s.text, pinned: !!s.pinned, ast: null, value: null, err: null }));
        }
        return true;
      }
    } catch {}
    return false;
  }

  function cryptoId() {
    try {
      return crypto.randomUUID();
    } catch {
      return `id_${Math.floor(rng() * 1e9)}`;
    }
  }

  function setResult(kind, text) {
    resultEl.classList.remove('ok', 'bad');
    resultEl.classList.add(kind === 'ok' ? 'ok' : 'bad');
    resultEl.textContent = text;
  }

  // Parsing and evaluation
  function tokenize(input) {
    const s = input.trim();
    const out = [];
    let i = 0;
    const isIdStart = (c) => /[A-Za-z]/.test(c);
    const isId = (c) => /[A-Za-z0-9_]/.test(c);
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) {
        i++;
        continue;
      }
      if (c === '(' || c === ')' || c === ',' || c === '.' || c === '=') {
        out.push({ t: c, v: c });
        i++;
        continue;
      }
      if (c === '∀' || c === '∃' || c === '∧' || c === '∨' || c === '¬') {
        out.push({ t: c, v: c });
        i++;
        continue;
      }
      if (c === '-' && s[i + 1] === '>') {
        out.push({ t: '->', v: '->' });
        i += 2;
        continue;
      }
      if (isIdStart(c)) {
        let j = i + 1;
        while (j < s.length && isId(s[j])) j++;
        const w = s.slice(i, j);
        out.push({ t: 'id', v: w });
        i = j;
        continue;
      }
      throw new Error(`Unexpected character: ${c}`);
    }
    return out;
  }

  function parse(input) {
    const tokens = tokenize(input);
    let p = 0;
    const peek = () => tokens[p] || null;
    const eat = (t) => {
      const tok = peek();
      if (!tok || tok.t !== t) throw new Error(`Expected ${t}`);
      p++;
      return tok;
    };
    const eatIf = (t) => {
      const tok = peek();
      if (tok && tok.t === t) {
        p++;
        return true;
      }
      return false;
    };
    const id = () => {
      const tok = peek();
      if (!tok || tok.t !== 'id') throw new Error('Expected identifier');
      p++;
      return tok.v;
    };
    const kw = (w) => {
      const tok = peek();
      if (tok && tok.t === 'id' && tok.v.toLowerCase() === w) {
        p++;
        return true;
      }
      return false;
    };

    const parseFormula = () => parseImp();

    const parseImp = () => {
      let left = parseOr();
      while (true) {
        const tok = peek();
        const isImp = tok && (tok.t === '->' || (tok.t === 'id' && tok.v.toLowerCase() === 'implies'));
        if (!isImp) break;
        p++;
        const right = parseImp();
        left = { t: 'imp', a: left, b: right };
      }
      return left;
    };

    const parseOr = () => {
      let left = parseAnd();
      while (true) {
        const tok = peek();
        const isOr = tok && (tok.t === '∨' || (tok.t === 'id' && tok.v.toLowerCase() === 'or'));
        if (!isOr) break;
        p++;
        const right = parseAnd();
        left = { t: 'or', a: left, b: right };
      }
      return left;
    };

    const parseAnd = () => {
      let left = parseNot();
      while (true) {
        const tok = peek();
        const isAnd = tok && (tok.t === '∧' || (tok.t === 'id' && tok.v.toLowerCase() === 'and'));
        if (!isAnd) break;
        p++;
        const right = parseNot();
        left = { t: 'and', a: left, b: right };
      }
      return left;
    };

    const parseNot = () => {
      const tok = peek();
      const isNot = tok && (tok.t === '¬' || (tok.t === 'id' && tok.v.toLowerCase() === 'not'));
      if (isNot) {
        p++;
        return { t: 'not', a: parseNot() };
      }
      return parseQuantOrAtom();
    };

    const parseQuantOrAtom = () => {
      const tok = peek();
      const isForall = tok && (tok.t === '∀' || (tok.t === 'id' && tok.v.toLowerCase() === 'forall'));
      const isExists = tok && (tok.t === '∃' || (tok.t === 'id' && tok.v.toLowerCase() === 'exists'));
      if (isForall || isExists) {
        p++;
        const v = id();
        eatIf('.');
        const body = parseFormula();
        return { t: isForall ? 'forall' : 'exists', v, body };
      }
      if (eatIf('(')) {
        const inner = parseFormula();
        eat(')');
        return inner;
      }
      return parseAtom();
    };

    const parseVar = () => {
      const v = id();
      return v;
    };

    const parseAtom = () => {
      const tok = peek();
      if (tok && tok.t === 'id') {
        const name = tok.v;
        if (name === 'P' || name === 'p') {
          p++;
          eat('(');
          const x = parseVar();
          eat(')');
          return { t: 'P', x };
        }
        if (name === 'E' || name === 'e') {
          p++;
          eat('(');
          const x = parseVar();
          eat(',');
          const y = parseVar();
          eat(')');
          return { t: 'E', x, y };
        }
        const x = parseVar();
        if (eatIf('=')) {
          const y = parseVar();
          return { t: 'eq', x, y };
        }
        throw new Error('Atom expected (use P(x), E(x,y), or x=y)');
      }
      throw new Error('Atom expected');
    };

    const ast = parseFormula();
    if (p !== tokens.length) {
      throw new Error(`Unexpected token: ${tokens[p].v}`);
    }
    return ast;
  }

  function evalAst(ast, env) {
    const n = state.nodes.length;
    const get = (v) => {
      if (!(v in env)) throw new Error(`Free variable: ${v}`);
      return env[v];
    };
    switch (ast.t) {
      case 'P': {
        const i = get(ast.x);
        return !!state.P[i];
      }
      case 'E': {
        const i = get(ast.x);
        const j = get(ast.y);
        return !!state.E[i][j];
      }
      case 'eq': {
        return get(ast.x) === get(ast.y);
      }
      case 'not':
        return !evalAst(ast.a, env);
      case 'and':
        return evalAst(ast.a, env) && evalAst(ast.b, env);
      case 'or':
        return evalAst(ast.a, env) || evalAst(ast.b, env);
      case 'imp':
        return !evalAst(ast.a, env) || evalAst(ast.b, env);
      case 'forall': {
        for (let i = 0; i < n; i++) {
          const env2 = { ...env, [ast.v]: i };
          if (!evalAst(ast.body, env2)) return false;
        }
        return true;
      }
      case 'exists': {
        for (let i = 0; i < n; i++) {
          const env2 = { ...env, [ast.v]: i };
          if (evalAst(ast.body, env2)) return true;
        }
        return false;
      }
      default:
        throw new Error(`Unknown node: ${ast.t}`);
    }
  }

  function pretty(ast) {
    const wrap = (s) => `(${s})`;
    switch (ast.t) {
      case 'P':
        return `P(${ast.x})`;
      case 'E':
        return `E(${ast.x},${ast.y})`;
      case 'eq':
        return `${ast.x}=${ast.y}`;
      case 'not':
        return `¬${pretty(ast.a)}`;
      case 'and':
        return wrap(`${pretty(ast.a)} ∧ ${pretty(ast.b)}`);
      case 'or':
        return wrap(`${pretty(ast.a)} ∨ ${pretty(ast.b)}`);
      case 'imp':
        return wrap(`${pretty(ast.a)} -> ${pretty(ast.b)}`);
      case 'forall':
        return `∀${ast.v}. ${pretty(ast.body)}`;
      case 'exists':
        return `∃${ast.v}. ${pretty(ast.body)}`;
      default:
        return '?';
    }
  }

  function genVar(vars) {
    return vars[(rng() * vars.length) | 0];
  }

  function genAtom(vars) {
    const pick = rng();
    if (pick < 0.34) return { t: 'P', x: genVar(vars) };
    if (pick < 0.78) return { t: 'E', x: genVar(vars), y: genVar(vars) };
    const x = genVar(vars);
    const y = genVar(vars);
    return { t: 'eq', x, y };
  }

  function genFormula(depth, vars) {
    if (depth <= 0) return genAtom(vars);
    const pick = rng();
    if (pick < 0.22) return { t: 'not', a: genFormula(depth - 1, vars) };
    if (pick < 0.54) {
      const op = rng() < 0.5 ? 'and' : 'or';
      return { t: op, a: genFormula(depth - 1, vars), b: genFormula(depth - 1, vars) };
    }
    if (pick < 0.70) {
      return { t: 'imp', a: genFormula(depth - 1, vars), b: genFormula(depth - 1, vars) };
    }
    const q = rng() < 0.52 ? 'forall' : 'exists';
    const v = ['x', 'y', 'z'][(rng() * 3) | 0];
    return { t: q, v, body: genFormula(depth - 1, vars.concat([v])) };
  }

  function scheduleRecompute() {
    recomputeNeeded = true;
  }

  let recomputeNeeded = true;

  function recomputeAll() {
    recomputeNeeded = false;

    sizeEl.textContent = String(state.nodes.length);
    edgesEl.textContent = String(edgeCount());
    predEl.textContent = String(predCount());

    for (const s of state.sentences) {
      try {
        s.ast = parse(s.text);
        s.err = null;
        s.value = state.nodes.length === 0 ? false : evalAst(s.ast, {});
      } catch (e) {
        s.ast = null;
        s.value = null;
        s.err = e instanceof Error ? e.message : String(e);
      }
    }
    renderSentences();
  }

  function renderSentences() {
    sentencesEl.innerHTML = '';
    for (const s of state.sentences) {
      const item = document.createElement('div');
      item.className = 'sentence';

      const top = document.createElement('div');
      top.className = 'sentenceTop';

      const badge = document.createElement('div');
      badge.className = 'badge';
      if (s.err) {
        badge.textContent = 'Error';
        badge.classList.add('false');
      } else if (s.value === true) {
        badge.textContent = 'True';
        badge.classList.add('true');
      } else if (s.value === false) {
        badge.textContent = 'False';
        badge.classList.add('false');
      } else {
        badge.textContent = '...';
      }

      const pin = document.createElement('label');
      pin.className = 'toggle';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!s.pinned;
      cb.addEventListener('change', () => {
        s.pinned = cb.checked;
        persist();
      });
      const sp = document.createElement('span');
      sp.textContent = 'Pin';
      pin.appendChild(cb);
      pin.appendChild(sp);

      top.appendChild(badge);
      top.appendChild(pin);

      const text = document.createElement('div');
      text.className = 'sentenceText';
      text.textContent = s.text;

      const controls = document.createElement('div');
      controls.className = 'sentenceControls';

      const detail = document.createElement('div');
      detail.textContent = s.err ? s.err : '';
      detail.style.opacity = s.err ? '0.9' : '0.0';

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.addEventListener('click', () => {
        state.sentences = state.sentences.filter((x) => x.id !== s.id);
        persist();
        scheduleRecompute();
      });

      controls.appendChild(detail);
      controls.appendChild(remove);

      item.appendChild(top);
      item.appendChild(text);
      item.appendChild(controls);
      sentencesEl.appendChild(item);
    }
  }

  function addSentence(text, pinned = false) {
    state.sentences.unshift({ id: cryptoId(), text, pinned, ast: null, value: null, err: null });
    state.sentences = state.sentences.slice(0, 18);
    persist();
    scheduleRecompute();
  }

  function clearSentenceList() {
    state.sentences = state.sentences.filter((s) => s.pinned);
    persist();
    scheduleRecompute();
  }

  function generateSentence() {
    const depth = 2 + ((rng() * 2) | 0);
    const ast = genFormula(depth, ['x', 'y']);
    const text = pretty(ast);
    addSentence(text, false);
  }

  // Canvas drawing
  function drawArrow(x1, y1, x2, y2, color, width) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1e-3) return;
    const ux = dx / len;
    const uy = dy / len;

    const r = 16 * DPR();
    const ax1 = x1 + ux * r;
    const ay1 = y1 + uy * r;
    const ax2 = x2 - ux * r;
    const ay2 = y2 - uy * r;

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(ax1, ay1);
    ctx.lineTo(ax2, ay2);
    ctx.stroke();

    const ah = 8 * DPR();
    const aw = 6 * DPR();
    const hx = ax2 - ux * ah;
    const hy = ay2 - uy * ah;
    const px = -uy;
    const py = ux;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ax2, ay2);
    ctx.lineTo(hx + px * aw, hy + py * aw);
    ctx.lineTo(hx - px * aw, hy - py * aw);
    ctx.closePath();
    ctx.fill();
  }

  function drawLoop(x, y, color) {
    const r = 16 * DPR();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2 * DPR();
    ctx.beginPath();
    ctx.arc(x + r * 0.9, y - r * 0.9, r * 0.75, 0.3, Math.PI * 2.15);
    ctx.stroke();
  }

  function draw() {
    resize();
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, w, h);

    const n = state.nodes.length;
    const accent = 'rgba(114, 215, 255, 0.75)';
    const edgeColor = 'rgba(232, 238, 252, 0.20)';
    const edgeHot = 'rgba(185, 127, 255, 0.65)';

    // edges
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!state.E[i][j]) continue;
        const a = canvasFromNorm(state.nodes[i]);
        const b = canvasFromNorm(state.nodes[j]);
        const color = state.edgeFrom === i ? edgeHot : edgeColor;
        if (i === j) drawLoop(a.x, a.y, color);
        else drawArrow(a.x, a.y, b.x, b.y, color, 2 * DPR());
      }
    }

    // nodes
    for (let i = 0; i < n; i++) {
      const p = canvasFromNorm(state.nodes[i]);
      const r = 15 * DPR();
      const inP = !!state.P[i];

      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = inP ? 'rgba(255, 208, 141, 0.16)' : 'rgba(7, 10, 16, 0.50)';
      ctx.fill();

      ctx.lineWidth = 2 * DPR();
      ctx.strokeStyle = inP ? 'rgba(255, 208, 141, 0.72)' : 'rgba(232, 238, 252, 0.26)';
      ctx.stroke();

      if (state.edgeFrom === i) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 6 * DPR(), 0, Math.PI * 2);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2 * DPR();
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(232, 238, 252, 0.92)';
      ctx.font = `${12 * DPR()}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(nodeLabel(i), p.x, p.y + 0.5 * DPR());
    }

    requestAnimationFrame(draw);
  }

  // Interaction
  canvas.addEventListener('dblclick', (ev) => {
    const pos = toCanvasPos(ev);
    const hit = findNodeAt(pos.x, pos.y);
    if (hit !== null) return;
    const npos = normFromCanvas(pos.x, pos.y);
    addNode(npos.x, npos.y);
  });

  canvas.addEventListener('pointerdown', (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    const pos = toCanvasPos(ev);
    const hit = findNodeAt(pos.x, pos.y);
    if (hit === null) {
      state.edgeFrom = null;
      persist();
      return;
    }

    if (state.mode === 'move') {
      state.dragging = hit;
      const p = canvasFromNorm(state.nodes[hit]);
      state.dragOffset.x = p.x - pos.x;
      state.dragOffset.y = p.y - pos.y;
      return;
    }

    if (state.mode === 'edge') {
      if (state.edgeFrom === null) {
        state.edgeFrom = hit;
        persist();
        return;
      }
      const from = state.edgeFrom;
      state.E[from][hit] = !state.E[from][hit];
      state.edgeFrom = hit;
      scheduleRecompute();
      persist();
      return;
    }

    if (state.mode === 'pred') {
      state.P[hit] = !state.P[hit];
      scheduleRecompute();
      persist();
      return;
    }

    if (state.mode === 'delete') {
      removeNode(hit);
    }
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (state.dragging === null) return;
    const pos = toCanvasPos(ev);
    const x = pos.x + state.dragOffset.x;
    const y = pos.y + state.dragOffset.y;
    const npos = normFromCanvas(x, y);
    const i = state.dragging;
    state.nodes[i].x = clamp(npos.x, 0.06, 0.94);
    state.nodes[i].y = clamp(npos.y, 0.08, 0.92);
    persist();
  });

  canvas.addEventListener('pointerup', () => {
    if (state.dragging !== null) {
      state.dragging = null;
      scheduleRecompute();
    }
  });

  // UI wiring
  evalEl.addEventListener('click', () => {
    const text = (formulaEl.value || '').trim();
    state.formula = text;
    persist();
    if (state.nodes.length === 0) {
      setResult('bad', 'Add at least one node first.');
      return;
    }
    try {
      const ast = parse(text);
      const v = evalAst(ast, {});
      setResult('ok', v ? 'True in the current structure.' : 'False in the current structure.');
      state.lastEvalText = text;
    } catch (e) {
      setResult('bad', e instanceof Error ? e.message : String(e));
    }
  });

  sampleEl.addEventListener('click', () => {
    const samples = [
      'forall x. exists y. E(x,y)',
      'exists x. forall y. (E(x,y) -> P(y))',
      'forall x. (P(x) -> exists y. (E(x,y) and P(y)))',
      'exists x. exists y. (E(x,y) and not E(y,x))',
      'forall x. exists y. (E(x,y) and x=y)',
    ];
    const pick = samples[(rng() * samples.length) | 0];
    formulaEl.value = pick;
    state.formula = pick;
    persist();
  });

  randomizeEl.addEventListener('click', () => {
    const target = clamp(state.nodes.length || 6, 2, 9);
    randomizeStructure(target);
  });

  clearEl.addEventListener('click', () => {
    clearStructure();
  });

  resetViewEl.addEventListener('click', () => {
    recenterLayout();
  });

  moreEl.addEventListener('click', () => generateSentence());

  clearSentencesEl.addEventListener('click', () => clearSentenceList());

  autoEl.addEventListener('change', () => {
    state.auto = autoEl.checked;
    persist();
  });

  formulaEl.addEventListener('input', () => {
    state.formula = formulaEl.value;
    persist();
  });

  window.addEventListener('resize', () => scheduleRecompute(), { passive: true });

  // Boot
  const loaded = load();
  if (!loaded) {
    randomizeStructure(6);
    state.sentences = [];
    for (let i = 0; i < 6; i++) generateSentence();
  }

  formulaEl.value = state.formula;
  autoEl.checked = state.auto;
  setMode(state.mode);
  scheduleRecompute();

  setInterval(() => {
    if (state.auto && state.sentences.length < 12) {
      generateSentence();
    }
    if (recomputeNeeded) recomputeAll();
  }, 350);

  requestAnimationFrame(draw);
})();

