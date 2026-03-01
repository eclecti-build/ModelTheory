/* eslint-disable no-restricted-globals */

function fnv1a32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function pickPalette(rng) {
  const palettes = [
    ["#5ddcff", "#be78ff", "#ffd36e", "#b8ffb8"],
    ["#a6ffcb", "#86a8ff", "#ff7a9a", "#ffe7a6"],
    ["#8ef9ff", "#ffb3f7", "#c8ff8a", "#ffffff"],
    ["#76b6ff", "#f8d46b", "#f47aa3", "#b9ffde"],
  ];
  return palettes[Math.floor(rng() * palettes.length)];
}

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function buildRules({ det, noise, refl }, rng) {
  const base = [
    "F[+F]F[-F]F",
    "F[+F]F",
    "F[-F]F",
    "F[+F][-F]F",
    "F[+F]F[+F]F",
  ];

  const variants = [
    "F[+F]F[-F]F",
    "F[+F]F[-F]",
    "F[+F]F",
    "F[-F]F",
    "F[+F][-F]F",
    "F[+F]F[+F]F",
  ];

  const ruleA = det ? base[0] : base[Math.floor(rng() * base.length)];
  const ruleB = noise ? variants : base;
  const reflectBias = refl ? 1 : 0;

  return {
    expandF(stepIndex) {
      if (det) return ruleA;
      const r = rng();
      const idx = Math.floor(r * ruleB.length);
      let out = ruleB[idx];
      if (reflectBias && rng() < 0.33) out = out.replaceAll("+", "_").replaceAll("-", "+").replaceAll("_", "-");
      if (noise && rng() < 0.12) out = out.replaceAll("F", "FF");
      if (noise && rng() < 0.10) out = out.replaceAll("]", "]F");
      if (noise && stepIndex > 2 && rng() < 0.08) out = "F" + out;
      return out;
    },
  };
}

function expandLSystem(seed, depth, opts) {
  const h = fnv1a32(seed);
  const rng = mulberry32(h);
  const rules = buildRules(opts, rng);

  let s = "F";
  const softCap = 240000;
  for (let i = 0; i < depth; i++) {
    let next = "";
    for (let j = 0; j < s.length; j++) {
      const ch = s[j];
      if (ch === "F") next += rules.expandF(i);
      else next += ch;
      if (next.length > softCap) break;
    }
    s = next;
    if (s.length > softCap) break;
  }

  const angleBase = (18 + Math.floor(rng() * 24)) * (Math.PI / 180);
  const angle = clamp(angleBase + (opts.noise ? (rng() - 0.5) * 0.18 : 0), 0.16, 0.9);
  const wobble = opts.noise ? 0.15 + rng() * 0.18 : 0.0;
  const drift = opts.refl ? (rng() - 0.5) * 0.06 : 0.0;
  const step = 1;
  const palette = pickPalette(rng);

  return { s, angle, wobble, drift, palette, seedHash: h };
}

function turtleToSegments(str, angle, wobble, drift, seedHash, maxSegments) {
  const rng = mulberry32(seedHash ^ 0x9e3779b9);
  const stack = [];
  let x = 0;
  let y = 0;
  let dir = -Math.PI / 2;

  let minX = x;
  let maxX = x;
  let minY = y;
  let maxY = y;

  const seg = new Float32Array(Math.max(4, maxSegments * 4));
  let count = 0;

  const n = str.length;
  for (let i = 0; i < n; i++) {
    const ch = str[i];
    if (ch === "F") {
      const w = wobble ? (rng() - 0.5) * wobble : 0;
      const dd = drift ? drift : 0;
      const a = dir + w + dd;
      const nx = x + Math.cos(a);
      const ny = y + Math.sin(a);

      if (count < maxSegments) {
        const k = count * 4;
        seg[k] = x;
        seg[k + 1] = y;
        seg[k + 2] = nx;
        seg[k + 3] = ny;
      }
      count++;

      x = nx;
      y = ny;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    } else if (ch === "+") {
      dir += angle;
    } else if (ch === "-") {
      dir -= angle;
    } else if (ch === "[") {
      stack.push([x, y, dir]);
    } else if (ch === "]") {
      const s = stack.pop();
      if (s) {
        x = s[0];
        y = s[1];
        dir = s[2];
      }
    }
    if (count >= maxSegments) break;
  }

  const bounds = { minX, maxX, minY, maxY };
  return { seg: seg.slice(0, Math.min(count, maxSegments) * 4), count: Math.min(count, maxSegments), bounds };
}

self.onmessage = (ev) => {
  const msg = ev.data || {};
  if (msg.type !== "render") return;

  const seed = String(msg.seed ?? "");
  const depth = clamp(Number(msg.depth ?? 6), 2, 10);
  const opts = {
    det: Boolean(msg.det),
    noise: Boolean(msg.noise),
    refl: Boolean(msg.refl),
  };
  const maxSegments = clamp(Number(msg.maxSegments ?? 40000), 2000, 120000);

  const t0 = performance.now();
  const { s, angle, wobble, drift, palette, seedHash } = expandLSystem(seed, depth, opts);
  const { seg, count, bounds } = turtleToSegments(s, angle, wobble, drift, seedHash, maxSegments);
  const t1 = performance.now();

  self.postMessage(
    {
      type: "segments",
      seed,
      depth,
      opts,
      palette,
      count,
      bounds,
      computeMs: Math.round((t1 - t0) * 10) / 10,
      segments: seg.buffer,
    },
    [seg.buffer]
  );
};

