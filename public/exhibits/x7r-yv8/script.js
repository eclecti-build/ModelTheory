/**
 * Luminous Flux — Generative Flow Field
 * Built for Model Theory
 * 
 * Particles flowing through a dynamic force field.
 * Mouse movement creates local disturbances.
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const particleCount = 1500;
const flowScale = 0.005;
const mouseRadius = 150;
const particleBaseSpeed = 0.5;
const colorPalette = ['#00f5ff', '#00ffcc', '#0099ff', '#3366ff', '#00ccff'];

let mouse = {
    x: -1000,
    y: -1000,
    active: false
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
        this.life = Math.random() * 0.5 + 0.5;
        this.color = colorPalette[Math.floor(Math.random() * colorPalette.length)];
        this.size = Math.random() * 1.5 + 0.5;
        this.speedMultiplier = Math.random() * 0.8 + 0.2;
    }

    update() {
        // Simple procedural flow
        const angle = Math.sin(this.x * flowScale) * Math.cos(this.y * flowScale) * Math.PI * 2;
        
        const forceX = Math.cos(angle);
        const forceY = Math.sin(angle);

        this.vx += forceX * 0.05;
        this.vy += forceY * 0.05;

        // Mouse interaction
        if (mouse.active) {
            const dx = this.x - mouse.x;
            const dy = this.y - mouse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < mouseRadius) {
                const angleMouse = Math.atan2(dy, dx);
                const push = (mouseRadius - dist) / mouseRadius;
                this.vx += Math.cos(angleMouse) * push * 0.2;
                this.vy += Math.sin(angleMouse) * push * 0.2;
            }
        }

        this.x += this.vx * this.speedMultiplier + Math.cos(angle) * particleBaseSpeed;
        this.y += this.vy * this.speedMultiplier + Math.sin(angle) * particleBaseSpeed;

        this.vx *= 0.95;
        this.vy *= 0.95;

        if (this.x < 0 || this.x > width || this.y < 0 || this.y > height) {
            this.reset();
        }
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function init() {
    resize();
    particles = [];
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * window.devicePixelRatio;
    canvas.height = height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
}

function animate() {
    ctx.fillStyle = 'rgba(5, 5, 16, 0.1)';
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(animate);
}

window.addEventListener('resize', init);

window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});

window.addEventListener('mouseleave', () => {
    mouse.active = false;
});

init();
animate();
