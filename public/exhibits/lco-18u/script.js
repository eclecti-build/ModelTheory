/**
 * Ethereal Drift
 * A generative particle simulation for Model Theory.
 * Concept: Particles that drift through 2D space, responding to
 * an underlying flow field and user interactions.
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouseX = -1000, mouseY = -1000;
let isMouseDown = false;
let frames = 0;

const PARTICLE_COUNT = 8000;
const MAX_VELOCITY = 1.2;
const DRIFT_FORCE = 0.05;
const INTERACTION_FORCE = 0.4;
const INTERACTION_RADIUS = 150;
const FRICTION = 0.98;

class Particle {
    constructor() {
        this.init();
    }

    init() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.size = Math.random() * 1.5 + 0.5;
        this.alpha = Math.random() * 0.5 + 0.1;
        this.color = `rgba(${Math.random() * 100 + 150}, ${Math.random() * 150 + 100}, 255, ${this.alpha})`;
    }

    update() {
        // Underlying flow field (simple noise-like patterns using math)
        const angle = Math.sin(this.x * 0.005) * Math.cos(this.y * 0.005) * Math.PI * 2;
        this.vx += Math.cos(angle) * DRIFT_FORCE;
        this.vy += Math.sin(angle) * DRIFT_FORCE;

        // Mouse interaction
        if (isMouseDown) {
            const dx = mouseX - this.x;
            const dy = mouseY - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < INTERACTION_RADIUS) {
                const force = (1 - dist / INTERACTION_RADIUS) * INTERACTION_FORCE;
                this.vx += dx * force * 0.01;
                this.vy += dy * force * 0.01;
            }
        }

        this.vx *= FRICTION;
        this.vy *= FRICTION;

        // Speed limit
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > MAX_VELOCITY) {
            this.vx = (this.vx / speed) * MAX_VELOCITY;
            this.vy = (this.vy / speed) * MAX_VELOCITY;
        }

        this.x += this.vx;
        this.y += this.vy;

        // Wrap around screen
        if (this.x < -10) this.x = width + 10;
        if (this.x > width + 10) this.x = -10;
        if (this.y < -10) this.y = height + 10;
        if (this.y > height + 10) this.y = -10;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function init() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;

    particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push(new Particle());
    }
}

function animate() {
    ctx.fillStyle = 'rgba(5, 5, 16, 0.15)'; // Trail effect
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    frames++;
    requestAnimationFrame(animate);
}

// Event Listeners
window.addEventListener('resize', init);

window.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});

window.addEventListener('mousedown', () => isMouseDown = true);
window.addEventListener('mouseup', () => isMouseDown = false);

window.addEventListener('touchstart', e => {
    isMouseDown = true;
    mouseX = e.touches[0].clientX;
    mouseY = e.touches[0].clientY;
});

window.addEventListener('touchmove', e => {
    mouseX = e.touches[0].clientX;
    mouseY = e.touches[0].clientY;
});

window.addEventListener('touchend', () => isMouseDown = false);

window.addEventListener('keydown', e => {
    if (e.key === 'c' || e.key === 'C') {
        ctx.clearRect(0, 0, width, height);
    }
});

// Start the simulation
init();
animate();
