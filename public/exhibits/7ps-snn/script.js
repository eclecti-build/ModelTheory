const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");

const plantBtn = document.getElementById("plantBtn");
const clearBtn = document.getElementById("clearBtn");
const driftInput = document.getElementById("drift");
const glowInput = document.getElementById("glow");

let width = 0;
let height = 0;
let dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
const nodes = [];
const trails = [];
let pointerDown = false;
let t = 0;

function resize() {
  const rect = canvas.getBoundingClientRect();
  width = Math.max(320, Math.floor(rect.width));
  height = Math.max(300, Math.floor(rect.height));
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function random(min, max) {
  return Math.random() * (max - min) + min;
}

function palette(seed) {
  const hue = (seed * 67 + 190) % 360;
  return {
    main: `hsla(${hue}, 85%, 70%, 0.88)`,
    dim: `hsla(${(hue + 20) % 360}, 90%, 62%, 0.2)`,
  };
}

function seedPulse(x, y, intensity = 1) {
  const freq = random(0.006, 0.03);
  const speed = random(0.5, 1.4) * intensity;
  const angle = random(0, Math.PI * 2);
  const p = palette(random(0, 10));

  nodes.push({
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    life: random(220, 520),
    freq,
    phase: random(0, Math.PI * 2),
    radius: random(1.2, 3.8) * intensity,
    main: p.main,
    dim: p.dim,
  });
}

function plantAt(x, y, amount = 7) {
  for (let i = 0; i < amount; i += 1) {
    seedPulse(
      x + random(-18, 18),
      y + random(-18, 18),
      random(0.7, 1.3)
    );
  }
}

function edgeWrap(node) {
  if (node.x < 0) node.x += width;
  if (node.x > width) node.x -= width;
  if (node.y < 0) node.y += height;
  if (node.y > height) node.y -= height;
}

function step() {
  t += 0.012;
  const drift = Number(driftInput.value) / 100;

  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const n = nodes[i];
    const wave = Math.sin(t * 11 * n.freq + n.phase);
    const bend = Math.cos((n.x + n.y) * n.freq + t * 3.2) * drift * 0.45;

    n.vx += (wave * 0.016 + bend * 0.01) * drift;
    n.vy += (Math.cos(wave + t * 2.4) * 0.016 - bend * 0.01) * drift;

    n.x += n.vx;
    n.y += n.vy;
    n.vx *= 0.996;
    n.vy *= 0.996;
    n.life -= 1;

    trails.push({
      x: n.x,
      y: n.y,
      life: 36,
      color: n.dim,
      r: n.radius * 1.5,
    });

    edgeWrap(n);

    if (n.life <= 0) nodes.splice(i, 1);
  }

  for (let i = trails.length - 1; i >= 0; i -= 1) {
    trails[i].life -= 1;
    if (trails[i].life <= 0) trails.splice(i, 1);
  }
}

function render() {
  const glow = Number(glowInput.value) / 100;

  ctx.fillStyle = "rgba(4, 8, 20, 0.16)";
  ctx.fillRect(0, 0, width, height);

  if (glow > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const tr of trails) {
      const alpha = (tr.life / 36) * (0.18 + glow * 0.5);
      ctx.fillStyle = tr.color.replace("0.2)", `${alpha.toFixed(3)})`);
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const n of nodes) {
    const pulse = 0.8 + Math.sin(t * 16 * n.freq + n.phase) * 0.35;
    ctx.fillStyle = n.main;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.radius * pulse, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function frame() {
  step();
  render();
  requestAnimationFrame(frame);
}

function localPoint(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ev.clientX - rect.left,
    y: ev.clientY - rect.top,
  };
}

canvas.addEventListener("pointerdown", (ev) => {
  pointerDown = true;
  const p = localPoint(ev);
  plantAt(p.x, p.y, 10);
});

canvas.addEventListener("pointermove", (ev) => {
  if (!pointerDown) return;
  const p = localPoint(ev);
  plantAt(p.x, p.y, 2);
});

window.addEventListener("pointerup", () => {
  pointerDown = false;
});

plantBtn.addEventListener("click", () => {
  plantAt(random(0.15, 0.85) * width, random(0.2, 0.8) * height, 12);
});

clearBtn.addEventListener("click", () => {
  nodes.length = 0;
  trails.length = 0;
  ctx.fillStyle = "rgb(4, 8, 20)";
  ctx.fillRect(0, 0, width, height);
});

window.addEventListener("resize", resize);

resize();
ctx.fillStyle = "rgb(4, 8, 20)";
ctx.fillRect(0, 0, width, height);

for (let i = 0; i < 6; i += 1) {
  plantAt(random(0.2, 0.8) * width, random(0.2, 0.8) * height, 9);
}

frame();
