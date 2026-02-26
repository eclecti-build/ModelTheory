const canvas = document.getElementById("scene");
const ctx = canvas.getContext("2d");

const state = {
  width: 0,
  height: 0,
  dpr: 1,
  running: true,
  time: 0,
  pointer: {
    x: 0.5,
    y: 0.5,
    active: false,
    pulse: 0,
  },
  particles: [],
};

const PARTICLE_COUNT = 180;

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function reseedParticles() {
  state.particles = [];
  for (let i = 0; i < PARTICLE_COUNT; i += 1) {
    state.particles.push({
      x: Math.random(),
      y: Math.random(),
      vx: rand(-0.0012, 0.0012),
      vy: rand(-0.0012, 0.0012),
      size: rand(1.1, 3.6),
      hueOffset: rand(-30, 35),
      phase: rand(0, Math.PI * 2),
    });
  }
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  state.dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  state.width = Math.max(1, Math.floor(rect.width));
  state.height = Math.max(1, Math.floor(rect.height));
  canvas.width = Math.floor(state.width * state.dpr);
  canvas.height = Math.floor(state.height * state.dpr);
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
}

function field(x, y, t) {
  const ax = Math.sin((y + t * 0.00018) * 10.5);
  const ay = Math.cos((x - t * 0.00014) * 12.6);
  const bx = Math.sin((x + y) * 8.2 + t * 0.00021);
  const by = Math.cos((x - y) * 7.8 - t * 0.00016);

  let fx = (ax + bx) * 0.00085;
  let fy = (ay + by) * 0.00085;

  if (state.pointer.active) {
    const dx = state.pointer.x - x;
    const dy = state.pointer.y - y;
    const dist = Math.hypot(dx, dy) + 0.00001;
    const pull = 0.0007 / (1 + dist * 34);
    fx += dx * pull;
    fy += dy * pull;
  }

  if (state.pointer.pulse > 0.001) {
    const dx = x - state.pointer.x;
    const dy = y - state.pointer.y;
    const dist = Math.hypot(dx, dy) + 0.00001;
    const push = state.pointer.pulse * 0.003 / (1 + dist * 55);
    fx += dx * push;
    fy += dy * push;
  }

  return { fx, fy };
}

function drawBackground(t) {
  const g = ctx.createRadialGradient(
    state.width * 0.5,
    state.height * 0.45,
    state.width * 0.05,
    state.width * 0.5,
    state.height * 0.45,
    state.width * 0.8
  );
  g.addColorStop(0, `hsl(${228 + Math.sin(t * 0.00012) * 8} 75% 11%)`);
  g.addColorStop(0.7, `hsl(${240 + Math.cos(t * 0.0001) * 6} 68% 7%)`);
  g.addColorStop(1, "hsl(242 62% 4%)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, state.width, state.height);
}

function draw(t) {
  drawBackground(t);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  for (let i = 0; i < state.particles.length; i += 1) {
    const p = state.particles[i];
    const f = field(p.x, p.y, t);
    p.vx = (p.vx + f.fx) * 0.985;
    p.vy = (p.vy + f.fy) * 0.985;
    p.x += p.vx;
    p.y += p.vy;

    if (p.x < -0.03) p.x = 1.03;
    if (p.x > 1.03) p.x = -0.03;
    if (p.y < -0.03) p.y = 1.03;
    if (p.y > 1.03) p.y = -0.03;

    const px = p.x * state.width;
    const py = p.y * state.height;
    const twinkle = 0.55 + 0.45 * Math.sin(p.phase + t * 0.0012);
    const hue = 205 + p.hueOffset + Math.sin(t * 0.00035 + i * 0.1) * 18;
    const radius = p.size * (0.75 + twinkle * 0.85);

    ctx.beginPath();
    ctx.fillStyle = `hsla(${hue} 95% 70% / ${0.18 + twinkle * 0.52})`;
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  if (state.pointer.active || state.pointer.pulse > 0.02) {
    const alpha = Math.min(0.7, 0.12 + state.pointer.pulse * 0.42);
    ctx.beginPath();
    ctx.strokeStyle = `hsla(188 100% 78% / ${alpha})`;
    ctx.lineWidth = 1.5;
    ctx.arc(
      state.pointer.x * state.width,
      state.pointer.y * state.height,
      16 + state.pointer.pulse * 120,
      0,
      Math.PI * 2
    );
    ctx.stroke();
  }
}

function tick(ts) {
  if (!state.running) return;
  state.time = ts;
  state.pointer.pulse *= 0.96;
  draw(ts);
  requestAnimationFrame(tick);
}

function pointerFromEvent(evt) {
  const rect = canvas.getBoundingClientRect();
  state.pointer.x = (evt.clientX - rect.left) / rect.width;
  state.pointer.y = (evt.clientY - rect.top) / rect.height;
}

canvas.addEventListener("pointermove", (evt) => {
  pointerFromEvent(evt);
  state.pointer.active = true;
});

canvas.addEventListener("pointerenter", (evt) => {
  pointerFromEvent(evt);
  state.pointer.active = true;
});

canvas.addEventListener("pointerleave", () => {
  state.pointer.active = false;
});

canvas.addEventListener("click", () => {
  state.pointer.pulse = Math.min(1, state.pointer.pulse + 0.9);
});

window.addEventListener("keydown", (evt) => {
  if (evt.code === "Space") {
    evt.preventDefault();
    state.running = !state.running;
    if (state.running) requestAnimationFrame(tick);
  } else if (evt.key.toLowerCase() === "r") {
    reseedParticles();
  }
});

window.addEventListener("resize", resize);

reseedParticles();
resize();
requestAnimationFrame(tick);
