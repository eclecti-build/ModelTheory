/**
 * Echoes of Entropy
 * A generative particle simulation
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouse = { x: -100, y: -100, active: false };

const PARTICLE_COUNT = 150;
const DISSIPATION_RATE = 0.05;
const COLORS = [
    'rgba(122, 122, 142, 0.2)', // Dim text color
    'rgba(74, 74, 94, 0.2)',    // Surface/Border shades
    'rgba(232, 232, 237, 0.15)', // Primary text shade
    'rgba(26, 26, 46, 0.1)'     // Darker blue tint
];

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    init();
}

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 1.5;
        this.vy = (Math.random() - 0.5) * 1.5;
        this.radius = Math.random() * 2 + 0.5;
        this.color = COLORS[Math.floor(Math.random() * COLORS.length)];
        this.life = 0.5 + Math.random() * 0.5;
        this.decay = 0.001 + Math.random() * 0.005;
    }

    update() {
        // Influence from mouse
        if (mouse.active) {
            const dx = this.x - mouse.x;
            const dy = this.y - mouse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < 200) {
                const force = (200 - dist) / 2000;
                this.vx += (dx / dist) * force;
                this.vy += (dy / dist) * force;
            }
        }

        this.x += this.vx;
        this.y += this.vy;

        // Friction
        this.vx *= 0.99;
        this.vy *= 0.99;

        // Life decay
        this.life -= this.decay;

        if (this.life <= 0 || this.x < 0 || this.x > width || this.y < 0 || this.y > height) {
            this.reset();
        }
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color.replace('0.2', (this.life * 0.2).toString());
        ctx.fill();
    }
}

function init() {
    particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push(new Particle());
    }
}

function animate() {
    // Semi-transparent rectangle for trail effect
    ctx.fillStyle = `rgba(5, 5, 16, ${DISSIPATION_RATE})`;
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});
window.addEventListener('mousedown', () => init());
window.addEventListener('touchstart', (e) => {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    mouse.active = true;
    init();
});

// Start everything
resize();
animate();
