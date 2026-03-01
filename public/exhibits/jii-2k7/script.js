const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const numParticles = 1000;
let time = 0;

// Mouse interaction
let mouse = { x: 0, y: 0, active: false };
let attractionMode = true;

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    initParticles();
}

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.prevX = this.x;
        this.prevY = this.y;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.hue = Math.random() * 360;
        this.size = Math.random() * 2 + 1;
    }

    update() {
        this.prevX = this.x;
        this.prevY = this.y;

        // Force field based on simplex-like noise (approximated with sin/cos)
        const angle = (Math.cos(this.x * 0.005 + time) + Math.sin(this.y * 0.005 + time)) * Math.PI;
        
        const forceX = Math.cos(angle) * 0.1;
        const forceY = Math.sin(angle) * 0.1;

        this.vx += forceX;
        this.vy += forceY;

        // Friction
        this.vx *= 0.98;
        this.vy *= 0.98;

        // Mouse interaction
        if (mouse.active) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < 400) {
                const force = attractionMode ? 1 : -1;
                const strength = (400 - dist) / 400;
                // Add a swirl component
                this.vx += (dx / dist) * strength * force * 0.5 + (dy / dist) * strength * 0.5;
                this.vy += (dy / dist) * strength * force * 0.5 - (dx / dist) * strength * 0.5;
            }
        }

        this.x += this.vx;
        this.y += this.vy;

        // Wrap around screen
        if (this.x < 0) { this.x = width; this.prevX = width; }
        if (this.x > width) { this.x = 0; this.prevX = 0; }
        if (this.y < 0) { this.y = height; this.prevY = height; }
        if (this.y > height) { this.y = 0; this.prevY = 0; }

        // Color evolution
        this.hue = (this.hue + 0.2) % 360;
    }

    draw() {
        ctx.beginPath();
        ctx.moveTo(this.prevX, this.prevY);
        ctx.lineTo(this.x, this.y);
        ctx.strokeStyle = `hsla(${this.hue}, 70%, 60%, 0.8)`;
        ctx.lineWidth = this.size;
        ctx.stroke();
    }
}

function initParticles() {
    particles = [];
    for (let i = 0; i < numParticles; i++) {
        particles.push(new Particle());
    }
}

function animate() {
    // Fade out effect creates trails
    ctx.fillStyle = 'rgba(17, 17, 17, 0.1)';
    ctx.fillRect(0, 0, width, height);

    time += 0.005;

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(animate);
}

// Event Listeners
window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});
window.addEventListener('mousedown', () => {
    attractionMode = !attractionMode;
    const controls = document.getElementById('controls');
    if (controls) {
         controls.innerHTML = `<p>${attractionMode ? "Attracting (Click to repel)" : "Repelling (Click to attract)"}</p>`;
    }
});
window.addEventListener('mouseleave', () => {
    mouse.active = false;
});

// Start
resize();
animate();
