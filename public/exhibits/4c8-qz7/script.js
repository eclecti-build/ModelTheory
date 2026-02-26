const canvas = document.getElementById("view");
const ctx = canvas.getContext("2d");

const state = {
  width: 0,
  height: 0,
  dpr: Math.max(1, Math.min(2, window.devicePixelRatio || 1)),
  pointer: { x: 0, y: 0, active: false },
  seeds: [],
  particles: [],
  lastTime: performance.now(),
  hueBase: 208,
};

function fitCanvas() {
  const rect = canvas.getBoundingClientRect();
  state.width = Math.max(320, Math.floor(rect.width));
  state.height = Math.max(320, Math.floor(rect.height));
  canvas.width = Math.floor(state.width * state.dpr);
  canvas.height = Math.floor(state.height * state.dpr);
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

  const target = Math.floor((state.width * state.height) / 8600);
  const count = Math.max(90, Math.min(260, target));
  state.particles = Array.from({ length: count }, createParticle);
}

function createParticle() {
  return {
    x: Math.random() * state.width,
    y: Math.random() * state.height,
    vx: (Math.random() - 0.5) * 0.6,
    vy: (Math.random() - 0.5) * 0.6,
    life: Math.random(),
    speed: 0.15 + Math.random() * 0.7,
  };
}

function spawnSeed(x, y) {
  const pulse = 180 + Math.random() * 90;
  state.seeds.push({
    x,
    y,
    age: 0,
    ttl: 4200,
    strength: pulse,
    sign: Math.random() > 0.33 ? 1 : -1,
  });
}

function fieldAt(x, y) {
  const cx = state.width * 0.5;
  const cy = state.height * 0.5;
  let fx = 0;
  let fy = 0;

  const dx = x - cx;
  const dy = y - cy;
  const r = Math.hypot(dx, dy) + 1;
  const swirl = 28 / (1 + r * 0.022);
  fx += (-dy / r) * swirl;
  fy += (dx / r) * swirl;

  const waveA = Math.sin((x * 0.011) + (y * 0.016));
  const waveB = Math.cos((x * 0.015) - (y * 0.008));
  fx += waveA * 0.9;
  fy += waveB * 0.9;

  if (state.pointer.active) {
    const px = x - state.pointer.x;
    const py = y - state.pointer.y;
    const pr2 = px * px + py * py + 140;
    const push = 5600 / pr2;
    fx += px * push * 0.03;
    fy += py * push * 0.03;
  }

  for (let i = 0; i < state.seeds.length; i += 1) {
    const seed = state.seeds[i];
    const sx = x - seed.x;
    const sy = y - seed.y;
    const sr2 = sx * sx + sy * sy + 90;
    const t = 1 - seed.age / seed.ttl;
    const drift = (seed.strength * t * seed.sign) / sr2;
    fx += sx * drift * 0.04;
    fy += sy * drift * 0.04;
  }

  return { fx, fy };
}

function step(dt) {
  for (let i = state.seeds.length - 1; i >= 0; i -= 1) {
    state.seeds[i].age += dt;
    if (state.seeds[i].age >= state.seeds[i].ttl) {
      state.seeds.splice(i, 1);
    }
  }

  ctx.fillStyle = "rgba(3, 5, 12, 0.16)";
  ctx.fillRect(0, 0, state.width, state.height);

  for (let i = 0; i < state.particles.length; i += 1) {
    const p = state.particles[i];
    const { fx, fy } = fieldAt(p.x, p.y);
    p.vx = (p.vx + fx * 0.03) * 0.965;
    p.vy = (p.vy + fy * 0.03) * 0.965;

    const fromX = p.x;
    const fromY = p.y;
    p.x += p.vx * p.speed * dt * 0.06;
    p.y += p.vy * p.speed * dt * 0.06;

    if (p.x < -16 || p.x > state.width + 16 || p.y < -16 || p.y > state.height + 16) {
      state.particles[i] = createParticle();
      continue;
    }

    p.life += dt * 0.00017;
    if (p.life > 1) p.life -= 1;

    const hue = state.hueBase + Math.sin(p.life * Math.PI * 2) * 32 + (i % 12);
    const alpha = 0.15 + p.speed * 0.2;
    ctx.strokeStyle = `hsla(${hue.toFixed(1)}, 95%, 72%, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  for (let i = 0; i < state.seeds.length; i += 1) {
    const s = state.seeds[i];
    const t = 1 - s.age / s.ttl;
    const radius = 12 + (1 - t) * 44;
    ctx.strokeStyle = `hsla(${state.hueBase + 50}, 100%, 76%, ${(t * 0.6).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(s.x, s.y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function tick(now) {
  const dt = Math.min(34, now - state.lastTime);
  state.lastTime = now;
  step(dt);
  requestAnimationFrame(tick);
}

function onMove(event) {
  const rect = canvas.getBoundingClientRect();
  state.pointer.x = event.clientX - rect.left;
  state.pointer.y = event.clientY - rect.top;
  state.pointer.active = true;
}

canvas.addEventListener("pointermove", onMove);
canvas.addEventListener("pointerdown", (event) => {
  onMove(event);
  spawnSeed(state.pointer.x, state.pointer.y);
});

canvas.addEventListener("pointerleave", () => {
  state.pointer.active = false;
});

window.addEventListener("resize", fitCanvas);

fitCanvas();
ctx.fillStyle = "#050510";
ctx.fillRect(0, 0, state.width, state.height);
requestAnimationFrame(tick);
