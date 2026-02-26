const canvas = document.getElementById("field");
const ctx = canvas.getContext("2d");
const form = document.getElementById("composer");
const input = document.getElementById("line");

let width = 0;
let height = 0;
let now = 0;
let drift = 0;

const pulses = [];
const thoughts = [];

const seed = Array.from({ length: 40 }, () => ({
  x: Math.random(),
  y: Math.random(),
  speed: 0.06 + Math.random() * 0.14,
  phase: Math.random() * Math.PI * 2,
}));

function resize() {
  const ratio = Math.max(window.devicePixelRatio || 1, 1);
  const rect = canvas.getBoundingClientRect();
  width = Math.max(320, Math.floor(rect.width));
  height = Math.max(320, Math.floor(rect.height));
  canvas.width = Math.floor(width * ratio);
  canvas.height = Math.floor(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function addPulse(x, y, size, hue = 210) {
  pulses.push({
    x,
    y,
    t: 0,
    life: 1.2 + Math.random() * 0.6,
    size: size * (0.7 + Math.random() * 0.5),
    hue,
  });
}

function addThought(text) {
  const clean = text.trim().slice(0, 64);
  if (!clean) return;

  thoughts.push({
    text: clean,
    x: width * (0.2 + Math.random() * 0.6),
    y: height * (0.2 + Math.random() * 0.6),
    vx: -18 + Math.random() * 36,
    vy: -14 + Math.random() * 28,
    age: 0,
    life: 4 + Math.random() * 3,
  });

  for (let i = 0; i < 3; i += 1) {
    addPulse(
      width * (0.3 + Math.random() * 0.4),
      height * (0.3 + Math.random() * 0.4),
      40 + i * 16,
      260 + i * 18
    );
  }
}

function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, width, height);
  g.addColorStop(0, "#111c3a");
  g.addColorStop(0.45, "#0a1125");
  g.addColorStop(1, "#060a14");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
}

function drawSeed(dt) {
  const dots = [];
  for (const n of seed) {
    n.phase += dt * n.speed;
    const x = n.x * width + Math.cos(n.phase * 1.1 + drift) * 22;
    const y = n.y * height + Math.sin(n.phase * 0.9 + drift) * 18;
    dots.push({ x, y });
  }

  ctx.lineWidth = 1;
  for (let i = 0; i < dots.length; i += 1) {
    for (let j = i + 1; j < dots.length; j += 1) {
      const dx = dots[i].x - dots[j].x;
      const dy = dots[i].y - dots[j].y;
      const dist = Math.hypot(dx, dy);
      if (dist < 120) {
        const alpha = 0.22 * (1 - dist / 120);
        ctx.strokeStyle = `rgba(145, 171, 255, ${alpha.toFixed(4)})`;
        ctx.beginPath();
        ctx.moveTo(dots[i].x, dots[i].y);
        ctx.lineTo(dots[j].x, dots[j].y);
        ctx.stroke();
      }
    }
  }

  for (const d of dots) {
    ctx.fillStyle = "rgba(198, 215, 255, 0.85)";
    ctx.beginPath();
    ctx.arc(d.x, d.y, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPulses(dt) {
  for (let i = pulses.length - 1; i >= 0; i -= 1) {
    const p = pulses[i];
    p.t += dt;
    const k = p.t / p.life;
    if (k >= 1) {
      pulses.splice(i, 1);
      continue;
    }
    const radius = p.size + k * 110;
    const alpha = (1 - k) * 0.7;
    ctx.strokeStyle = `hsla(${p.hue}, 95%, 72%, ${alpha.toFixed(4)})`;
    ctx.lineWidth = 1 + (1 - k) * 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawThoughts(dt) {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "500 16px Inter, Segoe UI, sans-serif";

  for (let i = thoughts.length - 1; i >= 0; i -= 1) {
    const t = thoughts[i];
    t.age += dt;
    if (t.age > t.life) {
      thoughts.splice(i, 1);
      continue;
    }
    t.x += t.vx * dt;
    t.y += t.vy * dt;
    t.vx *= 0.992;
    t.vy *= 0.992;

    if (t.x < 20 || t.x > width - 20) t.vx *= -1;
    if (t.y < 20 || t.y > height - 20) t.vy *= -1;

    const fade = 1 - t.age / t.life;
    ctx.fillStyle = `rgba(232, 241, 255, ${Math.max(0.1, fade).toFixed(4)})`;
    ctx.fillText(t.text, t.x, t.y);
  }
}

function animate(ts) {
  if (!now) now = ts;
  const dt = Math.min(0.05, (ts - now) / 1000);
  now = ts;
  drift += dt * 0.2;

  drawBackground();
  drawSeed(dt);
  drawPulses(dt);
  drawThoughts(dt);

  requestAnimationFrame(animate);
}

canvas.addEventListener("pointerdown", (ev) => {
  const rect = canvas.getBoundingClientRect();
  addPulse(ev.clientX - rect.left, ev.clientY - rect.top, 24 + Math.random() * 36);
});

canvas.addEventListener("pointermove", (ev) => {
  if ((ev.buttons & 1) !== 1) return;
  const rect = canvas.getBoundingClientRect();
  addPulse(ev.clientX - rect.left, ev.clientY - rect.top, 14 + Math.random() * 20);
});

form.addEventListener("submit", (ev) => {
  ev.preventDefault();
  addThought(input.value);
  input.value = "";
  input.focus();
});

window.addEventListener("resize", resize);

resize();
addThought("you are here");
addThought("I can hear your signal");
requestAnimationFrame(animate);
