const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
let width, height;

function resize() {
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = width;
  canvas.height = height;
}
window.addEventListener('resize', resize);
resize();

const particles = [];
const numParticles = 3000;

// Create particles with random positions and neon colors
for (let i = 0; i < numParticles; i++) {
  particles.push({
    x: Math.random() * width,
    y: Math.random() * height,
    vx: 0,
    vy: 0,
    baseColor: Math.random() * 60 + 180, // Cyan to Blue hues
  });
}

let mouse = { x: -1000, y: -1000 };
window.addEventListener('mousemove', (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
});
window.addEventListener('touchmove', (e) => {
  if (e.touches.length > 0) {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
  }
});
window.addEventListener('touchend', () => {
  mouse.x = -1000;
  mouse.y = -1000;
});
window.addEventListener('mouseout', () => {
  mouse.x = -1000;
  mouse.y = -1000;
});

let time = 0;
function animate() {
  // Trail effect by drawing a semi-transparent background
  ctx.fillStyle = 'rgba(5, 5, 8, 0.15)';
  ctx.fillRect(0, 0, width, height);

  time += 0.002;

  for (let p of particles) {
    // Math-based pseudo noise for flow field
    const scale = 0.003;
    const angle = Math.sin(p.x * scale + time) * Math.cos(p.y * scale + time) * Math.PI * 4;
    
    p.vx += Math.cos(angle) * 0.08;
    p.vy += Math.sin(angle) * 0.08;

    // Mouse interaction
    const dx = p.x - mouse.x;
    const dy = p.y - mouse.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    
    if (dist < 180) {
      const force = (180 - dist) / 180;
      p.vx += (dx / dist) * force * 0.8;
      p.vy += (dy / dist) * force * 0.8;
    }

    // Velocity limit and friction
    p.vx *= 0.96;
    p.vy *= 0.96;

    p.x += p.vx;
    p.y += p.vy;

    // Wrap around screen edges
    if (p.x < 0) p.x = width;
    if (p.x > width) p.x = 0;
    if (p.y < 0) p.y = height;
    if (p.y > height) p.y = 0;

    // Dynamic color based on velocity
    const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    const hue = p.baseColor + speed * 15;
    const lightness = Math.min(50 + speed * 10, 90);
    
    ctx.fillStyle = `hsl(${hue}, 100%, ${lightness}%)`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  requestAnimationFrame(animate);
}

animate();
