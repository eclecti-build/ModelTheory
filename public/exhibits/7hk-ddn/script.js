/**
 * Chromatic Tides
 * A generative flow field simulation
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let tick = 0;
const particleCount = 1200;
const speed = 0.6;
const decay = 0.05;

// Simple state for mouse interaction
let mouseX = 0;
let mouseY = 0;
let isMouseDown = false;

function init() {
    resize();
    createParticles();
    animate();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Fill initial background
    ctx.fillStyle = '#020205';
    ctx.fillRect(0, 0, width, height);
}

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = 0;
        this.vy = 0;
        this.life = Math.random() * 200 + 100;
        this.maxLife = this.life;
        this.hue = (Math.random() * 60 + 200) % 360; // Blue/teal/purple range
    }

    update() {
        // Flow field logic using sine waves for smooth, organic motion
        const scale = 0.005;
        const timeScale = tick * 0.001;
        
        // Combine multiple layers of wave motion
        let angle = (
            Math.sin(this.x * scale + timeScale) * Math.PI +
            Math.cos(this.y * scale - timeScale * 0.8) * Math.PI +
            Math.sin((this.x + this.y) * scale * 0.5 + timeScale * 1.2) * Math.PI
        );

        // Interaction with mouse
        if (isMouseDown || (mouseX !== 0 && mouseY !== 0)) {
            const dx = mouseX - this.x;
            const dy = mouseY - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 150) {
                const strength = (1 - dist / 150) * 0.1;
                this.vx += dx * strength;
                this.vy += dy * strength;
            }
        }

        this.vx += Math.cos(angle) * speed;
        this.vy += Math.sin(angle) * speed;

        // Friction
        this.vx *= 0.95;
        this.vy *= 0.95;

        this.x += this.vx;
        this.y += this.vy;

        this.life--;

        // Wrap around screen or reset if dead
        if (this.life <= 0 || this.x < 0 || this.x > width || this.y < 0 || this.y > height) {
            this.reset();
        }
    }

    draw() {
        const opacity = Math.min(1, this.life / 50) * 0.4;
        const size = Math.min(2, (this.life / this.maxLife) * 3);
        
        // Dynamic hue shift based on position/time
        const currentHue = (this.hue + tick * 0.05) % 360;
        
        ctx.fillStyle = `hsla(${currentHue}, 70%, 60%, ${opacity})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function createParticles() {
    particles = [];
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
}

function animate() {
    // Semi-transparent overlay for trail effect
    ctx.fillStyle = 'rgba(2, 2, 5, 0.04)';
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    tick++;
    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);

window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});

window.addEventListener('mousedown', () => isMouseDown = true);
window.addEventListener('mouseup', () => isMouseDown = false);

// Touch support
window.addEventListener('touchstart', (e) => {
    isMouseDown = true;
    mouseX = e.touches[0].clientX;
    mouseY = e.touches[0].clientY;
});

window.addEventListener('touchmove', (e) => {
    mouseX = e.touches[0].clientX;
    mouseY = e.touches[0].clientY;
});

window.addEventListener('touchend', () => isMouseDown = false);

init();
