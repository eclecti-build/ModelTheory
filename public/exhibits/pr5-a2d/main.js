(() => {
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false });

  const glyphs = [
    "∀",
    "∃",
    "∈",
    "∉",
    "⊧",
    "⊢",
    "↦",
    "≡",
    "≈",
    "⊆",
    "⊂",
    "¬",
    "∧",
    "∨",
    "→",
    "↔",
    "◇",
    "□",
    "⋂",
    "⋃",
    "∅",
    "ℵ",
    "λ",
    "μ",
  ];

  let w = 0;
  let h = 0;
  let dpr = 1;

  const pointer = {
    x: 0,
    y: 0,
    down: false,
    dx: 0,
    dy: 0,
    pulse: 0,
  };

  const state = {
    seed: 1,
    t: 0,
  };

  function xmur3(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      h ^= h >>> 16;
      return h >>> 0;
    };
  }

  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  let rand = mulberry32(1);

  function reseed(extra = "") {
    const s = xmur3(String(Date.now()) + "|" + extra)();
    state.seed = s;
    rand = mulberry32(s);
    init();
  }

  function resize() {
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    w = Math.floor(canvas.clientWidth * dpr);
    h = Math.floor(canvas.clientHeight * dpr);
    canvas.width = w;
    canvas.height = h;
    ctx.imageSmoothingEnabled = true;
  }

  const particles = [];
  const PCOUNT = 1200;

  function init() {
    resize();
    particles.length = 0;
    pointer.x = w * 0.5;
    pointer.y = h * 0.5;
    for (let i = 0; i < PCOUNT; i++) {
      particles.push(makeParticle(true));
    }
    ctx.fillStyle = "#070812";
    ctx.fillRect(0, 0, w, h);
  }

  function makeParticle(spawnAnywhere = false) {
    const x = spawnAnywhere ? rand() * w : pointer.x + (rand() - 0.5) * 50 * dpr;
    const y = spawnAnywhere ? rand() * h : pointer.y + (rand() - 0.5) * 50 * dpr;
    const g = glyphs[Math.floor(rand() * glyphs.length)];
    return {
      x,
      y,
      vx: (rand() - 0.5) * 0.2 * dpr,
      vy: (rand() - 0.5) * 0.2 * dpr,
      a: 0.2 + rand() * 0.8,
      s: (10 + rand() * 24) * dpr,
      g,
      hue: 210 + Math.floor(rand() * 130),
      life: 200 + Math.floor(rand() * 500),
    };
  }

  function flow(x, y, t) {
    const nx = (x / w - 0.5) * 2.0;
    const ny = (y / h - 0.5) * 2.0;
    const r = Math.hypot(nx, ny);

    const swirl = 1.1 / (0.18 + r);
    const ax = -ny * swirl;
    const ay = nx * swirl;

    const wob = Math.sin(nx * 2.8 + t * 0.7) + Math.cos(ny * 3.4 - t * 0.6);
    const bx = Math.cos((ny + wob) * 2.1 + t * 0.2);
    const by = Math.sin((nx - wob) * 2.0 - t * 0.22);

    return { x: ax + 0.55 * bx, y: ay + 0.55 * by };
  }

  function step() {
    state.t += 1 / 60;
    const t = state.t;

    pointer.dx *= 0.85;
    pointer.dy *= 0.85;
    pointer.pulse *= 0.9;

    ctx.fillStyle = "rgba(7, 8, 18, 0.08)";
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const f = flow(p.x, p.y, t);

      const tx = pointer.x - p.x;
      const ty = pointer.y - p.y;
      const dist = Math.hypot(tx, ty) + 1e-6;
      const pull = pointer.down ? 1.4 : 0.4;
      const attract = pull / (20 + dist);

      const pulse = pointer.pulse * 0.0025;

      p.vx += (f.x + tx * attract + pointer.dx * 0.003) * 0.42;
      p.vy += (f.y + ty * attract + pointer.dy * 0.003) * 0.42;
      p.vx *= 0.96 - pulse;
      p.vy *= 0.96 - pulse;

      p.x += p.vx;
      p.y += p.vy;

      p.life--;
      if (p.life <= 0 || p.x < -60 || p.y < -60 || p.x > w + 60 || p.y > h + 60) {
        particles[i] = makeParticle(false);
        continue;
      }

      const a = Math.max(0, Math.min(1, 0.08 + 0.45 * p.a));
      ctx.fillStyle = `hsla(${p.hue}, 90%, 72%, ${a})`;
      ctx.font = `${p.s}px ui-sans-serif, system-ui, Segoe UI, Arial`;
      ctx.fillText(p.g, p.x, p.y);
    }

    ctx.restore();
    requestAnimationFrame(step);
  }

  function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (w / rect.width);
    const y = (e.clientY - rect.top) * (h / rect.height);
    return { x, y };
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointer.down = true;
    const p = getPos(e);
    pointer.x = p.x;
    pointer.y = p.y;
  });

  canvas.addEventListener("pointermove", (e) => {
    const p = getPos(e);
    pointer.dx = (p.x - pointer.x) * 0.8;
    pointer.dy = (p.y - pointer.y) * 0.8;
    pointer.x = p.x;
    pointer.y = p.y;
  });

  canvas.addEventListener("pointerup", () => {
    pointer.down = false;
  });

  canvas.addEventListener("click", () => {
    pointer.pulse = 1;
    for (let i = 0; i < 120; i++) particles.push(makeParticle(false));
    if (particles.length > 1800) particles.splice(0, particles.length - 1800);
  });

  window.addEventListener("resize", () => {
    resize();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "r" || e.key === "R") reseed("r");
  });

  init();
  requestAnimationFrame(step);
})();
