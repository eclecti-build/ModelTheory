(() => {
  "use strict";

  const STORAGE_KEY = "f0p-4u6_worlds-and-boxes_v1";

  /** @typedef {{id:number,x:number,y:number,props:{p:boolean,q:boolean,r:boolean},out:number[]}} World */

  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("canvas"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));

  const els = {
    formulaSelect: /** @type {HTMLSelectElement} */ (document.getElementById("formulaSelect")),
    formulaPretty: document.getElementById("formulaPretty"),
    btnSave: document.getElementById("btnSave"),
    btnLoad: document.getElementById("btnLoad"),
    btnReset: document.getElementById("btnReset"),
    toast: document.getElementById("toast"),
    selectedId: document.getElementById("selectedId"),
    selectedSat: document.getElementById("selectedSat"),
    propP: /** @type {HTMLInputElement} */ (document.getElementById("propP")),
    propQ: /** @type {HTMLInputElement} */ (document.getElementById("propQ")),
    propR: /** @type {HTMLInputElement} */ (document.getElementById("propR")),
    statWorlds: document.getElementById("statWorlds"),
    statEdges: document.getElementById("statEdges"),
    statSat: document.getElementById("statSat"),
    toolButtons: Array.from(document.querySelectorAll("[data-tool]")),
  };

  /** @type {World[]} */
  let worlds = [];
  let nextId = 1;
  /** @type {number|null} */
  let selectedId = null;
  /** @type {"select"|"add"|"connect"|"delete"} */
  let tool = "select";
  /** @type {number|null} */
  let connectFrom = null;

  let drag = {
    active: false,
    worldId: /** @type {number|null} */ (null),
    offsetX: 0,
    offsetY: 0,
  };

  const formulas = [
    {
      id: "p",
      name: "p",
      pretty: "p",
      ast: { t: "var", n: "p" },
    },
    {
      id: "box_p",
      name: "□p",
      pretty: "□p",
      ast: { t: "box", a: { t: "var", n: "p" } },
    },
    {
      id: "dia_q",
      name: "◇q",
      pretty: "◇q",
      ast: { t: "dia", a: { t: "var", n: "q" } },
    },
    {
      id: "p_and_dia_q",
      name: "p ∧ ◇q",
      pretty: "p ∧ ◇q",
      ast: { t: "and", a: { t: "var", n: "p" }, b: { t: "dia", a: { t: "var", n: "q" } } },
    },
    {
      id: "box_imp",
      name: "□(p → ◇q)",
      pretty: "□(p → ◇q)",
      ast: { t: "box", a: { t: "imp", a: { t: "var", n: "p" }, b: { t: "dia", a: { t: "var", n: "q" } } } },
    },
    {
      id: "box_dia_r",
      name: "□◇r",
      pretty: "□◇r",
      ast: { t: "box", a: { t: "dia", a: { t: "var", n: "r" } } },
    },
    {
      id: "fixpoint_vibe",
      name: "◇□p ∧ ¬p",
      pretty: "◇□p ∧ ¬p",
      ast: {
        t: "and",
        a: { t: "dia", a: { t: "box", a: { t: "var", n: "p" } } },
        b: { t: "not", a: { t: "var", n: "p" } },
      },
    },
  ];

  let activeFormula = formulas[0];
  /** @type {Map<number, boolean>} */
  let sat = new Map();

  function toast(msg) {
    if (!els.toast) return;
    els.toast.textContent = msg;
    els.toast.classList.add("isOn");
    window.clearTimeout(toast._t);
    toast._t = window.setTimeout(() => els.toast.classList.remove("isOn"), 1300);
  }
  toast._t = 0;

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function toCanvasPoint(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    return { x, y };
  }

  function findWorld(id) {
    return worlds.find((w) => w.id === id) || null;
  }

  function worldAt(x, y) {
    const r = 18;
    for (let i = worlds.length - 1; i >= 0; i--) {
      const w = worlds[i];
      const dx = x - w.x;
      const dy = y - w.y;
      if (dx * dx + dy * dy <= r * r) return w;
    }
    return null;
  }

  function ensureUniqueOut(w) {
    const seen = new Set();
    w.out = w.out.filter((id) => {
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }

  function addWorld(x, y) {
    const w = /** @type {World} */ ({
      id: nextId++,
      x,
      y,
      props: { p: false, q: false, r: false },
      out: [],
    });
    worlds.push(w);
    selectWorld(w.id);
    recalc();
  }

  function deleteWorld(id) {
    const idx = worlds.findIndex((w) => w.id === id);
    if (idx === -1) return;
    worlds.splice(idx, 1);
    for (const w of worlds) {
      w.out = w.out.filter((t) => t !== id);
    }
    if (selectedId === id) selectedId = null;
    if (connectFrom === id) connectFrom = null;
    recalc();
  }

  function toggleEdge(fromId, toId) {
    if (fromId === toId) return;
    const from = findWorld(fromId);
    if (!from) return;
    const has = from.out.includes(toId);
    if (has) from.out = from.out.filter((x) => x !== toId);
    else from.out.push(toId);
    ensureUniqueOut(from);
    recalc();
  }

  function selectWorld(id) {
    selectedId = id;
    syncSelectedUI();
    draw();
  }

  function setTool(next) {
    tool = next;
    connectFrom = null;
    for (const b of els.toolButtons) {
      const on = b.getAttribute("data-tool") === tool;
      b.setAttribute("aria-pressed", on ? "true" : "false");
    }
    const msg =
      tool === "select"
        ? "Select tool"
        : tool === "add"
          ? "Add tool: click canvas"
          : tool === "connect"
            ? "Connect tool: start then end"
            : "Delete tool: click a world";
    toast(msg);
    draw();
  }

  function formulaToText(ast) {
    switch (ast.t) {
      case "var":
        return ast.n;
      case "not":
        return "¬" + parenIfNeeded(ast.a, "not");
      case "and":
        return `${parenIfNeeded(ast.a, "and")} ∧ ${parenIfNeeded(ast.b, "and")}`;
      case "or":
        return `${parenIfNeeded(ast.a, "or")} ∨ ${parenIfNeeded(ast.b, "or")}`;
      case "imp":
        return `${parenIfNeeded(ast.a, "imp")} → ${parenIfNeeded(ast.b, "imp")}`;
      case "box":
        return "□" + parenIfNeeded(ast.a, "box");
      case "dia":
        return "◇" + parenIfNeeded(ast.a, "dia");
      default:
        return "?";
    }
  }

  function precedence(t) {
    if (t === "var") return 6;
    if (t === "box" || t === "dia" || t === "not") return 5;
    if (t === "and") return 4;
    if (t === "or") return 3;
    if (t === "imp") return 2;
    return 1;
  }

  function parenIfNeeded(ast, parentT) {
    const s = formulaToText(ast);
    if (precedence(ast.t) < precedence(parentT)) return `(${s})`;
    return s;
  }

  function evalFormula(ast, worldId, memo) {
    const key = worldId + "|" + activeFormula.id + "|" + hashAst(ast);
    if (memo.has(key)) return memo.get(key);
    const w = findWorld(worldId);
    if (!w) return false;
    let v = false;
    switch (ast.t) {
      case "var":
        v = !!w.props[ast.n];
        break;
      case "not":
        v = !evalFormula(ast.a, worldId, memo);
        break;
      case "and":
        v = evalFormula(ast.a, worldId, memo) && evalFormula(ast.b, worldId, memo);
        break;
      case "or":
        v = evalFormula(ast.a, worldId, memo) || evalFormula(ast.b, worldId, memo);
        break;
      case "imp":
        v = !evalFormula(ast.a, worldId, memo) || evalFormula(ast.b, worldId, memo);
        break;
      case "box": {
        v = true;
        for (const t of w.out) {
          if (!evalFormula(ast.a, t, memo)) {
            v = false;
            break;
          }
        }
        break;
      }
      case "dia": {
        v = false;
        for (const t of w.out) {
          if (evalFormula(ast.a, t, memo)) {
            v = true;
            break;
          }
        }
        break;
      }
      default:
        v = false;
    }
    memo.set(key, v);
    return v;
  }

  function hashAst(ast) {
    // Small stable hash string, enough for memo keys
    switch (ast.t) {
      case "var":
        return "v:" + ast.n;
      case "not":
        return "n(" + hashAst(ast.a) + ")";
      case "and":
        return "a(" + hashAst(ast.a) + "," + hashAst(ast.b) + ")";
      case "or":
        return "o(" + hashAst(ast.a) + "," + hashAst(ast.b) + ")";
      case "imp":
        return "i(" + hashAst(ast.a) + "," + hashAst(ast.b) + ")";
      case "box":
        return "b(" + hashAst(ast.a) + ")";
      case "dia":
        return "d(" + hashAst(ast.a) + ")";
      default:
        return "?";
    }
  }

  function recalc() {
    const memo = new Map();
    sat = new Map();
    for (const w of worlds) {
      sat.set(w.id, evalFormula(activeFormula.ast, w.id, memo));
    }
    syncSelectedUI();
    syncStats();
    draw();
  }

  function syncSelectedUI() {
    const w = selectedId == null ? null : findWorld(selectedId);
    if (!w) {
      els.selectedId.textContent = "none";
      els.selectedSat.textContent = "n/a";
      els.propP.checked = false;
      els.propQ.checked = false;
      els.propR.checked = false;
      els.propP.disabled = true;
      els.propQ.disabled = true;
      els.propR.disabled = true;
      return;
    }
    els.selectedId.textContent = String(w.id);
    els.selectedSat.textContent = sat.get(w.id) ? "yes" : "no";
    els.propP.disabled = false;
    els.propQ.disabled = false;
    els.propR.disabled = false;
    els.propP.checked = !!w.props.p;
    els.propQ.checked = !!w.props.q;
    els.propR.checked = !!w.props.r;
  }

  function syncStats() {
    let edges = 0;
    let satCount = 0;
    for (const w of worlds) {
      edges += w.out.length;
      if (sat.get(w.id)) satCount += 1;
    }
    els.statWorlds.textContent = String(worlds.length);
    els.statEdges.textContent = String(edges);
    els.statSat.textContent = String(satCount);
  }

  function drawGrid(w, h) {
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,.08)";
    const step = 28;
    const ox = 0.5;
    const oy = 0.5;
    for (let x = 0; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + ox, 0);
      ctx.lineTo(x + ox, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y + oy);
      ctx.lineTo(w, y + oy);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawArrow(x1, y1, x2, y2, color, width, alpha) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;

    const ux = dx / len;
    const uy = dy / len;
    const pad = 20;
    const sx = x1 + ux * pad;
    const sy = y1 + uy * pad;
    const ex = x2 - ux * pad;
    const ey = y2 - uy * pad;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const head = 9;
    const angle = Math.atan2(uy, ux);
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - head * Math.cos(angle - Math.PI / 7), ey - head * Math.sin(angle - Math.PI / 7));
    ctx.lineTo(ex - head * Math.cos(angle + Math.PI / 7), ey - head * Math.sin(angle + Math.PI / 7));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function draw() {
    resizeCanvas();
    const w = canvas.getBoundingClientRect().width;
    const h = canvas.getBoundingClientRect().height;
    ctx.clearRect(0, 0, w, h);

    drawGrid(w, h);

    // Edges first
    for (const from of worlds) {
      for (const toId of from.out) {
        const to = findWorld(toId);
        if (!to) continue;
        const onPath = tool === "connect" && connectFrom === from.id;
        const color = onPath ? "rgba(124,92,255,.95)" : "rgba(255,255,255,.28)";
        const width = onPath ? 2.2 : 1.6;
        const alpha = onPath ? 0.95 : 0.85;
        drawArrow(from.x, from.y, to.x, to.y, color, width, alpha);
      }
    }

    // Worlds
    for (const world of worlds) {
      const isSelected = world.id === selectedId;
      const isSat = !!sat.get(world.id);
      const r = 18;

      const fill = isSat ? "rgba(37,208,171,.22)" : "rgba(255,255,255,.07)";
      const stroke = isSelected ? "rgba(124,92,255,.95)" : "rgba(255,255,255,.22)";
      const glow = isSat ? "rgba(37,208,171,.30)" : "rgba(124,92,255,.00)";

      ctx.save();
      ctx.shadowColor = glow;
      ctx.shadowBlur = isSat ? 18 : 0;
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = isSelected ? 2.6 : 1.6;

      ctx.beginPath();
      ctx.arc(world.x, world.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const label = String(world.id);
      const props = `${world.props.p ? "p" : ""}${world.props.q ? "q" : ""}${world.props.r ? "r" : ""}`;

      ctx.save();
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,255,255,.88)";
      ctx.fillText(label, world.x, world.y - 1);
      if (props) {
        ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
        ctx.fillStyle = "rgba(255,255,255,.60)";
        ctx.fillText(props, world.x, world.y + 15);
      }
      ctx.restore();
    }

    if (tool === "connect" && connectFrom != null) {
      const a = findWorld(connectFrom);
      if (a) {
        ctx.save();
        ctx.fillStyle = "rgba(124,92,255,.10)";
        ctx.strokeStyle = "rgba(124,92,255,.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(a.x, a.y, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function safeSnapshot() {
    // Keep it minimal and stable.
    return {
      v: 1,
      nextId,
      selectedId,
      tool,
      formulaId: activeFormula.id,
      worlds: worlds.map((w) => ({
        id: w.id,
        x: w.x,
        y: w.y,
        props: { ...w.props },
        out: [...w.out],
      })),
    };
  }

  function loadSnapshot(obj) {
    if (!obj || typeof obj !== "object") return false;
    if (!Array.isArray(obj.worlds)) return false;
    const next = [];
    for (const raw of obj.worlds) {
      if (!raw || typeof raw !== "object") continue;
      if (typeof raw.id !== "number") continue;
      if (typeof raw.x !== "number" || typeof raw.y !== "number") continue;
      const props = raw.props || {};
      const out = Array.isArray(raw.out) ? raw.out.filter((n) => typeof n === "number") : [];
      next.push({
        id: raw.id,
        x: raw.x,
        y: raw.y,
        props: { p: !!props.p, q: !!props.q, r: !!props.r },
        out,
      });
    }
    worlds = next;
    nextId = typeof obj.nextId === "number" ? obj.nextId : Math.max(1, ...worlds.map((w) => w.id + 1));
    selectedId = typeof obj.selectedId === "number" ? obj.selectedId : null;
    tool = obj.tool === "add" || obj.tool === "connect" || obj.tool === "delete" ? obj.tool : "select";

    for (const w of worlds) {
      // Remove edges to missing nodes
      const set = new Set(worlds.map((x) => x.id));
      w.out = w.out.filter((t) => set.has(t) && t !== w.id);
      ensureUniqueOut(w);
    }

    const f = formulas.find((x) => x.id === obj.formulaId);
    activeFormula = f || formulas[0];

    setTool(tool);
    if (selectedId != null && !findWorld(selectedId)) selectedId = null;
    recalc();
    return true;
  }

  function onPointerDown(ev) {
    canvas.setPointerCapture?.(ev.pointerId);
    const p = toCanvasPoint(ev);
    const w = worldAt(p.x, p.y);

    if (tool === "add") {
      addWorld(clamp(p.x, 24, canvas.getBoundingClientRect().width - 24), clamp(p.y, 24, canvas.getBoundingClientRect().height - 24));
      toast("World added");
      return;
    }

    if (!w) {
      if (tool === "connect") {
        connectFrom = null;
        toast("Pick a start world");
        draw();
      }
      selectedId = null;
      syncSelectedUI();
      draw();
      return;
    }

    if (tool === "delete") {
      deleteWorld(w.id);
      toast("World deleted");
      return;
    }

    if (tool === "connect") {
      if (connectFrom == null) {
        connectFrom = w.id;
        toast("Now pick an end world");
        draw();
      } else {
        toggleEdge(connectFrom, w.id);
        toast("Edge toggled");
      }
      return;
    }

    // select tool
    selectWorld(w.id);
    drag.active = true;
    drag.worldId = w.id;
    drag.offsetX = p.x - w.x;
    drag.offsetY = p.y - w.y;
  }

  function onPointerMove(ev) {
    if (!drag.active || drag.worldId == null) return;
    const w = findWorld(drag.worldId);
    if (!w) return;
    const p = toCanvasPoint(ev);
    const rect = canvas.getBoundingClientRect();
    w.x = clamp(p.x - drag.offsetX, 24, rect.width - 24);
    w.y = clamp(p.y - drag.offsetY, 24, rect.height - 24);
    draw();
  }

  function onPointerUp(ev) {
    if (drag.active) {
      drag.active = false;
      drag.worldId = null;
      recalc();
    }
  }

  function wireUI() {
    // Tools
    for (const b of els.toolButtons) {
      b.addEventListener("click", () => setTool(/** @type {any} */ (b.getAttribute("data-tool"))));
    }

    // Formula select
    for (const f of formulas) {
      const opt = document.createElement("option");
      opt.value = f.id;
      opt.textContent = f.name;
      els.formulaSelect.appendChild(opt);
    }
    els.formulaSelect.addEventListener("change", () => {
      const f = formulas.find((x) => x.id === els.formulaSelect.value) || formulas[0];
      activeFormula = f;
      if (els.formulaPretty) els.formulaPretty.textContent = formulaToText(activeFormula.ast);
      recalc();
      toast("Formula changed");
    });

    // Selected props
    function setProp(k, v) {
      const w = selectedId == null ? null : findWorld(selectedId);
      if (!w) return;
      w.props[k] = v;
      recalc();
    }
    els.propP.addEventListener("change", () => setProp("p", els.propP.checked));
    els.propQ.addEventListener("change", () => setProp("q", els.propQ.checked));
    els.propR.addEventListener("change", () => setProp("r", els.propR.checked));

    // Save/load/reset
    els.btnSave.addEventListener("click", () => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(safeSnapshot()));
        toast("Saved");
      } catch {
        toast("Save failed");
      }
    });

    els.btnLoad.addEventListener("click", () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return toast("No save found");
        const ok = loadSnapshot(JSON.parse(raw));
        toast(ok ? "Loaded" : "Load failed");
      } catch {
        toast("Load failed");
      }
    });

    els.btnReset.addEventListener("click", () => {
      worlds = [];
      nextId = 1;
      selectedId = null;
      connectFrom = null;
      recalc();
      toast("Reset");
    });

    // Canvas
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);

    // Resize
    const ro = new ResizeObserver(() => draw());
    ro.observe(canvas);

    // Keyboard helpers
    window.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        connectFrom = null;
        drag.active = false;
        drag.worldId = null;
        toast("Cleared");
        draw();
      }
      if (ev.key === "Delete" || ev.key === "Backspace") {
        if (selectedId != null) {
          deleteWorld(selectedId);
          toast("World deleted");
        }
      }
    });
  }

  function seedIfEmpty() {
    if (worlds.length) return;
    const rect = canvas.getBoundingClientRect();
    const cx = rect.width * 0.52;
    const cy = rect.height * 0.52;
    const s = Math.min(rect.width, rect.height) * 0.22;

    addWorld(cx - s, cy - s * 0.6);
    addWorld(cx + s, cy - s * 0.2);
    addWorld(cx + s * 0.4, cy + s);
    addWorld(cx - s * 0.7, cy + s * 0.9);

    const ids = worlds.map((w) => w.id);
    if (ids.length >= 4) {
      toggleEdge(ids[0], ids[1]);
      toggleEdge(ids[1], ids[2]);
      toggleEdge(ids[0], ids[3]);
      toggleEdge(ids[3], ids[2]);
      toggleEdge(ids[2], ids[2]); // ignored
    }

    const a = findWorld(ids[0]);
    const b = findWorld(ids[1]);
    const c = findWorld(ids[2]);
    if (a) a.props.p = true;
    if (b) b.props.q = true;
    if (c) c.props.r = true;
    selectedId = ids[0] || null;
    recalc();
  }

  function init() {
    wireUI();
    setTool("select");
    els.formulaSelect.value = activeFormula.id;
    if (els.formulaPretty) els.formulaPretty.textContent = formulaToText(activeFormula.ast);

    // Try to load existing save silently
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) loadSnapshot(JSON.parse(raw));
    } catch {
      // ignore
    }

    // If still empty, seed a small example
    seedIfEmpty();
    recalc();
    toast("Click Add to place worlds");
  }

  init();
})();
