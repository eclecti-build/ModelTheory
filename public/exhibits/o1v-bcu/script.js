const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouseX = -100;
let mouseY = -100;
let isMoving = false;

const PARTICLE_SPACING = 30;
const DISTURB_RADIUS = 150;
const RETURN_SPEED = 0.05;
const NOISE_STRENGTH = 0.3;
const FADE_RATE = 0.95;

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    initParticles();
}

class Particle {
    constructor(x, y) {
        this.homeX = x;
        this.homeY = y;
        this.x = x;
        this.y = y;
        this.vx = 0;
        this.vy = 0;
        this.alpha = 0;
        this.targetAlpha = 0.1 + Math.random() * 0.4;
        this.color = `hsl(${220 + Math.random() * 40}, 50%, 70%)`;
        this.size = 1 + Math.random() * 2;
    }

    update() {
        const dx = mouseX - this.x;
        const dy = mouseY - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < DISTURB_RADIUS) {
            const angle = Math.atan2(dy, dx);
            const force = (DISTURB_RADIUS - dist) / DISTURB_RADIUS;
            this.vx -= Math.cos(angle) * force * 5;
            this.vy -= Math.sin(angle) * force * 5;
            this.targetAlpha = 0.8;
        }

        // Return to home
        this.vx += (this.homeX - this.x) * RETURN_SPEED;
        this.vy += (this.homeY - this.y) * RETURN_SPEED;

        // Friction
        this.vx *= 0.9;
        this.vy *= 0.9;

        // Noise
        this.vx += (Math.random() - 0.5) * NOISE_STRENGTH;
        this.vy += (Math.random() - 0.5) * NOISE_STRENGTH;

        this.x += this.vx;
        this.y += this.vy;

        // Alpha fade
        this.alpha += (this.targetAlpha - this.alpha) * 0.1;
        this.targetAlpha *= FADE_RATE;
        if (this.targetAlpha < 0.2) this.targetAlpha = 0.1 + Math.random() * 0.2;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.globalAlpha = this.alpha;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function initParticles() {
    particles = [];
    for (let x = 0; x < width; x += PARTICLE_SPACING) {
        for (let y = 0; y < height; y += PARTICLE_SPACING) {
            particles.push(new Particle(x, y));
        }
    }
}

function animate() {
    ctx.clearRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    isMoving = true;
});

window.addEventListener('mouseout', () => {
    mouseX = -100;
    mouseY = -100;
});

resize();
animate();
