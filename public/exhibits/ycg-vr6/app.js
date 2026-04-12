(() => {
  const canvas = document.getElementById("c");
  const statusEl = document.getElementById("status");
  const noteBodyEl = document.getElementById("noteBody");
  const noteEditorEl = document.getElementById("noteEditor");
  const saveNoteBtn = document.getElementById("saveNote");
  const deleteNoteBtn = document.getElementById("deleteNote");
  const clearBtn = document.getElementById("clear");
  const overlayEl = document.getElementById("overlay");
  const confirmClearBtn = document.getElementById("confirmClear");
  const cancelClearBtn = document.getElementById("cancelClear");

  if (!(canvas instanceof HTMLCanvasElement)) return;

  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const STORAGE_KEY = "ycg-vr6-night-notes-v1";

  const state = {
    w: 0,
    h: 0,
    t0: performance.now(),
    view: { x: 0, y: 0, vx: 0, vy: 0 },
    dragging: false,
    drag: { x: 0, y: 0, vx: 0, vy: 0 },
    stars: [],
    selectedId: null,
    pointer: { x: 0, y: 0, down: false },
    ui: { lastSelectedId: null },
  };

  function nowIsoShort() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
      d.getHours(),
    )}:${pad(d.getMinutes())}`;
  }

  function rand(seed) {
    let s = seed >>> 0;
    return () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(r.width));
    state.h = Math.max(1, Math.floor(r.height));
    canvas.width = Math.floor(state.w * DPR);
    canvas.height = Math.floor(state.h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function save() {
    try {
      const payload = {
        view: state.view,
        stars: state.stars.map((s) => ({
          id: s.id,
          x: s.x,
          y: s.y,
          hue: s.hue,
          born: s.born,
          text: s.text,
        })),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const payload = JSON.parse(raw);
      if (payload && Array.isArray(payload.stars)) {
        state.view.x = payload.view?.x || 0;
        state.view.y = payload.view?.y || 0;
        state.view.vx = 0;
        state.view.vy = 0;
        state.stars = payload.stars
          .filter((s) => typeof s?.x === "number" && typeof s?.y === "number" && typeof s?.id === "string")
          .map((s) => ({
            id: s.id,
            x: s.x,
            y: s.y,
            vx: 0,
            vy: 0,
            hue: typeof s.hue === "number" ? s.hue : 200,
            born: typeof s.born === "string" ? s.born : nowIsoShort(),
            text: typeof s.text === "string" ? s.text : "",
          }));
      }
    } catch {
      // ignore
    }
  }

  function worldFromScreen(px, py) {
    return { x: px + state.view.x, y: py + state.view.y };
  }

  function screenFromWorld(wx, wy) {
    return { x: wx - state.view.x, y: wy - state.view.y };
  }

  function pickStar(px, py) {
    const w = worldFromScreen(px, py);
    let best = null;
    let bestD2 = Infinity;
    for (const s of state.stars) {
      const dx = s.x - w.x;
      const dy = s.y - w.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = s;
      }
    }
    if (best && bestD2 < 18 * 18) return best;
    return null;
  }

  function addStar(px, py) {
    const w = worldFromScreen(px, py);
    const id = `${Date.now().toString(36)}-${Math.random().toString(16).slice(2)}`;
    const hue = 190 + Math.random() * 70;
    const born = nowIsoShort();
    const s = { id, x: w.x, y: w.y, vx: 0, vy: 0, hue, text: "", born };
    state.stars.push(s);
    state.selectedId = s.id;
    setSelectedText();
    save();
    focusEditorSoon();
  }

  function setSelectedText() {
    const s = state.stars.find((x) => x.id === state.selectedId) || null;
    if (!s) {
      noteBodyEl.textContent = "Nothing yet.";
      if (noteEditorEl instanceof HTMLTextAreaElement) {
        noteEditorEl.value = "";
        noteEditorEl.disabled = true;
      }
      if (saveNoteBtn instanceof HTMLButtonElement) saveNoteBtn.disabled = true;
      if (deleteNoteBtn instanceof HTMLButtonElement) deleteNoteBtn.disabled = true;
      return;
    }
    const line1 = s.text ? s.text : "(empty note)";
    noteBodyEl.textContent = `${line1}\n\n${s.born}`;
    if (noteEditorEl instanceof HTMLTextAreaElement) {
      if (state.ui.lastSelectedId !== s.id) noteEditorEl.value = s.text;
      noteEditorEl.disabled = false;
    }
    if (saveNoteBtn instanceof HTMLButtonElement) saveNoteBtn.disabled = false;
    if (deleteNoteBtn instanceof HTMLButtonElement) deleteNoteBtn.disabled = false;
    state.ui.lastSelectedId = s.id;
  }

  function clearAll() {
    state.stars = [];
    state.selectedId = null;
    state.ui.lastSelectedId = null;
    setSelectedText();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  function removeSelected() {
    if (!state.selectedId) return;
    const idx = state.stars.findIndex((s) => s.id === state.selectedId);
    if (idx >= 0) state.stars.splice(idx, 1);
    state.selectedId = state.stars.length ? state.stars[state.stars.length - 1].id : null;
    state.ui.lastSelectedId = null;
    setSelectedText();
    save();
  }

  function focusEditorSoon() {
    if (!(noteEditorEl instanceof HTMLTextAreaElement)) return;
    setTimeout(() => {
      try {
        noteEditorEl.focus();
        noteEditorEl.selectionStart = noteEditorEl.value.length;
        noteEditorEl.selectionEnd = noteEditorEl.value.length;
      } catch {
        // ignore
      }
    }, 0);
  }

  function showOverlay(show) {
    if (!(overlayEl instanceof HTMLElement)) return;
    overlayEl.hidden = !show;
  }

  function drawBackground(t) {
    ctx.fillStyle = "#060913";
    ctx.fillRect(0, 0, state.w, state.h);

    const g = ctx.createRadialGradient(
      state.w * 0.55,
      state.h * 0.3,
      20,
      state.w * 0.55,
      state.h * 0.3,
      Math.max(state.w, state.h) * 0.9,
    );
    g.addColorStop(0, "rgba(50, 110, 170, 0.18)");
    g.addColorStop(0.45, "rgba(20, 40, 70, 0.14)");
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, state.w, state.h);

    const pr = rand(1337);
    const count = Math.floor((state.w * state.h) / 24000);
    for (let i = 0; i < count; i++) {
      const x = pr() * state.w;
      const y = pr() * state.h;
      const a = 0.1 + pr() * 0.35;
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.fillRect(x, y, 1, 1);
    }

    const shimmer = (Math.sin(t * 0.0006) + 1) * 0.5;
    ctx.fillStyle = `rgba(154,215,255,${0.02 + shimmer * 0.02})`;
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function step(dt) {
    const drag = state.dragging ? 0.91 : 0.965;
    state.view.vx *= drag;
    state.view.vy *= drag;
    state.view.x += state.view.vx * dt;
    state.view.y += state.view.vy * dt;

    for (const s of state.stars) {
      s.vx *= 0.985;
      s.vy *= 0.985;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }

    for (let i = 0; i < state.stars.length; i++) {
      for (let j = i + 1; j < state.stars.length; j++) {
        const a = state.stars[i];
        const b = state.stars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1) continue;
        const d = Math.sqrt(d2);
        const strength = Math.min(18 / d2, 0.02);
        const fx = (dx / d) * strength;
        const fy = (dy / d) * strength;
        a.vx += fx * dt;
        a.vy += fy * dt;
        b.vx -= fx * dt;
        b.vy -= fy * dt;
      }
    }
  }

  function draw(t) {
    drawBackground(t);

    const selected = state.stars.find((x) => x.id === state.selectedId) || null;
    for (const s of state.stars) {
      const p = screenFromWorld(s.x, s.y);
      if (p.x < -40 || p.y < -40 || p.x > state.w + 40 || p.y > state.h + 40) continue;

      const isSel = selected && selected.id === s.id;
      const r = isSel ? 4.2 : 2.8;
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 18);
      glow.addColorStop(0, `hsla(${s.hue}, 90%, 75%, ${isSel ? 0.75 : 0.55})`);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `hsla(${s.hue}, 95%, 82%, ${isSel ? 0.98 : 0.85})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();

      if (isSel) {
        ctx.strokeStyle = "rgba(154,215,255,0.35)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (statusEl) {
      const count = state.stars.length;
      const cx = Math.round(state.view.x);
      const cy = Math.round(state.view.y);
      statusEl.textContent = `${count} note${count === 1 ? "" : "s"} • view (${cx}, ${cy})`;
    }
  }

  function tick(t) {
    const dt = Math.min(40, t - state.t0) / 16.6667;
    state.t0 = t;
    step(dt);
    draw(t);
    requestAnimationFrame(tick);
  }

  function onPointerDown(e) {
    state.pointer.down = true;
    const { clientX, clientY } = e;
    state.pointer.x = clientX;
    state.pointer.y = clientY;
    state.dragging = true;
    state.drag.x = clientX;
    state.drag.y = clientY;
    state.drag.vx = 0;
    state.drag.vy = 0;
    canvas.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e) {
    const { clientX, clientY } = e;
    if (!state.pointer.down) return;
    const dx = clientX - state.drag.x;
    const dy = clientY - state.drag.y;
    state.drag.x = clientX;
    state.drag.y = clientY;
    state.view.vx -= dx * 0.08;
    state.view.vy -= dy * 0.08;
    state.drag.vx = dx;
    state.drag.vy = dy;
  }

  function onPointerUp(e) {
    const { clientX, clientY } = e;
    const moved = Math.hypot(clientX - state.pointer.x, clientY - state.pointer.y);
    state.pointer.down = false;
    state.dragging = false;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (moved < 6) {
      const hit = pickStar(clientX, clientY);
      if (hit) {
        state.selectedId = hit.id;
        state.ui.lastSelectedId = null;
        setSelectedText();
        save();
        return;
      }
      addStar(clientX, clientY);
    }
  }

  function onKeyDown(e) {
    if (e.key.toLowerCase() === "r") {
      const ae = document.activeElement;
      if (ae && ae instanceof HTMLTextAreaElement) return;
      state.view.x = 0;
      state.view.y = 0;
      state.view.vx = 0;
      state.view.vy = 0;
      save();
    }
  }

  clearBtn?.addEventListener("click", () => {
    showOverlay(true);
  });

  confirmClearBtn?.addEventListener("click", () => {
    clearAll();
    showOverlay(false);
  });

  cancelClearBtn?.addEventListener("click", () => showOverlay(false));

  saveNoteBtn?.addEventListener("click", () => {
    if (!state.selectedId) return;
    const s = state.stars.find((x) => x.id === state.selectedId) || null;
    if (!s) return;
    if (noteEditorEl instanceof HTMLTextAreaElement) s.text = noteEditorEl.value.trim();
    setSelectedText();
    save();
  });

  deleteNoteBtn?.addEventListener("click", () => removeSelected());

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("resize", resize);

  load();
  resize();
  setSelectedText();
  requestAnimationFrame(tick);
})();
