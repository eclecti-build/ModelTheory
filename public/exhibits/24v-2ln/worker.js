(() => {
  "use strict";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function mix32(x) {
    x |= 0;
    x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
    x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
    return (x ^ (x >>> 16)) | 0;
  }

  function makeRng(seed) {
    let s = mix32(seed) | 0;
    return () => {
      s |= 0;
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
  }

  let cells = 360;
  let seed = 1;
  let complexity = 3;
  let states = 12;
  let noise = 0.02;
  let rng = makeRng(1);
  let rule = null;
  let row = null;
  let gen = 0;

  function idx3(l, c, r) {
    return (l * states + c) * states + r;
  }

  function buildRule() {
    const size = states * states * states;
    rule = new Uint16Array(size);
    const r = makeRng(seed ^ mix32(states * 97) ^ mix32(complexity * 701));
    for (let i = 0; i < size; i++) {
      const a = Math.floor(r() * states);
      const b = i % states;
      const blend = r();
      rule[i] = blend < 0.35 ? b : a;
    }
    const bias = 0.22 + 0.06 * complexity;
    for (let i = 0; i < size; i++) {
      if (r() < bias) {
        const l = Math.floor(i / (states * states));
        const c = Math.floor((i / states) % states);
        const rr = i % states;
        rule[i] = (l + c + rr + (i % 3)) % states;
      }
    }
  }

  function seedRow() {
    rng = makeRng(seed ^ 0x1f2e3d4c);
    row = new Uint16Array(cells);
    for (let i = 0; i < cells; i++) row[i] = Math.floor(rng() * states);
    const spikes = clamp(6 + complexity * 2, 6, 18);
    for (let k = 0; k < spikes; k++) {
      const at = Math.floor(rng() * cells);
      row[at] = (row[at] + 1 + Math.floor(rng() * (states - 1))) % states;
    }
  }

  function nextRow() {
    const out = new Uint16Array(cells);
    let changes = 0;
    for (let i = 0; i < cells; i++) {
      const l = row[(i - 1 + cells) % cells] | 0;
      const c = row[i] | 0;
      const r = row[(i + 1) % cells] | 0;
      let v = rule[idx3(l, c, r)] | 0;
      if (noise > 0 && rng() < noise) v = Math.floor(rng() * states);
      out[i] = v;
      if (v !== c) changes++;
    }
    row = out;
    const entropy = cells <= 0 ? 0 : changes / cells;
    return { row: out, entropy };
  }

  function handleInit(msg) {
    gen = msg.gen | 0;
    cells = clamp(msg.cells | 0, 80, 2000);
    seed = (msg.seed | 0) || 0;
    complexity = clamp(msg.complexity | 0, 1, 5);
    noise = clamp(Number(msg.noise ?? 0.02), 0, 0.25);
    states = 6 + complexity * 2;
    rng = makeRng(seed ^ mix32(cells * 17));
    buildRule();
    seedRow();
  }

  function handleNext(msg) {
    if (((msg.gen | 0) !== (gen | 0)) || !row || !rule) return;
    const batch = clamp(msg.batch | 0, 1, 120);
    const out = new Uint16Array(batch * cells);
    let ent = 0;
    for (let r = 0; r < batch; r++) {
      const { row: rr, entropy } = nextRow();
      ent += entropy;
      out.set(rr, r * cells);
    }
    ent = ent / batch;
    postMessage(
      {
        type: "rows",
        gen,
        batch,
        cells,
        states,
        entropy: ent,
        buffer: out.buffer,
      },
      [out.buffer]
    );
  }

  function handlePoke(msg) {
    if (!row) return;
    const at = clamp(msg.at | 0, 0, cells - 1);
    const strength = clamp(msg.strength | 0, 1, 24);
    const v = row[at] | 0;
    row[at] = (v + strength) % states;
  }

  onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || !msg.type) return;
    if (msg.type === "init") handleInit(msg);
    else if (msg.type === "next") handleNext(msg);
    else if (msg.type === "poke") handlePoke(msg);
  };
})();
