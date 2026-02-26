/**
 * Synaptic Drift
 * A generative study of emergent flow patterns.
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouse = { x: -1000, y: -1000 };
let tick = 0;

// Config
const PARTICLE_COUNT = 800;
const MAX_SPEED = 1.2;
const FRICTION = 0.98;
const MOUSE_RADIUS = 150;
const MOUSE_STRENGTH = 0.05;
const FLOW_SCALE = 0.002;
const FLOW_SPEED = 0.01;

class Particle {
    constructor() {
        this.init();
    }

    init() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.radius = Math.random() * 1.5 + 0.5;
        this.life = Math.random() * 0.5 + 0.5;
        this.hue = 220 + Math.random() * 40; // Blues and purples
    }

    update() {
        // Flow field movement using sine/cosine for noise-like effect
        const angle = (
            Math.sin(this.x * FLOW_SCALE + tick * FLOW_SPEED) * Math.PI +
            Math.cos(this.y * FLOW_SCALE + tick * FLOW_SPEED) * Math.PI
        );
        
        this.vx += Math.cos(angle) * 0.05;
        this.vy += Math.sin(angle) * 0.05;

        // Mouse interaction
        const dx = mouse.x - this.x;
        const dy = mouse.y - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < MOUSE_RADIUS) {
            const force = (1 - dist / MOUSE_RADIUS) * MOUSE_STRENGTH;
            this.vx -= dx * force;
            this.vy -= dy * force;
        }

        // Apply friction and limits
        this.vx *= FRICTION;
        this.vy *= FRICTION;
        
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > MAX_SPEED) {
            this.vx = (this.vx / speed) * MAX_SPEED;
            this.vy = (this.vy / speed) * MAX_SPEED;
        }

        this.x += this.vx;
        this.y += this.vy;

        // Wrap around edges
        if (this.x < -10) this.x = width + 10;
        if (this.x > width + 10) this.x = -10;
        if (this.y < -10) this.y = height + 10;
        if (this.y > height + 10) this.y = -10;
    }

    draw() {
        const speedSq = this.vx * this.vx + this.vy * this.vy;
        const alpha = 0.2 + (speedSq * 0.5);
        
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${this.hue}, 80%, 70%, ${alpha})`;
        ctx.fill();
        
        // Trail effect
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        ctx.lineTo(this.x - this.vx * 4, this.y - this.vy * 4);
        ctx.strokeStyle = `hsla(${this.hue}, 80%, 70%, ${alpha * 0.5})`;
        ctx.lineWidth = this.radius * 0.5;
        ctx.stroke();
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function createParticles() {
    particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push(new Particle());
    }
}

function animate() {
    tick++;
    
    // Trail effect background
    ctx.fillStyle = 'rgba(5, 5, 16, 0.1)';
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(animate);
}

// Events
window.addEventListener('resize', () => {
    resize();
    createParticles();
});

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});

window.addEventListener('mouseout', () => {
    mouse.x = -1000;
    mouse.y = -1000;
});

window.addEventListener('touchstart', (e) => {
    if (e.touches.length > 0) {
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
    }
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

// Start
resize();
createParticles();
animate();
