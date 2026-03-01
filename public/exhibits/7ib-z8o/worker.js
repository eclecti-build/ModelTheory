/* eslint-disable no-restricted-globals */
(() => {
  let stopFlag = false;

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function toSeedInt(s) {
    const str = String(s || "").trim();
    if (!str) return 0;
    if (/^-?\d+$/.test(str)) return (Number(str) | 0) >>> 0;
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function preprocessAxioms(text) {
    const lines = String(text || "").split(/\r?\n/);
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const noComment = raw.replace(/#.*$/, "").trim();
      if (!noComment) continue;
      out.push({ lineNo: i + 1, src: noComment });
    }
    return out;
  }

  function tokenize(src) {
    const tokens = [];
    let i = 0;

    const isAlpha = (c) => /[A-Za-z_]/.test(c);
    const isAlnum = (c) => /[A-Za-z0-9_]/.test(c);

    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) {
        i++;
        continue;
      }

      // Multi-char ops
      if (src.startsWith("<->", i)) {
        tokens.push({ t: "op", v: "<->" });
        i += 3;
        continue;
      }
      if (src.startsWith("->", i)) {
        tokens.push({ t: "op", v: "->" });
        i += 2;
        continue;
      }
      if (src.startsWith("!=", i)) {
        tokens.push({ t: "op", v: "!=" });
        i += 2;
        continue;
      }

      // Single-char ops
      if ("!&|(),.=.".includes(c)) {
        const v = c;
        tokens.push({ t: "op", v });
        i++;
        continue;
      }

      if (isAlpha(c)) {
        let j = i + 1;
        while (j < src.length && isAlnum(src[j])) j++;
        const word = src.slice(i, j);
        const lc = word.toLowerCase();
        if (lc === "forall" || lc === "exists" || lc === "true" || lc === "false") {
          tokens.push({ t: "kw", v: lc });
        } else {
          tokens.push({ t: "id", v: word });
        }
        i = j;
        continue;
      }

      throw new Error(`Unexpected character "${c}"`);
    }

    tokens.push({ t: "eof", v: "" });
    return tokens;
  }

  function parseFormula(tokens) {
    let p = 0;
    const peek = () => tokens[p];
    const next = () => tokens[p++];
    const eat = (tt, vv) => {
      const tok = peek();
      if (tok.t === tt && (vv == null || tok.v === vv)) {
        p++;
        return tok;
      }
      return null;
    };
    const expect = (tt, vv, msg) => {
      const tok = eat(tt, vv);
      if (!tok) {
        const got = peek();
        throw new Error(msg || `Expected ${tt}${vv ? ` "${vv}"` : ""}, got ${got.t} "${got.v}"`);
      }
      return tok;
    };

    function parseIff() {
      let left = parseImpl();
      while (eat("op", "<->")) {
        const right = parseImpl();
        left = { t: "iff", a: left, b: right };
      }
      return left;
    }

    function parseImpl() {
      let left = parseOr();
      if (eat("op", "->")) {
        const right = parseImpl();
        return { t: "imp", a: left, b: right };
      }
      return left;
    }

    function parseOr() {
      let left = parseAnd();
      while (eat("op", "|")) {
        const right = parseAnd();
        left = { t: "or", a: left, b: right };
      }
      return left;
    }

    function parseAnd() {
      let left = parseNot();
      while (eat("op", "&")) {
        const right = parseNot();
        left = { t: "and", a: left, b: right };
      }
      return left;
    }

    function parseNot() {
      if (eat("op", "!")) return { t: "not", a: parseNot() };
      return parseAtom();
    }

    function parseVar() {
      const tok = expect("id", null, "Expected a variable name");
      return tok.v;
    }

    function parseQuant() {
      const kw = next(); // forall/exists
      const vars = [];
      vars.push(parseVar());
      while (eat("op", ",")) vars.push(parseVar());
      expect("op", ".", 'Expected "." after variable list');
      const body = parseIff();
      return { t: kw.v, vars, body };
    }

    function parseAtom() {
      const tok = peek();

      if (tok.t === "kw" && (tok.v === "forall" || tok.v === "exists")) {
        return parseQuant();
      }
      if (tok.t === "kw" && (tok.v === "true" || tok.v === "false")) {
        next();
        return { t: "const", v: tok.v === "true" };
      }
      if (eat("op", "(")) {
        const inner = parseIff();
        expect("op", ")", 'Expected ")"');
        return inner;
      }

      // Predicate or equality
      if (tok.t === "id") {
        const id = next().v;
        if (eat("op", "(")) {
          // E(x,y)
          const a = parseVar();
          expect("op", ",", 'Expected ","');
          const b = parseVar();
          expect("op", ")", 'Expected ")"');
          return { t: "pred", name: id, args: [a, b] };
        }

        // x = y or x != y
        const op = eat("op", "=") || eat("op", "!=");
        if (!op) throw new Error('Expected "(" for predicate or "=" / "!=" for equality');
        const rhs = parseVar();
        return { t: "eq", a: id, b: rhs, neg: op.v === "!=" };
      }

      throw new Error(`Unexpected token ${tok.t} "${tok.v}"`);
    }

    const ast = parseIff();
    expect("eof", null, "Unexpected trailing input");
    return ast;
  }

  function evalFormula(node, env, rel, n) {
    switch (node.t) {
      case "const":
        return node.v;
      case "not":
        return !evalFormula(node.a, env, rel, n);
      case "and":
        return evalFormula(node.a, env, rel, n) && evalFormula(node.b, env, rel, n);
      case "or":
        return evalFormula(node.a, env, rel, n) || evalFormula(node.b, env, rel, n);
      case "imp": {
        const a = evalFormula(node.a, env, rel, n);
        if (!a) return true;
        return evalFormula(node.b, env, rel, n);
      }
      case "iff": {
        const a = evalFormula(node.a, env, rel, n);
        const b = evalFormula(node.b, env, rel, n);
        return a === b;
      }
      case "eq": {
        const av = env[node.a];
        const bv = env[node.b];
        const r = av === bv;
        return node.neg ? !r : r;
      }
      case "pred": {
        if (node.name !== "E") return false;
        const ax = env[node.args[0]];
        const by = env[node.args[1]];
        if (ax == null || by == null) return false;
        return rel[ax * n + by] === 1;
      }
      case "forall":
      case "exists": {
        const vars = node.vars;
        const isForall = node.t === "forall";
        const saved = [];
        for (let i = 0; i < vars.length; i++) saved.push(env[vars[i]]);

        const rec = (k) => {
          if (k === vars.length) return evalFormula(node.body, env, rel, n);
          const vname = vars[k];
          if (isForall) {
            for (let x = 0; x < n; x++) {
              env[vname] = x;
              if (!rec(k + 1)) return false;
            }
            return true;
          }
          for (let x = 0; x < n; x++) {
            env[vname] = x;
            if (rec(k + 1)) return true;
          }
          return false;
        };

        const out = rec(0);
        for (let i = 0; i < vars.length; i++) {
          const vname = vars[i];
          const prior = saved[i];
          if (prior == null) delete env[vname];
          else env[vname] = prior;
        }
        return out;
      }
      default:
        return false;
    }
  }

  function scoreAxioms(axioms, rel, n) {
    const env = Object.create(null);
    let ok = 0;
    for (let i = 0; i < axioms.length; i++) {
      if (evalFormula(axioms[i].ast, env, rel, n)) ok++;
    }
    return ok;
  }

  function randomizeRel(rel, n, rnd) {
    for (let i = 0; i < n * n; i++) rel[i] = rnd() < 0.5 ? 1 : 0;
  }

  function runSearch({ n, seed, axioms, timeBudgetMs }) {
    stopFlag = false;
    const rnd = mulberry32(toSeedInt(seed));

    const total = axioms.length;
    const rel = new Uint8Array(n * n);
    randomizeRel(rel, n, rnd);

    let curScore = total ? scoreAxioms(axioms, rel, n) : 0;
    let bestScore = curScore;
    let bestRel = rel.slice();
    let found = total ? bestScore === total : true;

    let iters = 0;
    let lastSend = performance.now();
    let lastImprove = performance.now();
    const t0 = performance.now();

    const flips = [];
    const maybeSend = (force) => {
      const now = performance.now();
      if (!force && now - lastSend < 120) return;
      lastSend = now;
      const buf = bestRel.slice().buffer;
      postMessage(
        {
          type: "progress",
          n,
          iters,
          bestScore,
          totalAxioms: total,
          found,
          matrix: buf,
        },
        [buf]
      );
    };

    maybeSend(true);

    while (!stopFlag) {
      const now = performance.now();
      if (found) break;
      if (now - t0 > timeBudgetMs) break;

      iters++;

      // Random restart if stuck
      if (now - lastImprove > 1200 && rnd() < 0.02) {
        randomizeRel(rel, n, rnd);
        curScore = total ? scoreAxioms(axioms, rel, n) : 0;
      }

      const m = rnd() < 0.12 ? 3 : 1;
      flips.length = 0;
      for (let k = 0; k < m; k++) {
        const idx = (rnd() * n * n) | 0;
        rel[idx] ^= 1;
        flips.push(idx);
      }

      const nextScore = total ? scoreAxioms(axioms, rel, n) : 0;
      const accept =
        nextScore > curScore || (nextScore === curScore && rnd() < 0.08) || (curScore === 0 && rnd() < 0.25);

      if (accept) {
        curScore = nextScore;
        if (nextScore > bestScore) {
          bestScore = nextScore;
          bestRel = rel.slice();
          lastImprove = now;
          found = total ? bestScore === total : true;
          maybeSend(true);
        } else {
          maybeSend(false);
        }
      } else {
        for (let k = 0; k < flips.length; k++) rel[flips[k]] ^= 1;
        maybeSend(false);
      }
    }

    maybeSend(true);
    postMessage({ type: "done", found });
  }

  function parseAllAxioms(axiomsText) {
    const lines = preprocessAxioms(axiomsText);
    const axioms = [];
    for (let i = 0; i < lines.length; i++) {
      const { lineNo, src } = lines[i];
      try {
        const toks = tokenize(src);
        const ast = parseFormula(toks);
        axioms.push({ lineNo, src, ast });
      } catch (e) {
        const msg = e && e.message ? e.message : String(e);
        throw new Error(`Line ${lineNo}: ${msg}`);
      }
    }
    return axioms;
  }

  onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "stop") {
      stopFlag = true;
      return;
    }
    if (msg.type === "start") {
      stopFlag = false;
      try {
        const n = Math.max(2, Math.min(9, Number(msg.n) || 6));
        const seed = msg.seed;
        const timeBudgetMs = Math.max(400, Math.min(30000, Number(msg.timeBudgetMs) || 12000));
        const axioms = parseAllAxioms(msg.axiomsText || "");
        runSearch({ n, seed, axioms, timeBudgetMs });
      } catch (e) {
        const message = e && e.message ? e.message : String(e);
        postMessage({ type: "error", message });
      }
    }
  };
})();

