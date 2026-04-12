const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouse = { x: -1000, y: -1000, vx: 0, vy: 0 };
let lastMouse = { x: -1000, y: -1000 };
let isInteracting = false;

const config = {
    particleCount: 2000,
    mouseRadius: 120,
    forceMultiplier: 0.1,
    friction: 0.94,
    returnSpeed: 0.03,
    colors: ['#ff3366', '#33ccff', '#ffff66', '#ff9933', '#cc33ff']
};

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    initParticles();
}

class Particle {
    constructor() {
        this.baseX = Math.random() * width;
        this.baseY = Math.random() * height;
        this.x = this.baseX;
        this.y = this.baseY;
        this.vx = 0;
        this.vy = 0;
        this.color = config.colors[Math.floor(Math.random() * config.colors.length)];
        this.size = Math.random() * 2 + 0.5;
        this.angleOffset = Math.random() * Math.PI * 2;
    }

    update() {
        // Calculate distance from mouse
        let dx = mouse.x - this.x;
        let dy = mouse.y - this.y;
        let dist = Math.sqrt(dx * dx + dy * dy);

        // Mouse interaction force
        if (dist < config.mouseRadius && isInteracting) {
            let force = (config.mouseRadius - dist) / config.mouseRadius;
            let angle = Math.atan2(dy, dx);
            
            // Push away from mouse, but also add mouse velocity
            this.vx -= Math.cos(angle) * force * 5 + mouse.vx * config.forceMultiplier;
            this.vy -= Math.sin(angle) * force * 5 + mouse.vy * config.forceMultiplier;
            
            // Add a slight swirl
            this.vx += Math.cos(angle + Math.PI/2) * force * 2;
            this.vy += Math.sin(angle + Math.PI/2) * force * 2;
        }

        // Ambient movement when not interacting
        if (!isInteracting) {
            this.baseX += Math.cos(Date.now() * 0.001 + this.angleOffset) * 0.2;
            this.baseY += Math.sin(Date.now() * 0.001 + this.angleOffset) * 0.2;
        }

        // Return to base force
        let rDx = this.baseX - this.x;
        let rDy = this.baseY - this.y;
        this.vx += rDx * config.returnSpeed;
        this.vy += rDy * config.returnSpeed;

        // Apply friction
        this.vx *= config.friction;
        this.vy *= config.friction;

        // Update position
        this.x += this.vx;
        this.y += this.vy;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function initParticles() {
    particles = [];
    // Adjust count based on screen size for performance
    const count = Math.min(config.particleCount, (width * height) / 800);
    for (let i = 0; i < count; i++) {
        particles.push(new Particle());
    }
}

function animate() {
    // Fill with slight transparency for trailing effect
    ctx.fillStyle = 'rgba(5, 5, 5, 0.2)';
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    // Dampen mouse velocity over time
    mouse.vx *= 0.9;
    mouse.vy *= 0.9;

    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);

function updateMouse(x, y) {
    isInteracting = true;
    mouse.vx = x - lastMouse.x;
    mouse.vy = y - lastMouse.y;
    mouse.x = x;
    mouse.y = y;
    lastMouse.x = x;
    lastMouse.y = y;
}

window.addEventListener('mousemove', (e) => {
    updateMouse(e.clientX, e.clientY);
});

window.addEventListener('touchmove', (e) => {
    if (e.touches.length > 0) {
        updateMouse(e.touches[0].clientX, e.touches[0].clientY);
    }
}, { passive: true });

window.addEventListener('mouseleave', () => {
    isInteracting = false;
    mouse.x = -1000;
    mouse.y = -1000;
});

window.addEventListener('touchend', () => {
    isInteracting = false;
    mouse.x = -1000;
    mouse.y = -1000;
});

resize();
animate();