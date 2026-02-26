const canvas = document.getElementById("field");
const ctx = canvas.getContext("2d");

const pointer = { x: 0, y: 0, active: false };
const wells = [];
const stars = [];
const STAR_COUNT = 260;

function resize() {
  const ratio = window.devicePixelRatio || 1;
  const w = Math.max(320, canvas.clientWidth);
  const h = Math.max(320, canvas.clientHeight);
  canvas.width = Math.floor(w * ratio);
  canvas.height = Math.floor(h * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  initStars();
}

function initStars() {
  stars.length = 0;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;

  for (let i = 0; i < STAR_COUNT; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.3 + Math.random() * 0.7;
    stars.push({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: Math.random() * 1.8 + 0.5,
      hue: 200 + Math.random() * 90,
    });
  }
}

function addWell(x, y) {
  wells.push({
    x,
    y,
    life: 1,
    radius: 25,
    pull: 5.5 + Math.random() * 2.2,
  });
}

function updateWells(dt) {
  for (let i = wells.length - 1; i >= 0; i -= 1) {
    const well = wells[i];
    well.life -= dt * 0.12;
    well.radius += dt * 9;
    if (well.life <= 0) wells.splice(i, 1);
  }
}

function updateStars(dt) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const pointerPull = pointer.active ? 0.6 : 0;

  for (const star of stars) {
    let ax = 0;
    let ay = 0;

    if (pointerPull > 0) {
      const dx = pointer.x - star.x;
      const dy = pointer.y - star.y;
      const d2 = dx * dx + dy * dy + 140;
      ax += (dx / d2) * pointerPull * 140;
      ay += (dy / d2) * pointerPull * 140;
    }

    for (const well of wells) {
      const dx = well.x - star.x;
      const dy = well.y - star.y;
      const d2 = dx * dx + dy * dy + 120;
      const pull = well.pull * well.life;
      ax += (dx / d2) * pull * 240;
      ay += (dy / d2) * pull * 240;
    }

    star.vx = (star.vx + ax * dt) * 0.995;
    star.vy = (star.vy + ay * dt) * 0.995;
    star.x += star.vx * dt * 60;
    star.y += star.vy * dt * 60;

    if (star.x < -8) star.x = w + 8;
    if (star.x > w + 8) star.x = -8;
    if (star.y < -8) star.y = h + 8;
    if (star.y > h + 8) star.y = -8;
  }
}

function drawBackground() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const grad = ctx.createRadialGradient(
    w * 0.3,
    h * 0.28,
    10,
    w * 0.5,
    h * 0.5,
    Math.max(w, h) * 0.8
  );
  grad.addColorStop(0, "#0d1838");
  grad.addColorStop(0.45, "#071125");
  grad.addColorStop(1, "#03070f");

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

function drawStars() {
  for (const star of stars) {
    ctx.beginPath();
    ctx.fillStyle = `hsla(${star.hue}, 95%, 74%, 0.9)`;
    ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWells() {
  for (const well of wells) {
    const alpha = Math.max(0, well.life * 0.55);
    ctx.beginPath();
    ctx.strokeStyle = `hsla(188, 90%, 75%, ${alpha})`;
    ctx.lineWidth = 1.4;
    ctx.arc(well.x, well.y, well.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.04, (now - last) / 1000);
  last = now;

  updateWells(dt);
  updateStars(dt);

  drawBackground();
  drawStars();
  drawWells();

  requestAnimationFrame(frame);
}

canvas.addEventListener("pointermove", (event) => {
  const rect = canvas.getBoundingClientRect();
  pointer.x = event.clientX - rect.left;
  pointer.y = event.clientY - rect.top;
  pointer.active = true;
});

canvas.addEventListener("pointerleave", () => {
  pointer.active = false;
});

canvas.addEventListener("pointerdown", (event) => {
  const rect = canvas.getBoundingClientRect();
  addWell(event.clientX - rect.left, event.clientY - rect.top);
});

window.addEventListener("resize", resize);
resize();
requestAnimationFrame(frame);
