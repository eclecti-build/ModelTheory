(() => {
  const STORAGE_KEY = "gd2-igo:model-garden:v2";
  const DOMAIN_N = 7;
  const FEED_KEEP = 18;

  const $ = (sel) => document.querySelector(sel);
  const svg = $("#viz");
  const edgesG = $("#edges");
  const nodesG = $("#nodes");
  const uiG = $("#ui");
  const statusEl = $("#status");
  const feedEl = $("#feed");
  const barFill = $("#barFill");
  const barText = $("#barText");

  const newBtn = $("#newBtn");
  const wipeBtn = $("#wipeBtn");
  const pauseBtn = $("#pauseBtn");

  const prefersReduced =
    typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const clamp01 = (x) => Math.max(0, Math.min(1, x));

  function safeParse(s, fallbackValue) {
    try {
      return JSON.parse(s);
    } catch {
      return fallbackValue;
    }
  }

  function mkEmptyState() {
    const P = Array.from({ length: DOMAIN_N }, () => false);
    const Q = Array.from({ length: DOMAIN_N }, () => false);
    const R = Array.from({ length: DOMAIN_N }, () => Array.from({ length: DOMAIN_N }, () => false));
    return { P, Q, R };
  }

  function randomizeState() {
    const st = mkEmptyState();
    for (let i = 0; i < DOMAIN_N; i++) {
      st.P[i] = Math.random() < 0.38;
      st.Q[i] = Math.random() < 0.28;
    }
    for (let i = 0; i < DOMAIN_N; i++) {
      for (let j = 0; j < DOMAIN_N; j++) {
        if (i === j) st.R[i][j] = Math.random() < 0.08;
        else st.R[i][j] = Math.random() < 0.12;
      }
    }
    return st;
  }

  function loadState() {
    const raw = localStorage.getItem(STORAGE_KEY);
    const st = raw ? safeParse(raw, null) : null;
    if (!st || !st.P || !st.Q || !st.R) return null;
    if (st.P.length !== DOMAIN_N || st.Q.length !== DOMAIN_N || st.R.length !== DOMAIN_N) return null;
    return st;
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }

  let state = loadState() || randomizeState();

  const points = [];
  const CENTER = { x: 500, y: 350 };
  const RAD = 250;

  function buildLayout() {
    points.length = 0;
    for (let i = 0; i < DOMAIN_N; i++) {
      const a = (-Math.PI / 2) + (i * (Math.PI * 2)) / DOMAIN_N;
      const r = RAD * (0.95 + 0.06 * Math.sin(i * 2.1));
      points.push({
        i,
        x: CENTER.x + Math.cos(a) * r,
        y: CENTER.y + Math.sin(a) * r,
      });
    }
  }

  function svgEl(name) {
    return document.createElementNS("http://www.w3.org/2000/svg", name);
  }

  function setAttrs(el, attrs) {
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  }

  let selected = null;
  let paused = false;
  let feedTimer = 0;

  const feed = [];
  let feedId = 1;

  function quantifiers() {
    const U = Array.from({ length: DOMAIN_N }, (_, i) => i);
    const forall = (fn) => {
      for (const x of U) if (!fn(x)) return false;
      return true;
    };
    const exists = (fn) => {
      for (const x of U) if (fn(x)) return true;
      return false;
    };
    return { U, forall, exists };
  }

  function pretty(s) {
    return s
      .replaceAll("forall", "∀")
      .replaceAll("exists", "∃")
      .replaceAll("->", "→")
      .replaceAll("/\\", "∧")
      .replaceAll("\\/", "∨")
      .replaceAll("~", "¬");
  }

  function sentenceTemplates() {
    return [
      {
        id: "totalRout",
        txt: "forall x exists y R(x,y)",
        eval: (st) => {
          const { forall, exists } = quantifiers();
          return forall((x) => exists((y) => st.R[x][y]));
        },
      },
      {
        id: "totalRin",
        txt: "forall y exists x R(x,y)",
        eval: (st) => {
          const { forall, exists } = quantifiers();
          return forall((y) => exists((x) => st.R[x][y]));
        },
      },
      {
        id: "lonelyP",
        txt: "exists x (P(x) /\\ forall y ~R(y,x))",
        eval: (st) => {
          const { exists, forall } = quantifiers();
          return exists((x) => st.P[x] && forall((y) => !st.R[y][x]));
        },
      },
      {
        id: "pLeadsToQ",
        txt: "forall x (P(x) -> exists y (R(x,y) /\\ Q(y)))",
        eval: (st) => {
          const { forall, exists } = quantifiers();
          return forall((x) => !st.P[x] || exists((y) => st.R[x][y] && st.Q[y]));
        },
      },
      {
        id: "pqDisjoint",
        txt: "forall x ~(P(x) /\\ Q(x))",
        eval: (st) => {
          const { forall } = quantifiers();
          return forall((x) => !(st.P[x] && st.Q[x]));
        },
      },
      {
        id: "pqOverlap",
        txt: "exists x (P(x) /\\ Q(x))",
        eval: (st) => {
          const { exists } = quantifiers();
          return exists((x) => st.P[x] && st.Q[x]);
        },
      },
      {
        id: "twoCycle",
        txt: "exists x exists y (x!=y /\\ R(x,y) /\\ R(y,x))",
        eval: (st) => {
          const { exists } = quantifiers();
          return exists((x) =>
            exists((y) => x !== y && st.R[x][y] && st.R[y][x])
          );
        },
      },
      {
        id: "antisymm",
        txt: "forall x forall y ((R(x,y) /\\ R(y,x)) -> x=y)",
        eval: (st) => {
          const { forall } = quantifiers();
          return forall((x) =>
            forall((y) => {
              if (!(st.R[x][y] && st.R[y][x])) return true;
              return x === y;
            })
          );
        },
      },
      {
        id: "Rtrans",
        txt: "forall x forall y forall z ((R(x,y) /\\ R(y,z)) -> R(x,z))",
        eval: (st) => {
          const { forall } = quantifiers();
          return forall((x) =>
            forall((y) =>
              forall((z) => !(st.R[x][y] && st.R[y][z]) || st.R[x][z])
            )
          );
        },
      },
      {
        id: "Qfixed",
        txt: "exists x forall y (Q(y) -> y=x)",
        eval: (st) => {
          const { exists, forall } = quantifiers();
          return exists((x) => forall((y) => !st.Q[y] || y === x));
        },
      },
      {
        id: "Pmany",
        txt: "exists x exists y (x!=y /\\ P(x) /\\ P(y))",
        eval: (st) => {
          const { exists } = quantifiers();
          return exists((x) => exists((y) => x !== y && st.P[x] && st.P[y]));
        },
      },
      {
        id: "RhasLoop",
        txt: "exists x R(x,x)",
        eval: (st) => {
          const { exists } = quantifiers();
          return exists((x) => st.R[x][x]);
        },
      },
    ];
  }

  const templates = sentenceTemplates();

  function addSentence() {
    const tpl = templates[Math.floor(Math.random() * templates.length)];
    const s = {
      id: feedId++,
      tplId: tpl.id,
      txt: tpl.txt,
      born: Date.now(),
    };
    feed.unshift(s);
    while (feed.length > FEED_KEEP) feed.pop();
  }

  function truthForSentence(st, s) {
    const tpl = templates.find((t) => t.id === s.tplId);
    if (!tpl) return false;
    return !!tpl.eval(st);
  }

  function renderFeed() {
    const truths = feed.map((s) => truthForSentence(state, s));
    const tCount = truths.filter(Boolean).length;
    const pct = truths.length ? Math.round((tCount / truths.length) * 100) : 0;
    barFill.style.width = `${pct}%`;
    barText.textContent = `${pct}%`;

    feedEl.innerHTML = "";
    for (let idx = 0; idx < feed.length; idx++) {
      const s = feed[idx];
      const ok = truths[idx];
      const line = document.createElement("div");
      line.className = `line ${ok ? "true" : "false"}`;
      const txt = document.createElement("div");
      txt.className = "txt";
      txt.textContent = pretty(s.txt);
      const meta = document.createElement("div");
      meta.className = "meta";
      const left = document.createElement("div");
      left.className = "tag";
      const dot = document.createElement("span");
      dot.className = `dot ${ok ? "t" : "f"}`;
      left.appendChild(dot);
      left.appendChild(document.createTextNode(ok ? "true" : "false"));
      const right = document.createElement("div");
      right.textContent = `#${s.id}`;
      meta.appendChild(left);
      meta.appendChild(right);
      line.appendChild(txt);
      line.appendChild(meta);
      feedEl.appendChild(line);
    }
  }

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function draw() {
    edgesG.innerHTML = "";
    nodesG.innerHTML = "";
    uiG.innerHTML = "";

    const bg = svgEl("rect");
    setAttrs(bg, { x: 0, y: 0, width: 1000, height: 700, fill: "transparent" });
    uiG.appendChild(bg);

    const halo = svgEl("circle");
    setAttrs(halo, {
      cx: CENTER.x,
      cy: CENTER.y,
      r: RAD * 1.05,
      fill: "none",
      stroke: "rgba(255,255,255,0.07)",
      "stroke-width": 2,
    });
    edgesG.appendChild(halo);

    for (let i = 0; i < DOMAIN_N; i++) {
      for (let j = 0; j < DOMAIN_N; j++) {
        if (!state.R[i][j]) continue;
        const a = points[i];
        const b = points[j];

        const p = svgEl("path");
        let d = "";
        if (i === j) {
          const rr = 26;
          d = `M ${a.x + 8} ${a.y - 18} C ${a.x + rr} ${a.y - 56}, ${a.x - rr} ${a.y - 56}, ${a.x - 8} ${a.y - 18}`;
        } else {
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          const nx = -(b.y - a.y);
          const ny = b.x - a.x;
          const len = Math.max(1, Math.hypot(nx, ny));
          const bend = 42;
          const cx = mx + (nx / len) * bend;
          const cy = my + (ny / len) * bend;
          d = `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`;
        }

        const stroke = state.P[i] ? "rgba(120,180,255,0.68)" : "rgba(210,230,255,0.52)";
        setAttrs(p, {
          d,
          fill: "none",
          stroke,
          "stroke-width": 2.4,
          "stroke-linecap": "round",
          "marker-end": "url(#arrow)",
          opacity: 0.95,
        });
        edgesG.appendChild(p);
      }
    }

    for (const pt of points) {
      const i = pt.i;

      const g = svgEl("g");
      setAttrs(g, { "data-i": i, tabindex: 0, role: "button", "aria-label": `Node ${i + 1}` });

      const outer = svgEl("circle");
      setAttrs(outer, {
        cx: pt.x,
        cy: pt.y,
        r: selected === i ? 26 : 22,
        fill: "rgba(0,0,0,0.25)",
        stroke: selected === i ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.18)",
        "stroke-width": selected === i ? 2.4 : 2,
      });

      const pRing = svgEl("circle");
      setAttrs(pRing, {
        cx: pt.x,
        cy: pt.y,
        r: 18,
        fill: state.P[i] ? "rgba(120,180,255,0.18)" : "rgba(255,255,255,0.04)",
        stroke: state.P[i] ? "rgba(120,180,255,0.75)" : "rgba(255,255,255,0.12)",
        "stroke-width": 2,
      });

      const qCore = svgEl("circle");
      setAttrs(qCore, {
        cx: pt.x,
        cy: pt.y,
        r: state.Q[i] ? 9.8 : 7.2,
        fill: state.Q[i] ? "rgba(255,155,230,0.72)" : "rgba(255,255,255,0.10)",
        stroke: state.Q[i] ? "rgba(255,155,230,0.85)" : "rgba(255,255,255,0.12)",
        "stroke-width": 2,
        filter: state.Q[i] ? "url(#softGlow)" : "none",
      });

      const label = svgEl("text");
      setAttrs(label, {
        x: pt.x,
        y: pt.y + 40,
        "text-anchor": "middle",
        "font-size": 12,
        fill: "rgba(238,240,255,0.70)",
      });
      label.textContent = String(i + 1);

      g.appendChild(outer);
      g.appendChild(pRing);
      g.appendChild(qCore);
      nodesG.appendChild(g);
      nodesG.appendChild(label);
    }

    bg.addEventListener("pointerdown", () => {
      selected = null;
      setStatus("Selection cleared.");
      draw();
    });

    for (const g of nodesG.querySelectorAll("g[data-i]")) {
      const i = Number(g.getAttribute("data-i"));
      const activate = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();

        const shift = !!ev.shiftKey;
        if (selected === null) {
          if (shift) {
            state.Q[i] = !state.Q[i];
            setStatus(`Toggled Q(${i + 1}).`);
            saveState();
            draw();
            renderFeed();
            return;
          }
          state.P[i] = !state.P[i];
          selected = i;
          setStatus(`Toggled P(${i + 1}). Selected ${i + 1} for R.`);
          saveState();
          draw();
          renderFeed();
          return;
        }

        const a = selected;
        const b = i;
        state.R[a][b] = !state.R[a][b];
        selected = b;
        setStatus(`Toggled R(${a + 1},${b + 1}). Selected ${b + 1} for R.`);
        saveState();
        draw();
        renderFeed();
      };

      g.addEventListener("pointerdown", activate);
      g.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") activate(ev);
      });
    }
  }

  function setPaused(p) {
    paused = !!p;
    pauseBtn.textContent = paused ? "Feed paused" : "Feed running";
    pauseBtn.setAttribute("aria-pressed", paused ? "true" : "false");
  }

  function tick() {
    if (!paused) {
      addSentence();
      renderFeed();
      if (!prefersReduced && feedEl.firstChild) {
        feedEl.firstChild.animate(
          [{ transform: "translateY(-6px)", opacity: 0.0 }, { transform: "translateY(0px)", opacity: 1 }],
          { duration: 180, easing: "ease-out" }
        );
      }
    }
    feedTimer = window.setTimeout(tick, 2100);
  }

  function wipe() {
    state = mkEmptyState();
    selected = null;
    saveState();
    draw();
    renderFeed();
    setStatus("Wiped. A quiet universe.");
  }

  function newUniverse() {
    state = randomizeState();
    selected = null;
    saveState();
    draw();
    renderFeed();
    setStatus("New universe grown.");
  }

  function init() {
    buildLayout();
    setPaused(false);
    setStatus("Click a dot to begin.");

    if (feed.length === 0) {
      for (let i = 0; i < 6; i++) addSentence();
    }

    newBtn.addEventListener("click", newUniverse);
    wipeBtn.addEventListener("click", wipe);
    pauseBtn.addEventListener("click", () => setPaused(!paused));

    draw();
    renderFeed();
    feedTimer = window.setTimeout(tick, 900);
  }

  window.addEventListener("pageshow", init, { once: true });
  window.addEventListener("pagehide", () => window.clearTimeout(feedTimer));
})();

