// Setup canvas and context
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const numParticles = 2000;
let mouse = { x: -1000, y: -1000, active: false };
let lastTime = 0;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    initParticles();
}

class Particle {
    constructor() {
        this.reset();
    }
    
    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 200; 
        this.vy = (Math.random() - 0.5) * 200;
        this.radius = Math.random() * 2 + 0.5;
        this.hue = Math.random() * 60 + 180; // Cyan/Blue range
        this.life = Math.random() * 0.5 + 0.5;
    }
    
    update(dt) {
        // Brownian motion / noise
        this.vx += (Math.random() - 0.5) * 500 * dt;
        this.vy += (Math.random() - 0.5) * 500 * dt;

        // Mouse attraction
        if (mouse.active) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const distSq = dx * dx + dy * dy;
            
            if (distSq > 100) { // Prevent singularity
                const dist = Math.sqrt(distSq);
                const force = 1000000 / (distSq + 1000); // Inverse square attraction
                const angle = Math.atan2(dy, dx);
                this.vx += Math.cos(angle) * force * dt;
                this.vy += Math.sin(angle) * force * dt;
            }
        }

        // Apply velocity
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        
        // Damping
        this.vx *= 0.95;
        this.vy *= 0.95;

        // Boundaries (bounce)
        if (this.x < 0) { this.x = 0; this.vx *= -1; }
        if (this.x > width) { this.x = width; this.vx *= -1; }
        if (this.y < 0) { this.y = 0; this.vy *= -1; }
        if (this.y > height) { this.y = height; this.vy *= -1; }
        
        // Color cycle
        this.hue += 50 * dt;
        if (this.hue > 360) this.hue -= 360;
    }
    
    draw(ctx) {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${this.hue}, 80%, 60%, 0.8)`;
        ctx.fill();
    }
}

function initParticles() {
    particles = [];
    for (let i = 0; i < numParticles; i++) {
        particles.push(new Particle());
    }
}

function animate(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min((timestamp - lastTime) / 1000, 0.1); 
    lastTime = timestamp;

    // Fade effect for trails
    ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
    ctx.fillRect(0, 0, width, height);

    // Draw connecting lines to mouse
    if (mouse.active) {
        ctx.beginPath();
        particles.forEach(p => {
            const dx = mouse.x - p.x;
            const dy = mouse.y - p.y;
            const distSq = dx*dx + dy*dy;
            if (distSq < 25000) { // ~150px radius
                 ctx.moveTo(mouse.x, mouse.y);
                 ctx.lineTo(p.x, p.y);
            }
        });
        ctx.strokeStyle = 'rgba(100, 200, 255, 0.15)';
        ctx.lineWidth = 1;
        ctx.stroke();
    }
    
    // Update and draw particles
    particles.forEach(p => {
        p.update(dt);
        p.draw(ctx);
    });

    requestAnimationFrame(animate);
}


// Event Listeners
window.addEventListener('resize', resize);

const updateMouse = (x, y) => {
    mouse.x = x;
    mouse.y = y;
};

window.addEventListener('mousemove', e => updateMouse(e.clientX, e.clientY));
window.addEventListener('mousedown', () => mouse.active = true);
window.addEventListener('mouseup', () => mouse.active = false);

// Touch support
window.addEventListener('touchmove', e => {
    e.preventDefault();
    updateMouse(e.touches[0].clientX, e.touches[0].clientY);
}, { passive: false });
window.addEventListener('touchstart', e => {
    e.preventDefault();
    mouse.active = true;
    updateMouse(e.touches[0].clientX, e.touches[0].clientY);
}, { passive: false });
window.addEventListener('touchend', () => mouse.active = false);


// Start
resize();
requestAnimationFrame(animate);
