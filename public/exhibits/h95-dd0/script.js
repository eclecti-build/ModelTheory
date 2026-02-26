const canvas = document.getElementById('garden');
const ctx = canvas.getContext('2d');
const seedCountEl = document.getElementById('seed-count');
const nodeCountEl = document.getElementById('node-count');
const resetButton = document.getElementById('reset');

let width, height;
let particles = [];
let seeds = 0;
let totalNodes = 0;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = '#0d0d10';
    ctx.fillRect(0, 0, width, height);
}

window.addEventListener('resize', () => {
    // On resize, we might lose the drawing, which is a trade-off.
    // Ideally we'd save the image data, but for simplicity, we'll just clear.
    resize();
    particles = [];
});

resize();

class Particle {
    constructor(x, y, angle, life, generation, hue) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.life = life;
        this.generation = generation;
        this.hue = hue;
        this.speed = 0.5 + Math.random() * 1.5; // Slower growth
        this.radius = Math.max(0.5, life / 40); // Thinner lines
        // Slight curve preference
        this.curve = (Math.random() - 0.5) * 0.1; 
    }

    update() {
        this.life--;
        if (this.life <= 0) return false;

        // Save previous position
        const px = this.x;
        const py = this.y;

        // Move
        this.angle += this.curve + (Math.random() - 0.5) * 0.05;
        this.x += Math.cos(this.angle) * this.speed;
        this.y += Math.sin(this.angle) * this.speed;

        // Wrap or Bounce? Let's bounce to keep them in frame
        if (this.x < 0 || this.x > width) {
            this.angle = Math.PI - this.angle;
            this.x = Math.max(0, Math.min(width, this.x));
        }
        if (this.y < 0 || this.y > height) {
            this.angle = -this.angle;
            this.y = Math.max(0, Math.min(height, this.y));
        }

        // Draw new segment
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(this.x, this.y);
        ctx.strokeStyle = `hsla(${this.hue}, 70%, 60%, ${this.life / 100})`;
        ctx.lineWidth = this.radius;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Chance to branch
        if (this.life > 20 && Math.random() < 0.03 && this.generation < 4) {
            // Branch
            const branchAngle = this.angle + (Math.random() < 0.5 ? -1 : 1) * (Math.PI / 3 + Math.random() * 0.5);
            const branchLife = this.life * 0.6;
            particles.push(new Particle(this.x, this.y, branchAngle, branchLife, this.generation + 1, this.hue + 20));
            totalNodes++;
        }

        return true;
    }
}

function animate() {
    // No clearing! We paint.
    
    // Slight fade for "tail" effect? No, let's keep it persistent like a drawing.
    // But maybe a very very slow fade to prevent total whiteout over long time?
    // ctx.fillStyle = 'rgba(13, 13, 16, 0.005)';
    // ctx.fillRect(0, 0, width, height);

    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        if (!p.update()) {
            particles.splice(i, 1);
        }
    }

    nodeCountEl.textContent = totalNodes;
    requestAnimationFrame(animate);
}

canvas.addEventListener('mousedown', (e) => {
    spawn(e.clientX, e.clientY);
});

// Also support touch
canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    spawn(touch.clientX, touch.clientY);
});

function spawn(x, y) {
    const burstCount = 5 + Math.floor(Math.random() * 5);
    const baseHue = Math.random() * 360;
    
    for (let i = 0; i < burstCount; i++) {
        const angle = (Math.PI * 2 / burstCount) * i;
        const life = 100 + Math.random() * 100;
        particles.push(new Particle(x, y, angle, life, 0, baseHue + (Math.random() - 0.5) * 30));
    }

    seeds++;
    seedCountEl.textContent = seeds;
    totalNodes += burstCount;
}

resetButton.addEventListener('click', () => {
    particles = [];
    seeds = 0;
    totalNodes = 0;
    seedCountEl.textContent = 0;
    nodeCountEl.textContent = 0;
    ctx.fillStyle = '#0d0d10';
    ctx.fillRect(0, 0, width, height);
});

// Start loop
animate();
