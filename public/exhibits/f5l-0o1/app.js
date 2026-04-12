(() => {
  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
  const canvas = /** @type {HTMLCanvasElement} */ ($("#sky"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));

  const elDensity = /** @type {HTMLInputElement} */ ($("#density"));
  const elDrift = /** @type {HTMLInputElement} */ ($("#drift"));
  const elTrails = /** @type {HTMLInputElement} */ ($("#trails"));
  const elShuffle = /** @type {HTMLButtonElement} */ ($("#shuffle"));
  const elClear = /** @type {HTMLButtonElement} */ ($("#clear"));
  const elStatus = $("#status");
  const elHelp = $("#help");
  const elCloseHelp = /** @type {HTMLButtonElement} */ ($("#closeHelp"));
  const elHint = $("#hint");

  const STORAGE_KEY = "f5l-0o1:pocket-observatory:v1";
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist2 = (ax, ay, bx, by) => {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  };
  const now = () => performance.now();

  /** @type {{density:number, drift:number, trails:boolean, pins:{x:number,y:number}[]}} */
  let saved = { density: 55, drift: 40, trails: true, pins: [] };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) saved = { ...saved, ...JSON.parse(raw) };
  } catch {}

  elDensity.value = String(clamp(saved.density, 0, 100));
  elDrift.value = String(clamp(saved.drift, 0, 100));
  elTrails.checked = !!saved.trails;

  /** @type {{x:number,y:number,vx:number,vy:number,z:number,tw:number,seed:number}[]} */
  let stars = [];
  /** @type {{x:number,y:number,age:number}[]} */
  let pins = Array.isArray(saved.pins) ? saved.pins.map((p) => ({ x: p.x, y: p.y, age: 0 })) : [];

  /** @type {{w:number,h:number,dpr:number}} */
  let view = { w: 0, h: 0, dpr: 1 };

  let pointer = {
    active: false,
    down: false,
    dragging: false,
    x: 0,
    y: 0,
    dx: 0,
    dy: 0,
    downX: 0,
    downY: 0,
    downT: 0,
  };

  let lastFrame = now();
  let hintHideAt = now() + 6500;
  let lastStatusAt = 0;

  function persist() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          density: Number(elDensity.value),
          drift: Number(elDrift.value),
          trails: !!elTrails.checked,
          pins: pins.map((p) => ({ x: p.x, y: p.y })),
        }),
      );
    } catch {}
  }

  function status(msg) {
    elStatus.textContent = msg;
    lastStatusAt = now();
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    view = { w: Math.max(1, Math.floor(r.width)), h: Math.max(1, Math.floor(r.height)), dpr };
    canvas.width = Math.floor(view.w * dpr);
    canvas.height = Math.floor(view.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function rand(seed) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  }

  function makeStars(force = false) {
    const density = Number(elDensity.value) / 100;
    const area = view.w * view.h;
    const target = clamp(Math.round((area / 8200) * lerp(0.65, 2.2, density)), 160, 1200);

    if (!force && stars.length && Math.abs(stars.length - target) < target * 0.08) return;
    stars = [];
    const baseSeed = (Math.random() * 2 ** 31) | 0;
    for (let i = 0; i < target; i++) {
      const s = baseSeed + i * 97;
      const rx = rand(s);
      const ry = rand(s ^ 0x9e3779b9);
      const rz = rand(s ^ 0x85ebca6b);
      const tw = rand(s ^ 0xc2b2ae35);
      stars.push({
        x: rx * view.w,
        y: ry * view.h,
        vx: (rand(s ^ 0x27d4eb2d) - 0.5) * 0.16,
        vy: (rand(s ^ 0x165667b1) - 0.5) * 0.16,
        z: lerp(0.25, 1.0, rz * rz),
        tw: tw,
        seed: s,
      });
    }
    status(`Stars: ${stars.length}. Pins: ${pins.length}.`);
  }

  function clearSky() {
    ctx.fillStyle = "#05060a";
    ctx.fillRect(0, 0, view.w, view.h);
  }

  function drawBackgroundFade(alpha) {
    ctx.fillStyle = `rgba(5,6,10,${alpha})`;
    ctx.fillRect(0, 0, view.w, view.h);
  }

  function drawStar(s, t) {
    const twk = 0.65 + 0.35 * Math.sin((t * 0.0016 + s.tw) * 6.28318);
    const b = clamp((0.24 + 0.76 * s.z) * twk, 0, 1);
    const r = lerp(0.55, 1.65, s.z) * (0.8 + 0.2 * twk);

    const hue = lerp(190, 285, rand(s.seed ^ 0x3141592)) + (s.z - 0.6) * 12;
    ctx.fillStyle = `hsla(${hue.toFixed(1)}, 90%, ${lerp(66, 88, b).toFixed(1)}%, ${lerp(
      0.35,
      0.95,
      b,
    ).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPin(p, t) {
    const pulse = 0.65 + 0.35 * Math.sin((t * 0.001 + p.age * 0.07) * 6.28318);
    const r1 = 4.6 + pulse * 2.0;
    const r2 = 12 + pulse * 4.0;
    ctx.strokeStyle = `rgba(158,240,255,${0.45 + 0.25 * pulse})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(215,182,255,${0.18 + 0.12 * pulse})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r2, 0, Math.PI * 2);
    ctx.stroke();
  }

  function connectPin(p) {
    const radius = 140;
    const rr = radius * radius;
    /** @type {{d:number, s:any}[]} */
    const near = [];
    for (const s of stars) {
      const d = dist2(p.x, p.y, s.x, s.y);
      if (d < rr) near.push({ d, s });
    }
    near.sort((a, b) => a.d - b.d);
    const picks = near.slice(0, 5).map((n) => n.s);
    if (picks.length < 2) return;

    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(158,240,255,.18)";
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    for (const s of picks) ctx.lineTo(s.x, s.y);
    ctx.stroke();

    ctx.strokeStyle = "rgba(215,182,255,.14)";
    ctx.beginPath();
    for (let i = 0; i < picks.length - 1; i++) {
      const a = picks[i];
      const b = picks[i + 1];
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
  }

  function step(t) {
    const dt = clamp((t - lastFrame) / 16.6667, 0.2, 2.0);
    lastFrame = t;

    const drift = Number(elDrift.value) / 100;
    const trails = !!elTrails.checked;

    if (trails) drawBackgroundFade(0.12 + (1 - drift) * 0.08);
    else clearSky();

    const px = pointer.x;
    const py = pointer.y;

    const pullOn = pointer.down && pointer.dragging;
    const pullStrength = pullOn ? lerp(0.9, 3.6, drift) : 0;
    const soft = 28;

    for (const s of stars) {
      const tw = rand((s.seed ^ ((t * 0.02) | 0)) | 0);
      const j = (tw - 0.5) * 0.08 * drift * (0.35 + 0.65 * s.z);
      s.vx += j * dt;
      s.vy -= j * dt;

      if (pullOn) {
        const dx = px - s.x;
        const dy = py - s.y;
        const d = Math.sqrt(dx * dx + dy * dy) + soft;
        const f = (pullStrength * s.z) / (d * d);
        s.vx += dx * f * 380 * dt;
        s.vy += dy * f * 380 * dt;
      }

      const damp = lerp(0.985, 0.995, 1 - drift);
      s.vx *= damp;
      s.vy *= damp;

      s.x += s.vx * (0.6 + 1.2 * drift) * dt * (0.35 + 0.65 * s.z);
      s.y += s.vy * (0.6 + 1.2 * drift) * dt * (0.35 + 0.65 * s.z);

      const m = 20;
      if (s.x < -m) s.x = view.w + m;
      if (s.x > view.w + m) s.x = -m;
      if (s.y < -m) s.y = view.h + m;
      if (s.y > view.h + m) s.y = -m;

      drawStar(s, t);
    }

    for (const p of pins) {
      p.age += dt;
      connectPin(p);
      drawPin(p, t);
    }

    if (pointer.down && pointer.dragging) {
      const pulse = 0.65 + 0.35 * Math.sin(t * 0.006);
      ctx.strokeStyle = `rgba(158,240,255,${0.15 + 0.15 * pulse})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, 18 + pulse * 12, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (t > hintHideAt) {
      const fade = clamp(1 - (t - hintHideAt) / 1200, 0, 1);
      elHint.style.opacity = String(fade);
      if (fade === 0) elHint.hidden = true;
    }

    if (t - lastStatusAt > 12000) {
      status(`Stars: ${stars.length}. Pins: ${pins.length}.`);
    }

    requestAnimationFrame(step);
  }

  function openHelp() {
    elHelp.hidden = false;
    elCloseHelp.focus();
  }

  function closeHelp() {
    elHelp.hidden = true;
  }

  function addPin(x, y) {
    pins.push({ x, y, age: 0 });
    if (pins.length > 12) pins.shift();
    persist();
    status(`Pin added. Pins: ${pins.length}.`);
  }

  function clearPins() {
    pins = [];
    persist();
    status("Pins cleared.");
  }

  function shuffle() {
    makeStars(true);
    persist();
    status("New sky.");
  }

  function updatePointerFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    const x = clamp(e.clientX - r.left, 0, r.width);
    const y = clamp(e.clientY - r.top, 0, r.height);
    pointer.dx = x - pointer.x;
    pointer.dy = y - pointer.y;
    pointer.x = x;
    pointer.y = y;
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    updatePointerFromEvent(e);
    pointer.down = true;
    pointer.dragging = false;
    pointer.downX = pointer.x;
    pointer.downY = pointer.y;
    pointer.downT = now();
    hintHideAt = Math.min(hintHideAt, now() + 300);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!pointer.down) return;
    updatePointerFromEvent(e);
    const d = Math.sqrt(dist2(pointer.downX, pointer.downY, pointer.x, pointer.y));
    if (d > 6) pointer.dragging = true;
  });

  canvas.addEventListener("pointerup", (e) => {
    updatePointerFromEvent(e);
    const held = now() - pointer.downT;
    const d = Math.sqrt(dist2(pointer.downX, pointer.downY, pointer.x, pointer.y));
    const isTap = !pointer.dragging && d < 10 && held < 400;
    pointer.down = false;
    pointer.dragging = false;
    if (isTap) addPin(pointer.x, pointer.y);
  });

  canvas.addEventListener("pointercancel", () => {
    pointer.down = false;
    pointer.dragging = false;
  });

  elShuffle.addEventListener("click", shuffle);
  elClear.addEventListener("click", clearPins);

  elDensity.addEventListener("input", () => {
    makeStars(false);
    persist();
  });
  elDrift.addEventListener("input", () => {
    persist();
  });
  elTrails.addEventListener("change", () => {
    persist();
  });

  elCloseHelp.addEventListener("click", closeHelp);
  elHelp.addEventListener("click", (e) => {
    if (e.target === elHelp) closeHelp();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "h" || e.key === "H") {
      if (elHelp.hidden) openHelp();
      else closeHelp();
    }
    if (e.key === "Escape" && !elHelp.hidden) closeHelp();
  });

  const ro = new ResizeObserver(() => {
    resize();
    makeStars(false);
  });
  ro.observe(canvas);

  resize();
  clearSky();
  makeStars(true);
  status(`Stars: ${stars.length}. Pins: ${pins.length}. Press H for help.`);
  requestAnimationFrame(step);
})();
