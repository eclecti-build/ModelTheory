const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const clearBtn = document.getElementById('clear-btn');

let width, height;
let particles = [];
let barriers = [];
let isDrawing = false;
let lastX, lastY;

// Configuration
const PARTICLE_COUNT = 1000;
const GRAVITY = 0.2;
const FRICTION = 0.98;
const BARRIER_RADIUS = 15;

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * -height; // Start well above
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = Math.random() * 2 + 2;
        this.radius = Math.random() * 1.5 + 0.5;
        this.life = 1.0;
        this.decay = Math.random() * 0.003 + 0.001;
        // Cyan/Blue hues
        this.hue = 180 + Math.random() * 40; 
    }

    update() {
        // Apply forces
        this.vy += GRAVITY;
        this.vx *= FRICTION;
        this.vy *= FRICTION;

        // Predict next position
        let nextX = this.x + this.vx;
        let nextY = this.y + this.vy;

        // Barrier Collision
        let hit = false;
        for (let barrier of barriers) {
            const dx = nextX - barrier.x;
            const dy = nextY - barrier.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < barrier.radius + this.radius) {
                hit = true;
                // Calculate reflection
                // Normal vector at collision point
                const nx = dx / dist;
                const ny = dy / dist;

                // Dot product of velocity and normal
                const dot = this.vx * nx + this.vy * ny;

                // Reflect velocity vector: V_new = V - 2(V . N)N
                this.vx = this.vx - 2 * dot * nx;
                this.vy = this.vy - 2 * dot * ny;

                // Add some energy loss and randomness (splash)
                this.vx *= 0.7 + (Math.random() - 0.5) * 0.2;
                this.vy *= 0.7 + (Math.random() - 0.5) * 0.2;
                
                // Push out of collision to prevent sticking
                const overlap = (barrier.radius + this.radius) - dist;
                nextX += nx * overlap;
                nextY += ny * overlap;
            }
        }

        this.x = nextX;
        this.y = nextY;
        
        this.life -= this.decay;

        // Reset if off screen or dead
        if (this.y > height + 20 || this.x < -20 || this.x > width + 20 || this.life <= 0) {
            this.reset();
        }
    }

    draw() {
        ctx.fillStyle = `hsla(${this.hue}, 80%, 60%, ${this.life})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function addBarrier(x, y) {
    // Avoid stacking too many barriers close together
    // Using a grid or spatial hash would be better for performance, 
    // but for < 500 barriers a linear check is okay-ish on modern devices?
    // Let's limit the check to the last few to allow drawing lines.
    
    if (barriers.length > 0) {
        const last = barriers[barriers.length - 1];
        const dist = Math.hypot(x - last.x, y - last.y);
        if (dist < BARRIER_RADIUS * 0.5) return; // Too close
    }

    barriers.push({ x, y, radius: BARRIER_RADIUS });
    
    // Cap barriers count for performance
    if (barriers.length > 300) {
        barriers.shift();
    }
}

// Input Handling
function handleStart(x, y) {
    isDrawing = true;
    addBarrier(x, y);
}

function handleMove(x, y) {
    if (isDrawing) {
        addBarrier(x, y);
    }
}

function handleEnd() {
    isDrawing = false;
}

// Mouse
canvas.addEventListener('mousedown', e => handleStart(e.clientX, e.clientY));
window.addEventListener('mousemove', e => handleMove(e.clientX, e.clientY));
window.addEventListener('mouseup', handleEnd);

// Touch
canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    handleStart(e.touches[0].clientX, e.touches[0].clientY);
}, { passive: false });
window.addEventListener('touchmove', e => {
    e.preventDefault(); // Prevent scrolling
    handleMove(e.touches[0].clientX, e.touches[0].clientY);
}, { passive: false });
window.addEventListener('touchend', handleEnd);

clearBtn.addEventListener('click', () => {
    barriers = [];
});

function init() {
    resize();
    window.addEventListener('resize', resize);
    
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push(new Particle());
    }
    
    requestAnimationFrame(loop);
}

function loop() {
    // Fade effect for trails
    // Instead of clearing completely, draw a semi-transparent rect
    ctx.fillStyle = 'rgba(15, 23, 42, 0.3)'; 
    ctx.fillRect(0, 0, width, height);

    // Draw Barriers
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.beginPath();
    for (let b of barriers) {
        ctx.moveTo(b.x + b.radius, b.y);
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    }
    ctx.fill();

    // Update & Draw Particles
    for (let p of particles) {
        p.update();
        p.draw();
    }

    requestAnimationFrame(loop);
}

init();
