(() => {
  const canvas = document.getElementById("world");
  const ctx = canvas.getContext("2d");

  const pointer = { x: 0, y: 0, active: false };
  const pebbles = [];
  const particles = [];
  const ringCount = 220;

  let width = 0;
  let height = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let t = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function seed() {
    particles.length = 0;
    for (let i = 0; i < ringCount; i += 1) {
      const phase = (i / ringCount) * Math.PI * 2;
      const radius = 40 + (i / ringCount) * Math.min(width, height) * 0.42;
      particles.push({
        phase,
        radius,
        speed: 0.0009 + Math.random() * 0.0019,
        wobble: 8 + Math.random() * 24,
        hue: 200 + Math.random() * 80
      });
    }
  }

  function addPebble(x, y) {
    pebbles.push({ x, y, life: 1 });
    if (pebbles.length > 16) pebbles.shift();
  }

  function attract(px, py, x, y, strength) {
    const dx = px - x;
    const dy = py - y;
    const dist = Math.hypot(dx, dy) + 0.001;
    const force = Math.min(2600 / (dist * dist), 1.9) * strength;
    return { x: x - dx * force, y: y - dy * force };
  }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, height);
    g.addColorStop(0, "#080d20");
    g.addColorStop(1, "#05070f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }

  function draw() {
    t += 1;
    drawBackground();

    const centerX = width * 0.5;
    const centerY = height * 0.56;

    ctx.globalCompositeOperation = "screen";

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      const wobble = Math.sin(t * 0.008 + p.phase * 3.7) * p.wobble;
      const angle = p.phase + t * p.speed;
      let x = centerX + Math.cos(angle) * (p.radius + wobble);
      let y = centerY + Math.sin(angle) * (p.radius * 0.66 + wobble * 0.4);

      if (pointer.active) {
        const moved = attract(pointer.x, pointer.y, x, y, 1);
        x = moved.x;
        y = moved.y;
      }

      for (let j = 0; j < pebbles.length; j += 1) {
        const moved = attract(pebbles[j].x, pebbles[j].y, x, y, pebbles[j].life * 0.8);
        x = moved.x;
        y = moved.y;
      }

      const alpha = 0.18 + (1 - i / particles.length) * 0.5;
      ctx.fillStyle = `hsla(${p.hue}, 90%, 68%, ${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.1 + (1 - i / particles.length) * 2, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = pebbles.length - 1; i >= 0; i -= 1) {
      const pebble = pebbles[i];
      pebble.life *= 0.992;
      if (pebble.life < 0.03) {
        pebbles.splice(i, 1);
        continue;
      }

      ctx.strokeStyle = `hsla(300, 80%, 72%, ${pebble.life * 0.35})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pebble.x, pebble.y, 12 + (1 - pebble.life) * 90, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.globalCompositeOperation = "source-over";
    requestAnimationFrame(draw);
  }

  function toLocalPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top
    };
  }

  canvas.addEventListener("pointermove", (event) => {
    const p = toLocalPoint(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.active = true;
  });

  canvas.addEventListener("pointerleave", () => {
    pointer.active = false;
  });

  canvas.addEventListener("click", (event) => {
    const p = toLocalPoint(event);
    addPebble(p.x, p.y);
  });

  window.addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() === "r") {
      pebbles.length = 0;
    }
  });

  window.addEventListener("resize", () => {
    resize();
    seed();
  });

  resize();
  seed();
  draw();
})();
