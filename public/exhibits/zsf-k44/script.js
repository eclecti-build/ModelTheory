(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const paper = $("#paper");
  const front = $("#front");
  const back = $("#back");
  const fold = $("#fold");
  const foldInner = $("#foldInner");
  const corner = $("#corner");
  const creaseLine = $("#creaseLine");
  const sub = $("#sub");

  const foundEl = $("#found");
  const metaEl = $("#meta");
  const creasesEl = $("#creases");
  const newNoteBtn = $("#newNote");
  const resetCreasesBtn = $("#resetCreases");

  const STORE_KEY = "zsf-k44-fold-creases-v1";

  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const lerp = (a, b, t) => a + (b - a) * t;
  const supportsClipPathPolygon =
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    (CSS.supports("clip-path", "polygon(0 0, 100% 0, 0 100%)") ||
      CSS.supports("-webkit-clip-path", "polygon(0 0, 100% 0, 0 100%)"));

  function xmur3(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return (h ^= h >>> 16) >>> 0;
    };
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
      t += 0x6D2B79F5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  function chance(rng, p) {
    return rng() < p;
  }

  function nowStamp() {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  }

  function safeJsonParse(s, fallback) {
    try {
      const v = JSON.parse(s);
      return v ?? fallback;
    } catch {
      return fallback;
    }
  }

  function loadCreases() {
    const raw = localStorage.getItem(STORE_KEY);
    const list = safeJsonParse(raw || "[]", []);
    if (!Array.isArray(list)) return [];
    return list
      .filter((x) => x && typeof x === "object")
      .map((x) => ({
        at: typeof x.at === "string" ? x.at : "??:??",
        line: typeof x.line === "string" ? x.line : "",
        m: typeof x.m === "number" ? x.m : 0,
      }))
      .slice(-18);
  }

  function saveCreases(list) {
    localStorage.setItem(STORE_KEY, JSON.stringify(list.slice(-18)));
  }

  function renderCreases(list) {
    creasesEl.innerHTML = "";
    if (!list.length) {
      const li = document.createElement("li");
      li.textContent = "No creases yet.";
      creasesEl.appendChild(li);
      return;
    }
    for (const item of list.slice().reverse()) {
      const li = document.createElement("li");
      li.textContent = `${item.at} · ${item.line}`;
      creasesEl.appendChild(li);
    }
  }

  function makeGridLines(rng) {
    const verbs = ["keep", "hold", "forget", "lend", "return", "hide", "carry", "leave", "touch", "name", "cut", "mend"];
    const nouns = ["the key", "a small light", "your last coin", "the warm cup", "the lost glove", "this map", "a quiet rule", "the spare thread", "the extra minute", "the wrong door"];
    const places = ["by the sink", "under the book", "in the pocket", "at the window", "near the stairs", "behind the plant", "on the rail", "beside the shoe"];
    const moods = ["today", "for once", "when it matters", "until it stops", "because you can", "without asking", "before noon", "after you blink"];

    const cols = 30;
    const rows = 16;
    const pad = (s, n) => (s.length >= n ? s.slice(0, n) : s + " ".repeat(n - s.length));

    const lines = [];
    lines.push(pad("NOTE", cols));
    lines.push(pad("Fold the corner into the page.", cols));
    lines.push(pad("", cols));

    for (let r = 0; r < rows; r++) {
      const v = pick(rng, verbs);
      const n = pick(rng, nouns);
      const p = pick(rng, places);
      const m = pick(rng, moods);
      const extra = chance(rng, 0.35) ? `, ${pick(rng, ["then wait", "then go", "then stop", "then listen", "then laugh"])}` : "";
      const s = `${v} ${n} ${p} ${m}${extra}.`;
      lines.push(pad(s, cols));
    }

    lines.push(pad("", cols));
    lines.push(pad("If the paper feels stubborn, it is.", cols));
    return lines.join("\n");
  }

  function makeHiddenMessage(rng) {
    const a = [
      "You keep finding the same sentence.",
      "The fold tells on you.",
      "Do not smooth it out.",
      "You were here, and it stayed.",
      "This is the part you reread.",
      "A crease is a decision.",
      "You can leave it unfinished.",
      "Hold the corner. Let it drift.",
    ];
    const b = [
      "It is not advice.",
      "It is not a warning.",
      "It is not a secret.",
      "It is just true enough.",
      "It is a receipt for attention.",
      "It is a small promise you forgot you made.",
    ];
    return `${pick(rng, a)} ${pick(rng, b)}`;
  }

  function prettyFoldLine(m) {
    const t = clamp(m, 0, 1);
    const levels = [
      "barely folded",
      "a soft crease",
      "a stubborn crease",
      "a deep crease",
      "folded hard",
    ];
    return levels[Math.floor(t * (levels.length - 1) + 0.0001)];
  }

  function rectIntersections(lineP, lineDir, w, h) {
    const pts = [];
    const add = (x, y) => {
      if (x < -1e-6 || x > w + 1e-6 || y < -1e-6 || y > h + 1e-6) return;
      pts.push({ x: clamp(x, 0, w), y: clamp(y, 0, h) });
    };

    const dx = lineDir.x;
    const dy = lineDir.y;
    const px = lineP.x;
    const py = lineP.y;

    if (Math.abs(dx) > 1e-6) {
      const t0 = (0 - px) / dx;
      add(0, py + t0 * dy);
      const t1 = (w - px) / dx;
      add(w, py + t1 * dy);
    }
    if (Math.abs(dy) > 1e-6) {
      const t2 = (0 - py) / dy;
      add(px + t2 * dx, 0);
      const t3 = (h - py) / dy;
      add(px + t3 * dx, h);
    }

    const uniq = [];
    for (const p of pts) {
      if (!uniq.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 0.5)) uniq.push(p);
    }
    if (uniq.length < 2) return null;

    let best = [uniq[0], uniq[1]];
    let bestD = -1;
    for (let i = 0; i < uniq.length; i++) {
      for (let j = i + 1; j < uniq.length; j++) {
        const d = (uniq[i].x - uniq[j].x) ** 2 + (uniq[i].y - uniq[j].y) ** 2;
        if (d > bestD) {
          bestD = d;
          best = [uniq[i], uniq[j]];
        }
      }
    }
    return best;
  }

  function polygonForCornerFold(P, w, h) {
    const C = { x: w, y: h };
    const vx = P.x - C.x;
    const vy = P.y - C.y;
    const dist = Math.hypot(vx, vy);
    const m = clamp(dist / Math.hypot(w, h), 0, 1);

    if (dist < 2) {
      return {
        m: 0,
        clip: `polygon(100% 100%, 100% 100%, 100% 100%)`,
        line: null,
      };
    }

    const ux = vx / dist;
    const uy = vy / dist;
    const mid = { x: (P.x + C.x) * 0.5, y: (P.y + C.y) * 0.5 };
    const dir = { x: -uy, y: ux };

    const seg = rectIntersections(mid, dir, w, h);
    if (!seg) {
      return {
        m,
        clip: `polygon(100% 100%, 100% 100%, 100% 100%)`,
        line: null,
      };
    }

    const [A, B] = seg;
    const clip = `polygon(100% 100%, ${A.x / w * 100}% ${A.y / h * 100}%, ${B.x / w * 100}% ${B.y / h * 100}%)`;
    return { m, clip, line: { A, B } };
  }

  function setCreaseSvgLine(line, w, h) {
    if (!line) {
      creaseLine.setAttribute("x1", "0");
      creaseLine.setAttribute("y1", "0");
      creaseLine.setAttribute("x2", "0");
      creaseLine.setAttribute("y2", "0");
      creaseLine.style.opacity = "0";
      return;
    }
    creaseLine.style.opacity = "1";
    creaseLine.setAttribute("x1", String((line.A.x / w) * 1000));
    creaseLine.setAttribute("y1", String((line.A.y / h) * 1000));
    creaseLine.setAttribute("x2", String((line.B.x / w) * 1000));
    creaseLine.setAttribute("y2", String((line.B.y / h) * 1000));
  }

  function splitToPaperText(text) {
    return text.replace(/\t/g, "  ");
  }

  function buildNote(seedStr) {
    const h = xmur3(seedStr);
    const seed = h();
    const rng = mulberry32(seed);

    const grid = makeGridLines(rng);
    const hidden = makeHiddenMessage(rng);

    front.textContent = splitToPaperText(grid);
    back.textContent = splitToPaperText(grid);
    foldInner.textContent = splitToPaperText(grid);

    paper.dataset.hidden = hidden;
    foundEl.textContent = "Nothing yet. Fold the corner into the page.";
    metaEl.innerHTML = "";
    sub.textContent = chance(rng, 0.5)
      ? "Drag the corner. Leave a crease. Read what shows up."
      : "Fold it. Let the paper decide what you get.";

    return { seedStr, seed, hidden };
  }

  let note = buildNote("boot");
  let dragging = false;
  let downAt = null;
  let lastFold = { clip: "polygon(100% 100%, 100% 100%, 100% 100%)", m: 0, line: null };

  function rectSize() {
    const r = paper.getBoundingClientRect();
    return { w: r.width, h: r.height, left: r.left, top: r.top };
  }

  function localPoint(ev, size) {
    const x = (ev.clientX - size.left);
    const y = (ev.clientY - size.top);
    return { x: clamp(x, 0, size.w), y: clamp(y, 0, size.h) };
  }

  function applyFold(P) {
    const size = rectSize();
    const poly = polygonForCornerFold(P, size.w, size.h);
    lastFold = poly;

    fold.style.clipPath = poly.clip;
    foldInner.style.clipPath = poly.clip;
    setCreaseSvgLine(poly.line, size.w, size.h);

    const t = clamp(poly.m, 0, 1);
    const shade = lerp(0.18, 0.36, t);
    foldInner.style.background = `
      linear-gradient(135deg, rgba(0,0,0,${shade}), rgba(0,0,0,0) 38%),
      radial-gradient(620px 420px at 78% 70%, rgba(255,255,255,${lerp(0.10, 0.18, t)}), transparent 62%),
      linear-gradient(90deg, rgba(255,255,255,${lerp(0.06, 0.12, t)}), rgba(255,255,255,.03))
    `;

    const reveal = clamp((t - 0.20) / 0.65, 0, 1);
    const hidden = paper.dataset.hidden || "";
    const whisper = reveal > 0.05
      ? hidden
      : "Nothing yet. Fold the corner into the page.";

    foundEl.textContent = whisper;
    metaEl.innerHTML = `
      <span class="pill">seed ${note.seedStr}</span>
      <span class="pill">${prettyFoldLine(t)}</span>
      <span class="pill">${nowStamp()}</span>
    `;

    if (!supportsClipPathPolygon) {
      foundEl.textContent = hidden;
    }
  }

  function resetFold() {
    fold.style.clipPath = "polygon(100% 100%, 100% 100%, 100% 100%)";
    foldInner.style.clipPath = "polygon(100% 100%, 100% 100%, 100% 100%)";
    setCreaseSvgLine(null, 1, 1);
    foundEl.textContent = "Nothing yet. Fold the corner into the page.";
    metaEl.innerHTML = `<span class="pill">seed ${note.seedStr}</span>`;
    lastFold = { clip: "polygon(100% 100%, 100% 100%, 100% 100%)", m: 0, line: null };
  }

  function commitCrease() {
    const t = clamp(lastFold.m, 0, 1);
    if (t < 0.28) return;
    const line = paper.dataset.hidden || "";

    const list = loadCreases();
    list.push({ at: nowStamp(), line, m: t });
    saveCreases(list);
    renderCreases(list);
  }

  function newSeed() {
    const base = Date.now().toString(36).slice(-5);
    const extra = Math.floor(Math.random() * 36 ** 3).toString(36).padStart(3, "0");
    note = buildNote(`${base}-${extra}`);
    resetFold();
  }

  function onDown(ev) {
    dragging = true;
    downAt = { x: ev.clientX, y: ev.clientY };
    corner.setPointerCapture(ev.pointerId);
    corner.style.transform = "translateY(1px)";
    applyFold(localPoint(ev, rectSize()));
  }

  function onMove(ev) {
    if (!dragging) return;
    applyFold(localPoint(ev, rectSize()));
  }

  function onUp(ev) {
    if (!dragging) return;
    dragging = false;
    corner.releasePointerCapture(ev.pointerId);
    corner.style.transform = "";

    const dx = ev.clientX - (downAt?.x ?? ev.clientX);
    const dy = ev.clientY - (downAt?.y ?? ev.clientY);
    const moved = Math.hypot(dx, dy);
    if (moved > 2) commitCrease();
    downAt = null;
  }

  function resetCreases() {
    localStorage.removeItem(STORE_KEY);
    renderCreases([]);
  }

  function wire() {
    const ro = new ResizeObserver(() => {
      if (dragging) return;
      resetFold();
    });
    ro.observe(paper);

    corner.addEventListener("pointerdown", onDown);
    corner.addEventListener("pointermove", onMove);
    corner.addEventListener("pointerup", onUp);
    corner.addEventListener("pointercancel", onUp);
    window.addEventListener("pointerup", onUp);

    newNoteBtn.addEventListener("click", newSeed);
    resetCreasesBtn.addEventListener("click", resetCreases);

    window.addEventListener("keydown", (ev) => {
      if (ev.key === "n" || ev.key === "N") newSeed();
      if (ev.key === "r" || ev.key === "R") resetFold();
    });

    const list = loadCreases();
    renderCreases(list);
    resetFold();
  }

  wire();
})();
