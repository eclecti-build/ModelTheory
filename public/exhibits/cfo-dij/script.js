const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const numParticles = 2000;
let time = 0;

// Mouse interaction
let mouseX = 0;
let mouseY = 0;
let isAttracting = false;

// Simple pseudo-random noise function
function noise(x, y) {
    const val = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return val - Math.floor(val);
}

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.life = Math.random() * 200 + 100;
        this.color = `hsl(${Math.random() * 60 + 200}, 70%, 50%)`; // Blue/Purple
    }

    update() {
        // Flow field calculation
        // Create a grid of vectors based on noise
        const scale = 0.005;
        const angle = noise(this.x * scale, this.y * scale + time * 0.0001) * Math.PI * 4;
        
        // Base flow force
        const flowForce = 0.1;
        this.vx += Math.cos(angle) * flowForce;
        this.vy += Math.sin(angle) * flowForce;

        // Interaction
        const dx = mouseX - this.x;
        const dy = mouseY - this.y;
        const distSq = dx * dx + dy * dy;
        const minDist = 150;

        if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            const force = (minDist - dist) / minDist; // 0 to 1
            const strength = isAttracting ? 0.5 : -2.0;
            
            this.vx += (dx / dist) * force * strength;
            this.vy += (dy / dist) * force * strength;
        }

        // Friction
        this.vx *= 0.95;
        this.vy *= 0.95;

        // Update position
        this.x += this.vx;
        this.y += this.vy;

        // Decrease life
        this.life--;

        // Boundaries
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;

        // Respawn
        if (this.life <= 0) {
            this.reset();
        }
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Reset background on resize to avoid trailing artifacts
    ctx.fillStyle = '#050505';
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
    // Fade effect for trails
    ctx.fillStyle = 'rgba(5, 5, 5, 0.1)';
    ctx.fillRect(0, 0, width, height);

    time += 1;

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(animate);
}

// Event Listeners
window.addEventListener('resize', resize);
window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});
window.addEventListener('mousedown', () => {
    isAttracting = !isAttracting;
    const controls = document.getElementById('controls');
    controls.innerHTML = `<p>${isAttracting ? "Attracting" : "Repelling"}</p>`;
});
window.addEventListener('touchstart', (e) => {
    mouseX = e.touches[0].clientX;
    mouseY = e.touches[0].clientY;
    // Prevent default to avoid scrolling on mobile
    e.preventDefault();
}, {passive: false});

init();
