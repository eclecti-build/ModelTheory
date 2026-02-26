const canvas = document.getElementById("scene");
const ctx = canvas.getContext("2d");

const pointer = { x: 0, y: 0, active: false };
const pulses = [];
const stars = [];

const STAR_COUNT = 220;
const TAU = Math.PI * 2;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.floor(rect.width * dpr);
  canvas.height = Math.floor(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function seedStars() {
  const { width, height } = canvas.getBoundingClientRect();
  stars.length = 0;
  for (let i = 0; i < STAR_COUNT; i += 1) {
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.4 + Math.random() * 1.6,
      phase: Math.random() * TAU,
      drift: (Math.random() - 0.5) * 0.22,
      hue: 180 + Math.random() * 120
    });
  }
}

function plantPulse(x, y) {
  pulses.push({
    x,
    y,
    age: 0,
    max: 180 + Math.random() * 140,
    hue: 180 + Math.random() * 100
  });
}

function updateAndDraw(t) {
  const { width, height } = canvas.getBoundingClientRect();
  const tSec = t * 0.001;

  ctx.clearRect(0, 0, width, height);

  const gradient = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    width * 0.05,
    width * 0.5,
    height * 0.48,
    width * 0.7
  );
  gradient.addColorStop(0, "rgba(36, 45, 104, 0.25)");
  gradient.addColorStop(1, "rgba(3, 6, 20, 0.7)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  for (const star of stars) {
    const wobble = Math.sin(tSec * 1.2 + star.phase) * 0.7;
    star.x += star.drift;
    if (star.x < -2) star.x = width + 2;
    if (star.x > width + 2) star.x = -2;

    let pull = 0;
    if (pointer.active) {
      const dx = pointer.x - star.x;
      const dy = pointer.y - star.y;
      const dist = Math.hypot(dx, dy) + 0.001;
      pull = Math.max(0, 1 - dist / 240) * 9;
      star.phase += 0.04;
      star.x += (dx / dist) * pull * 0.05;
      star.y += (dy / dist) * pull * 0.05;
    }

    const y = star.y + wobble + pull * 0.1;
    const alpha = 0.36 + 0.44 * (0.5 + 0.5 * Math.sin(tSec * 1.8 + star.phase));
    ctx.fillStyle = `hsla(${star.hue}, 95%, 74%, ${alpha})`;
    ctx.beginPath();
    ctx.arc(star.x, y, star.r + pull * 0.02, 0, TAU);
    ctx.fill();
  }

  for (let i = pulses.length - 1; i >= 0; i -= 1) {
    const pulse = pulses[i];
    pulse.age += 1;
    const life = pulse.age / pulse.max;
    if (life >= 1) {
      pulses.splice(i, 1);
      continue;
    }

    const radius = 8 + life * Math.min(width, height) * 0.7;
    const alpha = Math.max(0, 0.75 - life);
    ctx.strokeStyle = `hsla(${pulse.hue}, 100%, 75%, ${alpha})`;
    ctx.lineWidth = 1.5 + (1 - life) * 2.5;
    ctx.beginPath();
    ctx.arc(pulse.x, pulse.y, radius, 0, TAU);
    ctx.stroke();
  }

  requestAnimationFrame(updateAndDraw);
}

function pointerPos(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: evt.clientX - rect.left,
    y: evt.clientY - rect.top
  };
}

canvas.addEventListener("pointermove", (evt) => {
  const p = pointerPos(evt);
  pointer.x = p.x;
  pointer.y = p.y;
  pointer.active = true;
});

canvas.addEventListener("pointerdown", (evt) => {
  const p = pointerPos(evt);
  plantPulse(p.x, p.y);
  pointer.x = p.x;
  pointer.y = p.y;
  pointer.active = true;
});

canvas.addEventListener("pointerleave", () => {
  pointer.active = false;
});

window.addEventListener("resize", () => {
  resize();
  seedStars();
});

resize();
seedStars();
for (let i = 0; i < 3; i += 1) {
  const rect = canvas.getBoundingClientRect();
  plantPulse(rect.width * (0.28 + i * 0.22), rect.height * (0.45 + (i % 2) * 0.1));
}
requestAnimationFrame(updateAndDraw);
