const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const numParticles = 2000;
const particleSpeed = 2;
const fieldScale = 0.005; // Scale of the flow field pattern

let mouse = { x: -1000, y: -1000, active: false };

class Particle {
    constructor() {
        this.reset();
        // Scatter initially
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.prevX = this.x;
        this.prevY = this.y;
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.prevX = this.x;
        this.prevY = this.y;
        this.vx = 0;
        this.vy = 0;
        this.hue = Math.random() * 60 + 180; // Cyans and Blues
        this.life = Math.random() * 100 + 100;
    }

    update() {
        // Calculate flow field angle at current position
        // Using simple trig functions to create a wave pattern
        const angle = (Math.sin(this.x * fieldScale) + Math.cos(this.y * fieldScale)) * Math.PI;

        // Base velocity from field
        let fx = Math.cos(angle) * 0.5;
        let fy = Math.sin(angle) * 0.5;

        // Mouse repulsion
        const dx = this.x - mouse.x;
        const dy = this.y - mouse.y;
        const distSq = dx * dx + dy * dy;
        const minDist = 200;

        if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            const force = (minDist - dist) / minDist;
            fx += (dx / dist) * force * 5;
            fy += (dy / dist) * force * 5;
        }

        // Apply forces
        this.vx += fx;
        this.vy += fy;

        // Friction/Limit speed
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > particleSpeed) {
            this.vx = (this.vx / speed) * particleSpeed;
            this.vy = (this.vy / speed) * particleSpeed;
        }

        this.prevX = this.x;
        this.prevY = this.y;
        this.x += this.vx;
        this.y += this.vy;

        // Wrap edges
        if (this.x > width) { this.x = 0; this.prevX = this.x; }
        if (this.x < 0) { this.x = width; this.prevX = this.x; }
        if (this.y > height) { this.y = 0; this.prevY = this.y; }
        if (this.y < 0) { this.y = height; this.prevY = this.y; }

        this.life--;
        // Resurrect occasionally to change paths
        if (this.life < 0) this.reset();
    }

    draw() {
        ctx.strokeStyle = `hsla(${this.hue}, 80%, 60%, 0.15)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(this.prevX, this.prevY);
        ctx.lineTo(this.x, this.y);
        ctx.stroke();
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    
    // Fill black on resize to clear
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, width, height);
}

function init() {
    resize();
    particles = [];
    for (let i = 0; i < numParticles; i++) {
        particles.push(new Particle());
    }
    requestAnimationFrame(animate);
}

function animate() {
    // Fade trail
    ctx.fillStyle = 'rgba(10, 10, 10, 0.05)';
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});
window.addEventListener('touchmove', e => {
    e.preventDefault();
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    mouse.active = true;
}, { passive: false });

init();
