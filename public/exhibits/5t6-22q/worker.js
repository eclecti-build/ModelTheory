/* eslint-disable no-restricted-globals */
(() => {
  let stopFlag = false;
  let running = false;

  function err(message) {
    postMessage({ type: "error", message });
  }

  function fnv1a32(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0);
  }

  function xorshift32(seed) {
    let x = seed >>> 0;
    return () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0);
    };
  }

  function tokenize(src) {
    const s = String(src);
    const tokens = [];
    const isAlpha = (c) => /[A-Za-z_]/.test(c);
    const isAlnum = (c) => /[A-Za-z0-9_]/.test(c);
    const isSpace = (c) => c === " " || c === "\t" || c === "\n" || c === "\r";

    const push = (type, value, pos) => tokens.push({ type, value, pos });

    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (isSpace(c)) {
        i++;
        continue;
      }

      const two = s.slice(i, i + 2);
      const three = s.slice(i, i + 3);
      if (three === "<->") {
        push("op", "<->", i);
        i += 3;
        continue;
      }
      if (two === "->" || two === "!=") {
        push("op", two, i);
        i += 2;
        continue;
      }
      if (c === "=") {
        push("op", "=", i);
        i++;
        continue;
      }
      if (c === "(" || c === ")" || c === "," || c === ".") {
        push("punc", c, i);
        i++;
        continue;
      }

      if (isAlpha(c)) {
        let j = i + 1;
        while (j < s.length && isAlnum(s[j])) j++;
        const raw = s.slice(i, j);
        const low = raw.toLowerCase();
        const kws = new Set([
          "forall",
          "exists",
          "and",
          "or",
          "not",
          "true",
          "false",
        ]);
        if (kws.has(low)) push("kw", low, i);
        else push("id", raw, i);
        i = j;
        continue;
      }

      throw new Error(`Unexpected character "${c}" at ${i}.`);
    }

    push("eof", "", s.length);
    return tokens;
  }

  function parse(src) {
    const tokens = tokenize(src);
    let k = 0;

    const peek = () => tokens[k];
    const prev = () => tokens[Math.max(0, k - 1)];
    const eat = () => tokens[k++];
    const match = (type, value = null) => {
      const t = peek();
      if (!t || t.type !== type) return false;
      if (value !== null && t.value !== value) return false;
      k++;
      return true;
    };
    const expect = (type, value = null) => {
      const t = peek();
      if (!t || t.type !== type || (value !== null && t.value !== value)) {
        const want = value !== null ? `${type} "${value}"` : type;
        const got = t ? `${t.type} "${t.value}"` : "end";
        throw new Error(`Expected ${want}, got ${got} at ${t?.pos ?? prev().pos}.`);
      }
      return eat();
    };

    function parseIff() {
      let node = parseImplies();
      while (match("op", "<->")) {
        const right = parseImplies();
        node = { kind: "iff", left: node, right };
      }
      return node;
    }

    function parseImplies() {
      let left = parseOr();
      if (match("op", "->")) {
        const right = parseImplies();
        return { kind: "implies", left, right };
      }
      return left;
    }

    function parseOr() {
      let node = parseAnd();
      while (match("kw", "or")) {
        const right = parseAnd();
        node = { kind: "or", left: node, right };
      }
      return node;
    }

    function parseAnd() {
      let node = parseNot();
      while (match("kw", "and")) {
        const right = parseNot();
        node = { kind: "and", left: node, right };
      }
      return node;
    }

    function parseNot() {
      if (match("kw", "not")) return { kind: "not", expr: parseNot() };
      return parseQuantOrAtom();
    }

    function parseTerm() {
      const t = expect("id");
      return { kind: "var", name: t.value, pos: t.pos };
    }

    function parseQuantOrAtom() {
      const t = peek();

      if (match("punc", "(")) {
        const inner = parseIff();
        expect("punc", ")");
        return inner;
      }

      if (t.type === "kw" && (t.value === "forall" || t.value === "exists")) {
        const q = eat().value;
        const vars = [];
        while (peek().type === "id") vars.push(eat().value);
        if (!vars.length) throw new Error(`Expected variable after ${q} at ${t.pos}.`);
        expect("punc", ".");
        let body = parseIff();
        for (let i = vars.length - 1; i >= 0; i--) {
          body = { kind: q, var: vars[i], body };
        }
        return body;
      }

      if (t.type === "kw" && (t.value === "true" || t.value === "false")) {
        eat();
        return { kind: "const", value: t.value === "true" };
      }

      if (t.type === "id") {
        const t1 = tokens[k];
        const t2 = tokens[k + 1];
        if (t2 && t2.type === "op" && (t2.value === "=" || t2.value === "!=")) {
          const left = parseTerm();
          const op = expect("op");
          const right = parseTerm();
          return { kind: op.value === "=" ? "eq" : "neq", left, right };
        }
        if (t2 && t2.type === "punc" && t2.value === "(") {
          const name = eat().value;
          expect("punc", "(");
          const args = [];
          if (!match("punc", ")")) {
            args.push(parseTerm());
            while (match("punc", ",")) args.push(parseTerm());
            expect("punc", ")");
          }
          return { kind: "pred", name, args, pos: t1.pos };
        }
        throw new Error(`Bare variable "${t.value}" at ${t.pos}. Use P(x), R(x,y), or x = y.`);
      }

      throw new Error(`Unexpected token ${t.type} "${t.value}" at ${t.pos}.`);
    }

    const ast = parseIff();
    expect("eof");
    return ast;
  }

  function compile(ast) {
    function evalNode(node, env, model) {
      switch (node.kind) {
        case "const":
          return !!node.value;
        case "not":
          return !evalNode(node.expr, env, model);
        case "and":
          return evalNode(node.left, env, model) && evalNode(node.right, env, model);
        case "or":
          return evalNode(node.left, env, model) || evalNode(node.right, env, model);
        case "implies": {
          const a = evalNode(node.left, env, model);
          if (!a) return true;
          return evalNode(node.right, env, model);
        }
        case "iff": {
          const a = evalNode(node.left, env, model);
          const b = evalNode(node.right, env, model);
          return a === b;
        }
        case "forall": {
          const n = model.n;
          const v = node.var;
          const prev = env.hasOwnProperty(v) ? env[v] : undefined;
          const had = env.hasOwnProperty(v);
          for (let i = 0; i < n; i++) {
            env[v] = i;
            if (!evalNode(node.body, env, model)) {
              if (had) env[v] = prev;
              else delete env[v];
              return false;
            }
          }
          if (had) env[v] = prev;
          else delete env[v];
          return true;
        }
        case "exists": {
          const n = model.n;
          const v = node.var;
          const prev = env.hasOwnProperty(v) ? env[v] : undefined;
          const had = env.hasOwnProperty(v);
          for (let i = 0; i < n; i++) {
            env[v] = i;
            if (evalNode(node.body, env, model)) {
              if (had) env[v] = prev;
              else delete env[v];
              return true;
            }
          }
          if (had) env[v] = prev;
          else delete env[v];
          return false;
        }
        case "eq":
        case "neq": {
          const a = env[node.left.name];
          const b = env[node.right.name];
          if (a === undefined || b === undefined) {
            throw new Error(`Unbound variable in equality. Did you forget a quantifier?`);
          }
          return node.kind === "eq" ? a === b : a !== b;
        }
        case "pred": {
          const name = String(node.name);
          if (name.toLowerCase() === "p") {
            if (node.args.length !== 1) throw new Error(`P expects 1 argument.`);
            const a = env[node.args[0].name];
            if (a === undefined) throw new Error(`Unbound variable "${node.args[0].name}".`);
            return ((model.pMask >>> a) & 1) === 1;
          }
          if (name.toLowerCase() === "r") {
            if (node.args.length !== 2) throw new Error(`R expects 2 arguments.`);
            const a = env[node.args[0].name];
            const b = env[node.args[1].name];
            if (a === undefined || b === undefined) throw new Error(`Unbound variable in R(x,y).`);
            const idx = a * model.n + b;
            return ((model.rMask >> BigInt(idx)) & 1n) === 1n;
          }
          throw new Error(`Unknown predicate "${name}". Only P(x) and R(x,y) are supported.`);
        }
        default:
          throw new Error(`Unknown AST node kind: ${node.kind}`);
      }
    }

    return (model) => evalNode(ast, Object.create(null), model);
  }

  function popcount32(x) {
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }

  function popcountBigInt(bi) {
    let x = bi;
    let c = 0;
    while (x) {
      x &= (x - 1n);
      c++;
    }
    return c;
  }

  function modelFromMasks(n, pMask, rMaskBig) {
    const pCount = popcount32(pMask >>> 0);
    const rCount = popcountBigInt(rMaskBig);
    return {
      n,
      pMask: pMask >>> 0,
      rMask: rMaskBig.toString(),
      pCount,
      rCount,
    };
  }

  function exhaustiveSearch(check, maxN, limit) {
    let found = 0;
    let checked = 0;
    const t0 = Date.now();
    const reportEvery = 5000;

    for (let n = 1; n <= maxN; n++) {
      const pTotal = 1 << n;
      const rBits = n * n;
      const rTotal = 1 << rBits;
      const totalHere = pTotal * rTotal;
      let checkedHere = 0;

      for (let pMask = 0; pMask < pTotal; pMask++) {
        for (let rMask = 0; rMask < rTotal; rMask++) {
          if (stopFlag) {
            const dt = ((Date.now() - t0) / 1000).toFixed(2);
            postMessage({
              type: "stopped",
              summary: `Checked ${checked.toLocaleString()} candidates in ${dt}s. Found ${found}.`,
            });
            return;
          }

          checked++;
          checkedHere++;
          if (checkedHere % reportEvery === 0) {
            postMessage({
              type: "progress",
              phase: "exhaustive",
              n,
              checked: checkedHere,
              total: totalHere,
              found,
            });
          }

          const model = { n, pMask: pMask >>> 0, rMask: BigInt(rMask) };
          let ok = false;
          try {
            ok = !!check(model);
          } catch (e) {
            throw e;
          }
          if (ok) {
            found++;
            postMessage({ type: "result", model: modelFromMasks(n, pMask, BigInt(rMask)) });
            if (found >= limit) {
              const dt = ((Date.now() - t0) / 1000).toFixed(2);
              postMessage({
                type: "done",
                summary: `Limit reached. Checked ${checked.toLocaleString()} in ${dt}s.`,
              });
              return;
            }
          }
        }
      }
    }

    const dt = ((Date.now() - t0) / 1000).toFixed(2);
    postMessage({
      type: "done",
      summary: `Exhausted sizes up to ${maxN}. Checked ${checked.toLocaleString()} in ${dt}s.`,
    });
  }

  function randomSearch(check, maxN, limit, seed) {
    let found = 0;
    let checked = 0;
    const t0 = Date.now();
    const rng = xorshift32(seed ^ fnv1a32("tiny-models"));
    const reportEvery = 6000;
    const budget = 260000;

    while (!stopFlag && found < limit && checked < budget) {
      const n = 1 + (rng() % maxN);
      const pMask = rng() & ((1 << n) - 1);
      const bits = n * n;
      let rMask = 0n;
      for (let b = 0; b < bits; b++) {
        const bit = (rng() & 1) === 1;
        if (bit) rMask |= (1n << BigInt(b));
      }
      checked++;

      if (checked % reportEvery === 0) {
        postMessage({
          type: "progress",
          phase: "random",
          n,
          checked,
          total: 0,
          found,
        });
      }

      const model = { n, pMask: pMask >>> 0, rMask };
      let ok = false;
      try {
        ok = !!check(model);
      } catch (e) {
        throw e;
      }
      if (ok) {
        found++;
        postMessage({ type: "result", model: modelFromMasks(n, pMask, rMask) });
      }
    }

    if (stopFlag) {
      const dt = ((Date.now() - t0) / 1000).toFixed(2);
      postMessage({
        type: "stopped",
        summary: `Checked ${checked.toLocaleString()} samples in ${dt}s. Found ${found}.`,
      });
      return;
    }
    const dt = ((Date.now() - t0) / 1000).toFixed(2);
    postMessage({
      type: "done",
      summary: `Sampled ${checked.toLocaleString()} candidates in ${dt}s. Found ${found}.`,
    });
  }

  onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "stop") {
      stopFlag = true;
      return;
    }
    if (msg.type !== "start") return;
    if (running) return;

    stopFlag = false;
    running = true;

    try {
      const sentence = String(msg.sentence || "").trim();
      const maxN = Math.max(1, Math.min(4, Number(msg.maxN || 4)));
      const limit = Math.max(1, Math.min(200, Number(msg.limit || 30)));
      const mode = String(msg.mode || "exhaustive");
      const seed = (Number(msg.seed) >>> 0) || (Date.now() >>> 0);

      if (!sentence) {
        err("Empty sentence.");
        running = false;
        return;
      }

      const ast = parse(sentence);
      const check = compile(ast);

      postMessage({
        type: "progress",
        phase: "starting",
        n: 1,
        checked: 0,
        total: 0,
        found: 0,
      });

      if (mode === "random") randomSearch(check, maxN, limit, seed);
      else exhaustiveSearch(check, maxN, limit);
    } catch (e) {
      err(String(e && e.message ? e.message : e));
    } finally {
      running = false;
      stopFlag = false;
    }
  };
})();
