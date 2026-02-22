const canvas = document.getElementById("view");
const ctx = canvas.getContext("2d", { alpha: false });

const state = {
  width: 0,
  height: 0,
  blooms: [],
  pulses: [],
  pointer: { x: 0, y: 0, active: false },
  t: 0,
};

const BLOOM_COUNT = 90;
const TWO_PI = Math.PI * 2;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  state.width = window.innerWidth;
  state.height = window.innerHeight;
  canvas.width = Math.floor(state.width * dpr);
  canvas.height = Math.floor(state.height * dpr);
  canvas.style.width = `${state.width}px`;
  canvas.style.height = `${state.height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (state.blooms.length === 0) {
    seedBlooms();
  }
}

function seedBlooms() {
  state.blooms.length = 0;
  for (let i = 0; i < BLOOM_COUNT; i += 1) {
    state.blooms.push(newBloom(Math.random() * state.width, Math.random() * state.height, true));
  }
}

function newBloom(x, y, soft = false) {
  const petalCount = 5 + Math.floor(Math.random() * 7);
  return {
    x,
    y,
    baseX: x,
    baseY: y,
    size: soft ? 10 + Math.random() * 36 : 18 + Math.random() * 54,
    spin: (Math.random() - 0.5) * 0.016,
    angle: Math.random() * TWO_PI,
    drift: 0.15 + Math.random() * 0.85,
    hue: 200 + Math.random() * 170,
    hueShift: (Math.random() - 0.5) * 18,
    petals: petalCount,
    wobble: Math.random() * TWO_PI,
    wobbleRate: 0.006 + Math.random() * 0.019,
    energy: 0.2 + Math.random() * 0.8,
  };
}

function addPulse(x, y, strength = 1) {
  state.pulses.push({
    x,
    y,
    r: 0,
    max: 70 + Math.random() * 190 * strength,
    speed: 1.6 + Math.random() * 1.2,
    force: 0.9 + Math.random() * 0.7 * strength,
  });
}

function update() {
  state.t += 1;

  for (let i = state.pulses.length - 1; i >= 0; i -= 1) {
    const p = state.pulses[i];
    p.r += p.speed;
    if (p.r > p.max) {
      state.pulses.splice(i, 1);
    }
  }

  for (let i = 0; i < state.blooms.length; i += 1) {
    const b = state.blooms[i];
    b.angle += b.spin;
    b.wobble += b.wobbleRate;
    b.hue += b.hueShift * 0.002;

    const sway = Math.sin(state.t * 0.008 * b.drift + b.wobble) * 8;
    b.x = b.baseX + sway;
    b.y = b.baseY + Math.cos(state.t * 0.006 * b.drift + b.wobble) * 8;

    if (state.pointer.active) {
      const dx = state.pointer.x - b.x;
      const dy = state.pointer.y - b.y;
      const dist = Math.hypot(dx, dy) + 0.001;
      const reach = Math.max(0, 160 - dist) / 160;
      b.x -= (dx / dist) * reach * 1.2;
      b.y -= (dy / dist) * reach * 1.2;
      b.energy = Math.min(1.3, b.energy + reach * 0.03);
    } else {
      b.energy = Math.max(0.3, b.energy * 0.995);
    }

    for (let j = 0; j < state.pulses.length; j += 1) {
      const p = state.pulses[j];
      const dx = b.x - p.x;
      const dy = b.y - p.y;
      const dist = Math.hypot(dx, dy);
      const edge = Math.abs(dist - p.r);
      if (edge < 18) {
        const push = (1 - edge / 18) * p.force;
        const nx = dx / (dist || 1);
        const ny = dy / (dist || 1);
        b.baseX += nx * push * 2.2;
        b.baseY += ny * push * 2.2;
        b.energy = Math.min(1.7, b.energy + push * 0.06);
      }
    }

    b.baseX = Math.max(20, Math.min(state.width - 20, b.baseX));
    b.baseY = Math.max(20, Math.min(state.height - 20, b.baseY));
  }
}

function drawBloom(b) {
  const petals = b.petals;
  const r = b.size * (0.7 + b.energy * 0.5);
  const core = r * 0.22;

  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  ctx.globalCompositeOperation = "screen";

  for (let i = 0; i < petals; i += 1) {
    const a = (i / petals) * TWO_PI;
    const petalR = r * (0.74 + 0.26 * Math.sin(state.t * 0.015 + i + b.wobble));
    const x = Math.cos(a) * petalR * 0.45;
    const y = Math.sin(a) * petalR * 0.45;
    const hue = (b.hue + i * 8 + state.t * 0.09) % 360;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, petalR);
    grad.addColorStop(0, `hsla(${hue}, 96%, 74%, 0.88)`);
    grad.addColorStop(1, `hsla(${hue + 45}, 94%, 50%, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y, petalR * 0.45, petalR * 0.22, a, 0, TWO_PI);
    ctx.fill();
  }

  ctx.fillStyle = `hsla(${(b.hue + 20) % 360}, 94%, 78%, 0.85)`;
  ctx.beginPath();
  ctx.arc(0, 0, core, 0, TWO_PI);
  ctx.fill();

  ctx.restore();
}

function draw() {
  const wash = ctx.createLinearGradient(0, 0, 0, state.height);
  wash.addColorStop(0, "rgb(3, 4, 10)");
  wash.addColorStop(1, "rgb(5, 3, 12)");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, state.width, state.height);

  for (let i = 0; i < state.blooms.length; i += 1) {
    drawBloom(state.blooms[i]);
  }

  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "rgba(220, 235, 255, 0.07)";
  for (let i = 0; i < state.pulses.length; i += 1) {
    const p = state.pulses[i];
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, TWO_PI);
    ctx.fill();
  }
}

function frame() {
  update();
  draw();
  requestAnimationFrame(frame);
}

function pointerFromEvent(evt) {
  if ("touches" in evt && evt.touches.length > 0) {
    return { x: evt.touches[0].clientX, y: evt.touches[0].clientY };
  }
  return { x: evt.clientX, y: evt.clientY };
}

function setPointer(evt, active) {
  const p = pointerFromEvent(evt);
  state.pointer.x = p.x;
  state.pointer.y = p.y;
  state.pointer.active = active;
}

canvas.addEventListener("pointermove", (evt) => {
  setPointer(evt, true);
});

canvas.addEventListener("pointerdown", (evt) => {
  setPointer(evt, true);
  addPulse(state.pointer.x, state.pointer.y, 1.25);
});

canvas.addEventListener("pointerup", () => {
  state.pointer.active = false;
});

canvas.addEventListener("pointerleave", () => {
  state.pointer.active = false;
});

canvas.addEventListener(
  "touchstart",
  (evt) => {
    const p = pointerFromEvent(evt);
    addPulse(p.x, p.y, 1.1);
  },
  { passive: true }
);

window.addEventListener("resize", resize);
window.addEventListener("keydown", (evt) => {
  if (evt.code === "Space") {
    addPulse(
      state.width * (0.2 + Math.random() * 0.6),
      state.height * (0.2 + Math.random() * 0.6),
      1.6
    );
  }
});

resize();
for (let i = 0; i < 5; i += 1) {
  addPulse(Math.random() * state.width, Math.random() * state.height, 0.8);
}
frame();
