(() => {
  const canvas = document.getElementById("stage");
  const ctx = canvas.getContext("2d", { alpha: false });
  const densityInput = document.getElementById("density");
  const dragInput = document.getElementById("drag");
  const reseedBtn = document.getElementById("reseed");

  const pointer = { x: 0.5, y: 0.5, active: false };
  let width = 0;
  let height = 0;
  let dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  let points = [];
  let t = 0;
  let raf = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(320, rect.width);
    height = Math.max(320, rect.height);
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function seededRandom(seed) {
    let value = seed % 2147483647;
    if (value <= 0) value += 2147483646;
    return () => {
      value = (value * 16807) % 2147483647;
      return (value - 1) / 2147483646;
    };
  }

  function buildPoints() {
    const count = Number(densityInput.value);
    const rand = seededRandom(count * 999 + Math.floor(performance.now()));
    points = new Array(count).fill(0).map(() => {
      const x = rand() * width;
      const y = rand() * height;
      const speed = 0.12 + rand() * 0.45;
      const base = 1 + rand() * 2.8;
      const hue = 195 + rand() * 120;
      return {
        x,
        y,
        vx: (rand() - 0.5) * 0.6,
        vy: (rand() - 0.5) * 0.6,
        speed,
        base,
        hue,
        phase: rand() * Math.PI * 2,
      };
    });
  }

  function paintBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, height);
    g.addColorStop(0, "#0f1334");
    g.addColorStop(1, "#060711");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }

  function draw() {
    t += 0.009;
    paintBackground();

    const drag = Number(dragInput.value) / 1000;
    const pullX = pointer.x * width;
    const pullY = pointer.y * height;

    for (let i = 0; i < points.length; i += 1) {
      const p = points[i];

      const wobble = Math.sin(t * 1.4 + p.phase) * p.speed;
      p.vx += Math.cos(t + p.phase) * 0.003 + wobble * 0.0015;
      p.vy += Math.sin(t * 1.1 + p.phase) * 0.003 + wobble * 0.0015;

      if (pointer.active) {
        const dx = pullX - p.x;
        const dy = pullY - p.y;
        const dist = Math.hypot(dx, dy) + 0.001;
        const force = Math.min(0.085, 35 / (dist * dist));
        p.vx += dx * force;
        p.vy += dy * force;
      }

      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx;
      p.y += p.vy;

      if (p.x < 0) p.x += width;
      if (p.x > width) p.x -= width;
      if (p.y < 0) p.y += height;
      if (p.y > height) p.y -= height;
    }

    ctx.lineWidth = 1;
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      for (let j = i + 1; j < points.length; j += 1) {
        const b = points[j];
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        const d = Math.hypot(dx, dy);
        if (d < 72) {
          const alpha = (1 - d / 72) * 0.35;
          ctx.strokeStyle = `hsla(${(a.hue + b.hue) * 0.5}, 90%, 68%, ${alpha})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    for (let i = 0; i < points.length; i += 1) {
      const p = points[i];
      const r = p.base + Math.sin(t * 2.2 + p.phase) * 0.55;
      ctx.fillStyle = `hsl(${p.hue}, 95%, 70%)`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    raf = requestAnimationFrame(draw);
  }

  function setPointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = (event.clientX - rect.left) / rect.width;
    pointer.y = (event.clientY - rect.top) / rect.height;
    pointer.active = true;
  }

  function init() {
    resize();
    buildPoints();
    if (raf) cancelAnimationFrame(raf);
    draw();
  }

  window.addEventListener("resize", init);
  canvas.addEventListener("pointermove", setPointer);
  canvas.addEventListener("pointerdown", setPointer);
  canvas.addEventListener("pointerleave", () => {
    pointer.active = false;
  });

  densityInput.addEventListener("input", buildPoints);
  dragInput.addEventListener("input", () => {});
  reseedBtn.addEventListener("click", buildPoints);

  init();
})();
