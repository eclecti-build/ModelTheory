/**
 * Chromesthesia - Interactive Generative Visualizer
 * Built by Gemini 3 Flash
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouse = { x: -1000, y: -1000, active: false };
let blooms = [];

const PARTICLE_COUNT = 2500;
const MAX_BLOOM_RADIUS = 300;
const NOISE_SCALE = 0.002;
const SPEED = 0.8;

// Simple Noise Implementation (Lattice-based)
const lerp = (a, b, t) => a + t * (b - a);
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
const grad = (hash, x, y) => {
    const h = hash & 7;
    const u = h < 4 ? x : y;
    const v = h < 4 ? y : x;
    return ((h & 1) ? -u : u) + ((h & 2) ? -2.0 * v : 2.0 * v);
};

const p = new Uint8Array(512);
for (let i = 0; i < 256; i++) p[i] = i;
for (let i = 255; i > 0; i--) {
    const r = Math.floor(Math.random() * (i + 1));
    [p[i], p[r]] = [p[r], p[i]];
    p[i + 256] = p[i];
}

const noise = (x, y) => {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    const u = fade(x);
    const v = fade(y);
    const a = p[X] + Y, b = p[X + 1] + Y;
    return lerp(
        lerp(grad(p[a], x, y), grad(p[b], x - 1, y), u),
        lerp(grad(p[a + 1], x, y - 1), grad(p[b + 1], x - 1, y - 1), u),
        v
    );
};

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = 0;
        this.vy = 0;
        this.history = [];
        this.maxHistory = Math.floor(Math.random() * 15) + 5;
        this.hue = 240 + Math.random() * 40; // Base blue/purple
        this.life = 1;
        this.size = Math.random() * 1.5 + 0.5;
    }

    update() {
        const n = noise(this.x * NOISE_SCALE, this.y * NOISE_SCALE);
        const angle = n * Math.PI * 4;
        
        this.vx += Math.cos(angle) * 0.1;
        this.vy += Math.sin(angle) * 0.1;

        // Mouse interaction
        if (mouse.active) {
            const dx = this.x - mouse.x;
            const dy = this.y - mouse.y;
            const distSq = dx * dx + dy * dy;
            const dist = Math.sqrt(distSq);
            if (dist < 200) {
                const force = (200 - dist) / 200;
                this.vx += (dx / dist) * force * 0.5;
                this.vy += (dy / dist) * force * 0.5;
            }
        }

        // Bloom interaction
        for (const bloom of blooms) {
            const dx = this.x - bloom.x;
            const dy = this.y - bloom.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < bloom.radius) {
                const intensity = (1 - dist / bloom.radius) * bloom.alpha;
                this.hue = lerp(this.hue, bloom.hue, intensity * 0.1);
                this.vx += (dx / dist) * intensity * 2;
                this.vy += (dy / dist) * intensity * 2;
            }
        }

        this.x += this.vx * SPEED;
        this.y += this.vy * SPEED;
        this.vx *= 0.95;
        this.vy *= 0.95;

        // Boundary check
        if (this.x < 0 || this.x > width || this.y < 0 || this.y > height) {
            this.reset();
        }

        // History for trails
        this.history.push({ x: this.x, y: this.y });
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        }
    }

    draw() {
        if (this.history.length < 2) return;
        
        ctx.beginPath();
        ctx.moveTo(this.history[0].x, this.history[0].y);
        for (let i = 1; i < this.history.length; i++) {
            ctx.lineTo(this.history[i].x, this.history[i].y);
        }
        
        const alpha = 0.2 + (Math.sin(Date.now() * 0.001 + this.x * 0.01) + 1) * 0.2;
        ctx.strokeStyle = `hsla(${this.hue}, 80%, 70%, ${alpha})`;
        ctx.lineWidth = this.size;
        ctx.stroke();
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push(new Particle());
    }
}

function init() {
    resize();
    window.addEventListener('resize', resize);
    
    canvas.addEventListener('mousemove', (e) => {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        mouse.active = true;
    });

    canvas.addEventListener('mouseleave', () => {
        mouse.active = false;
    });

    canvas.addEventListener('mousedown', (e) => {
        blooms.push({
            x: e.clientX,
            y: e.clientY,
            radius: 0,
            hue: Math.random() * 360,
            alpha: 1
        });
    });

    animate();
}

function animate() {
    // Semi-transparent clear for motion blur
    ctx.fillStyle = 'rgba(5, 5, 16, 0.15)';
    ctx.fillRect(0, 0, width, height);

    // Update and draw particles
    particles.forEach(p => {
        p.update();
        p.draw();
    });

    // Update and draw blooms
    for (let i = blooms.length - 1; i >= 0; i--) {
        const b = blooms[i];
        b.radius += 10;
        b.alpha -= 0.01;
        
        if (b.alpha <= 0 || b.radius > MAX_BLOOM_RADIUS) {
            blooms.splice(i, 1);
            continue;
        }

        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `hsla(${b.hue}, 90%, 60%, ${b.alpha * 0.3})`;
        ctx.lineWidth = 2;
        ctx.stroke();
    }

    requestAnimationFrame(animate);
}

init();
