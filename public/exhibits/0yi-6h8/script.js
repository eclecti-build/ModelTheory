/**
 * Semantic Drift
 * A visualization of particles moving through a noise field, 
 * representing the fluid nature of meaning.
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const particleCount = 600;
let noiseZ = 0;
const noiseSpeed = 0.002;

// Interaction
const mouse = { x: -1000, y: -1000, active: false };

// Colors for semantic clusters
const palettes = [
    ['#FF5733', '#C70039', '#900C3F', '#581845'], // Warm
    ['#DAF7A6', '#FFC300', '#FF5733', '#C70039'], // Citrus
    ['#2E86C1', '#1B4F72', '#AED6F1', '#5DADE2'], // Blue
    ['#D4E6F1', '#A9CCE3', '#7FB3D5', '#5499C7']  // Soft Blue
];

const selectedPalette = palettes[2]; // Blue theme fits the "theory" vibe

// Simple pseudo-random noise function (since we can't easily import libraries)
// Based on sine waves for organic flow
function noise(x, y, z) {
    return Math.sin(x * 0.005 + z) * Math.cos(y * 0.005 + z) * Math.sin(z * 0.5) * 2;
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
        this.size = Math.random() * 2 + 1;
        this.life = Math.random() * 100 + 50;
        this.maxLife = this.life;
        this.color = selectedPalette[Math.floor(Math.random() * selectedPalette.length)];
        this.history = [];
        this.maxHistory = 10;
    }

    update() {
        // Calculate angle from noise field
        const angle = noise(this.x, this.y, noiseZ) * Math.PI * 4;
        
        // Base velocity from field
        let fx = Math.cos(angle);
        let fy = Math.sin(angle);

        // Mouse influence (attractor/repulsor)
        if (mouse.active) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < 300) {
                // Gentle attraction
                const force = (300 - dist) / 300;
                fx += (dx / dist) * force * 2;
                fy += (dy / dist) * force * 2;
            }
        }

        // Apply forces
        this.vx += fx * 0.1;
        this.vy += fy * 0.1;

        // Friction
        this.vx *= 0.92;
        this.vy *= 0.92;

        // Move
        this.x += this.vx;
        this.y += this.vy;

        // Wrap around edges
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;

        // History for trails
        this.history.push({ x: this.x, y: this.y });
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        }

        // Aging
        this.life--;
        if (this.life <= 0) {
            this.reset();
            // Start transparent to fade in
            this.life = this.maxLife;
            this.history = [];
        }
    }

    draw() {
        const opacity = Math.min(1, this.life / 20) * Math.min(1, (this.maxLife - this.life) / 10);
        
        ctx.beginPath();
        if (this.history.length > 1) {
            ctx.moveTo(this.history[0].x, this.history[0].y);
            for (let i = 1; i < this.history.length; i++) {
                ctx.lineTo(this.history[i].x, this.history[i].y);
            }
        } else {
            ctx.moveTo(this.x, this.y);
            ctx.lineTo(this.x + this.vx, this.y + this.vy);
        }
        
        ctx.strokeStyle = this.color;
        ctx.lineWidth = this.size * 0.5;
        ctx.globalAlpha = opacity * 0.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size * 0.5, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.globalAlpha = opacity;
        ctx.fill();
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function init() {
    resize();
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
    loop();
}

function loop() {
    // Fade trail
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(5, 5, 5, 0.1)';
    ctx.fillRect(0, 0, width, height);

    ctx.globalCompositeOperation = 'lighter'; // Additive blending for glow effect

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    noiseZ += noiseSpeed;
    requestAnimationFrame(loop);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});
window.addEventListener('mouseout', () => {
    mouse.active = false;
});
window.addEventListener('touchmove', e => {
    e.preventDefault(); // Prevent scrolling
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    mouse.active = true;
}, { passive: false });
window.addEventListener('touchend', () => {
    mouse.active = false;
});

init();
