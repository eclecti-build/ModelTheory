(() => {
  "use strict";

  const stage = document.querySelector(".stage");
  const ratioEl = document.getElementById("ratio");
  const moodEl = document.getElementById("mood");
  const pinsEl = document.getElementById("pins");
  const pinList = document.getElementById("pinList");
  const clearPinsBtn = document.getElementById("clearPins");
  const shuffleBtn = document.getElementById("shuffle");

  const edgeTop = document.getElementById("edgeTop");
  const edgeRight = document.getElementById("edgeRight");
  const edgeBottom = document.getElementById("edgeBottom");
  const edgeLeft = document.getElementById("edgeLeft");

  const storeKey = "wx4-h5s_v2_pins";

  const state = {
    x: 0.5,
    y: 0.5,
    vx: 0,
    vy: 0,
    w: 1,
    h: 1,
    t: performance.now(),
    seed: 0,
    mood: 0,
    pins: /** @type {{id:string, text:string, stamp:string}[]} */ ([]),
  };

  const notes = [
    { id: "n1", text: "If you keep close to the top, the day stays polite." },
    { id: "n2", text: "Wide rooms create rumors. Tall rooms create rules." },
    { id: "n3", text: "You can pin a sentence and it will pretend to be true." },
    { id: "n4", text: "The right edge is for decisions you did not make." },
    { id: "n5", text: "Slow hands find small doors." },
    { id: "n6", text: "This corner looks like a map until you trust it." },
    { id: "n7", text: "A square window is a truce. A thin window is a dare." },
    { id: "n8", text: "If you hover long enough, the margin starts talking back." },
    { id: "n9", text: "Nothing here is lost, it is only misfiled." },
    { id: "n10", text: "South is where the page admits it has a body." },
    { id: "n11", text: "West holds the sentences that refuse to be helpful." },
    { id: "n12", text: "A resize is a weather change, not a preference." },
    { id: "n13", text: "Your cursor leaves heat. The edges read it." },
    { id: "n14", text: "Some notes are shy. Some notes are nosy." },
    { id: "n15", text: "A pin is not a promise. It is a bookmark with teeth." },
    { id: "n16", text: "The middle is for breathing. The sides are for bargaining." },
  ];

  function clamp01(v){ return Math.min(1, Math.max(0, v)); }
  function lerp(a,b,t){ return a + (b - a) * t; }
  function fmt2(v){ return (Math.round(v * 100) / 100).toFixed(2); }

  function seeded(){
    // xorshift32
    let x = state.seed | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    state.seed = x | 0;
    return ((x >>> 0) / 4294967296);
  }

  function computeSeed(){
    const now = new Date();
    const minutes = now.getHours() * 60 + now.getMinutes();
    const bucket = Math.floor(minutes / 7);
    const w = Math.max(1, Math.floor(state.w));
    const h = Math.max(1, Math.floor(state.h));
    const a = (w * 73856093) ^ (h * 19349663) ^ (bucket * 83492791);
    let extra = 0;
    try{
      const u = new Uint32Array(1);
      const c = (typeof globalThis !== "undefined" && globalThis.crypto) ? globalThis.crypto : null;
      if(!c || !c.getRandomValues) throw new Error("no crypto");
      c.getRandomValues(u);
      extra = u[0] | 0;
    }catch{
      extra = (Math.floor(performance.now() * 1000) | 0) ^ (Math.floor(Math.random() * 1e9) | 0);
    }
    state.seed = (a ^ extra) | 0;
  }

  function loadPins(){
    try{
      const raw = localStorage.getItem(storeKey);
      if(!raw) return;
      const data = JSON.parse(raw);
      if(!Array.isArray(data)) return;
      state.pins = data
        .filter(x => x && typeof x.id === "string" && typeof x.text === "string" && typeof x.stamp === "string")
        .slice(0, 30);
    }catch{}
  }

  function savePins(){
    try{
      localStorage.setItem(storeKey, JSON.stringify(state.pins));
    }catch{}
  }

  function setEdgeOn(el, on){
    if(!el) return;
    const edge = el.closest(".edge");
    if(!edge) return;
    edge.classList.toggle("isOn", on);
  }

  function stamp(){
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  }

  function pin(note){
    if(state.pins.some(p => p.id === note.id)) return;
    state.pins.unshift({ id: note.id, text: note.text, stamp: stamp() });
    state.pins = state.pins.slice(0, 18);
    savePins();
    renderPins();
  }

  function clearPins(){
    state.pins = [];
    savePins();
    renderPins();
  }

  function pick(count, salt){
    // pick count distinct indices based on seed and salt
    const idx = [];
    const n = notes.length;
    const tries = Math.min(64, n * 4);
    state.seed = (state.seed ^ salt) | 0;
    for(let i = 0; i < tries && idx.length < count; i++){
      const j = Math.floor(seeded() * n);
      if(!idx.includes(j)) idx.push(j);
    }
    return idx.map(i => notes[i]);
  }

  function renderEdge(container, list, sig){
    container.innerHTML = "";
    for(const note of list){
      const b = document.createElement("button");
      b.type = "button";
      b.className = "note";
      b.innerHTML = `${escapeHtml(note.text)}<span class="sig">${escapeHtml(sig)}</span>`;
      b.addEventListener("click", () => pin(note));
      container.appendChild(b);
    }
  }

  function renderPins(){
    pinList.innerHTML = "";
    for(const p of state.pins){
      const li = document.createElement("li");
      li.innerHTML = `${escapeHtml(p.text)}<span class="stamp">Pinned at ${escapeHtml(p.stamp)}</span>`;
      pinList.appendChild(li);
    }
    pinsEl.textContent = String(state.pins.length);
  }

  function escapeHtml(s){
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function updateSize(){
    const rect = stage.getBoundingClientRect();
    state.w = rect.width;
    state.h = rect.height;
    const ratio = rect.width / Math.max(1, rect.height);
    ratioEl.textContent = fmt2(ratio);
  }

  function setPointer(clientX, clientY){
    const rect = stage.getBoundingClientRect();
    const x = (clientX - rect.left) / Math.max(1, rect.width);
    const y = (clientY - rect.top) / Math.max(1, rect.height);
    const nx = clamp01(x);
    const ny = clamp01(y);
    state.vx = (nx - state.x);
    state.vy = (ny - state.y);
    state.x = nx;
    state.y = ny;
  }

  function mood(){
    const speed = Math.min(1, Math.hypot(state.vx, state.vy) * 18);
    const ratio = state.w / Math.max(1, state.h);
    const edgePull = Math.max(
      1 - state.x,
      state.x,
      1 - state.y,
      state.y
    );
    const m = clamp01(0.28 * speed + 0.32 * clamp01(Math.abs(ratio - 1) / 1.2) + 0.40 * clamp01((edgePull - 0.72) / 0.28));
    state.mood = lerp(state.mood, m, 0.10);
    moodEl.textContent = fmt2(state.mood);
    return state.mood;
  }

  function loop(ts){
    const dt = Math.min(0.05, (ts - state.t) / 1000 || 0.016);
    state.t = ts;
    updateSize();

    const m = mood();
    const edgeDist = {
      top: state.y,
      bottom: 1 - state.y,
      left: state.x,
      right: 1 - state.x,
    };
    const near = (d) => clamp01(1 - (d / 0.18));

    const onTop = near(edgeDist.top) > 0.06;
    const onBottom = near(edgeDist.bottom) > 0.06;
    const onLeft = near(edgeDist.left) > 0.06;
    const onRight = near(edgeDist.right) > 0.06;

    setEdgeOn(edgeTop, onTop);
    setEdgeOn(edgeBottom, onBottom);
    setEdgeOn(edgeLeft, onLeft);
    setEdgeOn(edgeRight, onRight);

    // Drift the selection when mood changes enough.
    const salt = Math.floor((m * 1000) + (state.w + state.h)) | 0;
    const r = state.w / Math.max(1, state.h);
    const sig = `ratio ${fmt2(r)}, mood ${fmt2(m)}`;

    if(onTop) renderEdge(edgeTop, pick(3, salt ^ 0x11111111), sig);
    if(onRight) renderEdge(edgeRight, pick(3, salt ^ 0x22222222), sig);
    if(onBottom) renderEdge(edgeBottom, pick(3, salt ^ 0x33333333), sig);
    if(onLeft) renderEdge(edgeLeft, pick(3, salt ^ 0x44444444), sig);

    // Ease off when not near the edge to reduce churn.
    if(!onTop) edgeTop.innerHTML = "";
    if(!onRight) edgeRight.innerHTML = "";
    if(!onBottom) edgeBottom.innerHTML = "";
    if(!onLeft) edgeLeft.innerHTML = "";

    requestAnimationFrame(loop);
    void dt;
  }

  function shuffle(){
    computeSeed();
  }

  function bind(){
    if(!stage || !ratioEl || !moodEl || !pinsEl || !pinList || !clearPinsBtn || !shuffleBtn) return;
    if(!edgeTop || !edgeRight || !edgeBottom || !edgeLeft) return;
    window.addEventListener("resize", () => {
      computeSeed();
      updateSize();
    }, { passive: true });

    stage.addEventListener("pointermove", (e) => {
      setPointer(e.clientX, e.clientY);
    }, { passive: true });

    stage.addEventListener("pointerleave", () => {
      state.vx *= 0.2;
      state.vy *= 0.2;
      state.x = 0.5;
      state.y = 0.5;
    }, { passive: true });

    clearPinsBtn.addEventListener("click", clearPins);
    shuffleBtn.addEventListener("click", shuffle);
  }

  loadPins();
  renderPins();
  updateSize();
  computeSeed();
  bind();
  requestAnimationFrame(loop);
})();
