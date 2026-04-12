const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false });

let width, height;
let particles = [];
let mouse = { x: null, y: null, radius: 150 };

const config = {
  particleCount: 1500,
  baseSpeed: 1,
  connectionDistance: 70,
  colors: ['#4facfe', '#00f2fe', '#f093fb', '#f5576c']
};

function resize() {
  width = canvas.width = window.innerWidth;
  height = canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
resize();

window.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = e.clientX - rect.left;
  mouse.y = e.clientY - rect.top;
});

window.addEventListener('mouseleave', () => {
  mouse.x = null;
  mouse.y = null;
});

window.addEventListener('touchmove', (e) => {
  if (e.touches.length > 0) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.touches[0].clientX - rect.left;
    mouse.y = e.touches[0].clientY - rect.top;
  }
});

class Particle {
  constructor() {
    this.x = Math.random() * width;
    this.y = Math.random() * height;
    this.vx = (Math.random() - 0.5) * config.baseSpeed;
    this.vy = (Math.random() - 0.5) * config.baseSpeed;
    this.size = Math.random() * 2 + 0.5;
    this.baseColor = config.colors[Math.floor(Math.random() * config.colors.length)];
  }

  update() {
    this.x += this.vx;
    this.y += this.vy;

    if (this.x < 0) this.x = width;
    if (this.x > width) this.x = 0;
    if (this.y < 0) this.y = height;
    if (this.y > height) this.y = 0;

    if (mouse.x != null && mouse.y != null) {
      const dx = mouse.x - this.x;
      const dy = mouse.y - this.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance < mouse.radius) {
        const forceDirectionX = dx / distance;
        const forceDirectionY = dy / distance;
        const force = (mouse.radius - distance) / mouse.radius;
        
        this.vx += (forceDirectionY * force * 0.2) - (forceDirectionX * force * 0.05);
        this.vy += (-forceDirectionX * force * 0.2) - (forceDirectionY * force * 0.05);
      }
    }

    const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    if (speed > 3) {
      this.vx = (this.vx / speed) * 3;
      this.vy = (this.vy / speed) * 3;
    } else if (speed < 0.2) {
      this.vx *= 1.1;
      this.vy *= 1.1;
    }
  }

  draw() {
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fillStyle = this.baseColor;
    ctx.fill();
  }
}

function init() {
  particles = [];
  for (let i = 0; i < config.particleCount; i++) {
    const p = new Particle();
    p.baseColor = config.colors[i % config.colors.length];
    particles.push(p);
  }
}

function animate() {
  ctx.fillStyle = '#050510';
  ctx.fillRect(0, 0, width, height);

  for (let i = 0; i < particles.length; i++) {
    particles[i].update();
    particles[i].draw();

    for (let j = i + 1; j < particles.length; j++) {
      const dx = particles[i].x - particles[j].x;
      const dy = particles[i].y - particles[j].y;
      const distance = dx * dx + dy * dy;

      if (distance < config.connectionDistance * config.connectionDistance) {
        const opacity = 1 - Math.sqrt(distance) / config.connectionDistance;
        ctx.beginPath();
        ctx.strokeStyle = `rgba(100, 200, 255, ${opacity * 0.2})`;
        ctx.lineWidth = 0.5;
        ctx.moveTo(particles[i].x, particles[i].y);
        ctx.lineTo(particles[j].x, particles[j].y);
        ctx.stroke();
      }
    }
  }

  requestAnimationFrame(animate);
}

init();
animate();