/* eslint-disable no-restricted-globals */
(() => {
  let cancelled = false;

  function isAlpha(ch) {
    const c = ch.charCodeAt(0);
    return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || ch === '_';
  }

  function isAlnum(ch) {
    const c = ch.charCodeAt(0);
    return (
      (c >= 65 && c <= 90) ||
      (c >= 97 && c <= 122) ||
      (c >= 48 && c <= 57) ||
      ch === '_'
    );
  }

  function tokenize(s) {
    const out = [];
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (ch === ' ' || ch === '\n' || ch === '\t' || ch === '\r') {
        i++;
        continue;
      }
      if (ch === '(' || ch === ')' || ch === ',' || ch === '.' || ch === ':') {
        out.push({ t: ch });
        i++;
        continue;
      }
      if (ch === '~' || ch === '&' || ch === '|') {
        out.push({ t: ch });
        i++;
        continue;
      }
      if (ch === '=' ) {
        out.push({ t: '=' });
        i++;
        continue;
      }
      if (ch === '!' && s[i + 1] === '=') {
        out.push({ t: '!=' });
        i += 2;
        continue;
      }
      if (ch === '-' && s[i + 1] === '>') {
        out.push({ t: '->' });
        i += 2;
        continue;
      }
      if (isAlpha(ch)) {
        let j = i + 1;
        while (j < s.length && isAlnum(s[j])) j++;
        const w = s.slice(i, j);
        const lower = w.toLowerCase();
        if (lower === 'forall' || lower === 'exists') out.push({ t: lower });
        else out.push({ t: 'id', v: w });
        i = j;
        continue;
      }
      throw new Error(`Unexpected character "${ch}".`);
    }
    out.push({ t: 'eof' });
    return out;
  }

  function parse(src) {
    const toks = tokenize(src);
    let k = 0;

    function peek() {
      return toks[k];
    }
    function eat(t) {
      const p = peek();
      if (p.t !== t) throw new Error(`Expected "${t}" but got "${p.t}".`);
      k++;
      return p;
    }
    function match(t) {
      if (peek().t === t) {
        k++;
        return true;
      }
      return false;
    }

    function parseExpr() {
      return parseImplies();
    }

    function parseImplies() {
      let left = parseOr();
      if (match('->')) {
        const right = parseImplies();
        return { t: 'implies', a: left, b: right };
      }
      return left;
    }

    function parseOr() {
      let node = parseAnd();
      while (match('|')) {
        node = { t: 'or', a: node, b: parseAnd() };
      }
      return node;
    }

    function parseAnd() {
      let node = parseUnary();
      while (match('&')) {
        node = { t: 'and', a: node, b: parseUnary() };
      }
      return node;
    }

    function parseUnary() {
      if (match('~')) return { t: 'not', a: parseUnary() };
      if (match('forall')) return parseQuant('forall');
      if (match('exists')) return parseQuant('exists');
      return parseAtom();
    }

    function parseQuant(qt) {
      const id = eat('id').v;
      match('.');
      match(':');
      const body = parseUnary();
      return { t: qt, v: id, a: body };
    }

    function parseAtom() {
      if (match('(')) {
        const e = parseExpr();
        eat(')');
        return e;
      }

      const first = eat('id').v;
      if (match('(')) {
        const args = [];
        if (!match(')')) {
          args.push(eat('id').v);
          while (match(',')) args.push(eat('id').v);
          eat(')');
        }
        return { t: 'pred', name: first, args };
      }

      if (match('=')) {
        const second = eat('id').v;
        return { t: 'eq', a: first, b: second, neg: false };
      }
      if (match('!=')) {
        const second = eat('id').v;
        return { t: 'eq', a: first, b: second, neg: true };
      }

      throw new Error(`Unexpected token after "${first}".`);
    }

    const ast = parseExpr();
    if (peek().t !== 'eof') throw new Error(`Unexpected token "${peek().t}".`);
    return ast;
  }

  function freeVars(node, bound = new Set(), out = new Set()) {
    switch (node.t) {
      case 'pred':
        for (const v of node.args) if (!bound.has(v)) out.add(v);
        return out;
      case 'eq':
        if (!bound.has(node.a)) out.add(node.a);
        if (!bound.has(node.b)) out.add(node.b);
        return out;
      case 'not':
        return freeVars(node.a, bound, out);
      case 'and':
      case 'or':
      case 'implies':
        freeVars(node.a, bound, out);
        freeVars(node.b, bound, out);
        return out;
      case 'forall':
      case 'exists': {
        const b2 = new Set(bound);
        b2.add(node.v);
        return freeVars(node.a, b2, out);
      }
      default:
        throw new Error(`Unknown node type "${node.t}".`);
    }
  }

  function checkSignature(node) {
    switch (node.t) {
      case 'pred': {
        const name = node.name;
        if (name === 'E') {
          if (node.args.length !== 2) throw new Error('E expects 2 arguments.');
        } else if (name === 'P') {
          if (node.args.length !== 1) throw new Error('P expects 1 argument.');
        } else {
          throw new Error(`Unknown predicate "${name}". Use E(x,y) and P(x).`);
        }
        return;
      }
      case 'eq':
        return;
      case 'not':
        return checkSignature(node.a);
      case 'and':
      case 'or':
      case 'implies':
        checkSignature(node.a);
        checkSignature(node.b);
        return;
      case 'forall':
      case 'exists':
        return checkSignature(node.a);
      default:
        throw new Error(`Unknown node type "${node.t}".`);
    }
  }

  function evalNode(node, env, model) {
    switch (node.t) {
      case 'pred': {
        const name = node.name;
        if (name === 'E') {
          const a = env[node.args[0]];
          const b = env[node.args[1]];
          const idx = a * model.n + b;
          return ((model.eMask >> BigInt(idx)) & 1n) === 1n;
        }
        if (name === 'P') {
          const a = env[node.args[0]];
          return ((model.pMask >> BigInt(a)) & 1n) === 1n;
        }
        return false;
      }
      case 'eq': {
        const ok = env[node.a] === env[node.b];
        return node.neg ? !ok : ok;
      }
      case 'not':
        return !evalNode(node.a, env, model);
      case 'and': {
        const A = evalNode(node.a, env, model);
        if (!A) return false;
        return evalNode(node.b, env, model);
      }
      case 'or': {
        const A = evalNode(node.a, env, model);
        if (A) return true;
        return evalNode(node.b, env, model);
      }
      case 'implies': {
        const A = evalNode(node.a, env, model);
        if (!A) return true;
        return evalNode(node.b, env, model);
      }
      case 'forall': {
        const prev = env[node.v];
        for (let i = 0; i < model.n; i++) {
          env[node.v] = i;
          if (!evalNode(node.a, env, model)) {
            if (prev === undefined) delete env[node.v];
            else env[node.v] = prev;
            return false;
          }
        }
        if (prev === undefined) delete env[node.v];
        else env[node.v] = prev;
        return true;
      }
      case 'exists': {
        const prev = env[node.v];
        for (let i = 0; i < model.n; i++) {
          env[node.v] = i;
          if (evalNode(node.a, env, model)) {
            if (prev === undefined) delete env[node.v];
            else env[node.v] = prev;
            return true;
          }
        }
        if (prev === undefined) delete env[node.v];
        else env[node.v] = prev;
        return false;
      }
      default:
        throw new Error(`Unknown node type "${node.t}".`);
    }
  }

  function countBitsBigInt(x) {
    let c = 0;
    let v = x;
    while (v !== 0n) {
      v &= v - 1n;
      c++;
    }
    return c;
  }

  function runSearch({ src, maxN, goal }) {
    cancelled = false;
    const t0 = performance.now();

    let ast;
    try {
      ast = parse(src);
      checkSignature(ast);
    } catch (e) {
      postMessage({ type: 'error', message: String(e && e.message ? e.message : e) });
      return;
    }

    const fv = Array.from(freeVars(ast)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    let note = '';
    if (fv.length) {
      note = `Note: free variables found: ${fv.join(', ')}. I wrapped the formula with forall to make it a sentence.`;
      for (let i = fv.length - 1; i >= 0; i--) ast = { t: 'forall', v: fv[i], a: ast };
    }

    if (goal === 'countermodel') {
      note = (note ? note + '\n' : '') + 'Goal is countermodel, so I searched for a model of the negation.';
      ast = { t: 'not', a: ast };
    }

    const N = Math.max(1, Math.min(4, maxN | 0));
    let tested = 0;
    let lastProg = performance.now();

    for (let n = 1; n <= N; n++) {
      const eBits = n * n;
      const pBits = n;
      const totalBits = eBits + pBits;
      const total = 1 << totalBits;
      const eMaskMask = (1 << eBits) - 1;

      const env = Object.create(null);

      for (let m = 0; m < total; m++) {
        if (cancelled) {
          postMessage({ type: 'done', found: false, message: 'Cancelled.' });
          return;
        }
        tested++;

        const eMask = BigInt(m & eMaskMask);
        const pMask = BigInt(m >>> eBits);
        const model = { n, eMask, pMask };

        if (evalNode(ast, env, model)) {
          const ms = performance.now() - t0;
          const eCount = countBitsBigInt(eMask);
          const pCount = countBitsBigInt(pMask);
          postMessage({
            type: 'found',
            goal,
            tested,
            ms,
            note,
            model: {
              n,
              eMask: eMask.toString(),
              pMask: pMask.toString(),
              eCount,
              pCount,
            },
          });
          return;
        }

        const now = performance.now();
        if (now - lastProg > 80) {
          lastProg = now;
          postMessage({ type: 'progress', n, tested });
        }
      }
    }

    postMessage({
      type: 'done',
      found: false,
      message: `No ${goal} found up to size ${N}.`,
    });
  }

  onmessage = (ev) => {
    const msg = ev.data || {};
    if (msg.type === 'cancel') {
      cancelled = true;
      return;
    }
    if (msg.type === 'run') {
      runSearch(msg);
    }
  };
})();

