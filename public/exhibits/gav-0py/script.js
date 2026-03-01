const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouse = { x: -1000, y: -1000, down: false };
let isReversing = false;

const PARTICLE_SIZE = 2; // Radius
const SPACING = 8;
const FRICTION = 0.95;
const ELASTICITY = 0.6;
const MOUSE_RADIUS = 120;
const MOUSE_FORCE = 0.8;
const RESTORE_SPEED = 0.08;

class Particle {
    constructor(x, y, color) {
        this.originX = x;
        this.originY = y;
        this.x = x;
        this.y = y;
        this.vx = 0;
        this.vy = 0;
        this.color = color;
    }

    update() {
        if (isReversing) {
            // Homeward bound
            const dx = this.originX - this.x;
            const dy = this.originY - this.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            
            // Spring force towards origin
            this.vx += dx * RESTORE_SPEED * 0.1;
            this.vy += dy * RESTORE_SPEED * 0.1;
            
            // Heavy damping prevents orbiting
            this.vx *= 0.8; 
            this.vy *= 0.8;

            // Snap to grid if very close and slow
            if (dist < 1 && Math.abs(this.vx) < 0.1 && Math.abs(this.vy) < 0.1) {
                this.x = this.originX;
                this.y = this.originY;
                this.vx = 0;
                this.vy = 0;
            }
        } else {
            // Chaos mode
            
            // Mouse repulsion
            const dx = this.x - mouse.x;
            const dy = this.y - mouse.y;
            const dist = Math.sqrt(dx*dx + dy*dy);

            if (dist < MOUSE_RADIUS) {
                const angle = Math.atan2(dy, dx);
                const force = (MOUSE_RADIUS - dist) / MOUSE_RADIUS; 
                const push = force * MOUSE_FORCE;
                
                this.vx += Math.cos(angle) * push;
                this.vy += Math.sin(angle) * push;
            }

            // Normal physics
            this.vx *= FRICTION;
            this.vy *= FRICTION;
        }

        this.x += this.vx;
        this.y += this.vy;

        // Boundaries
        if (this.x < 0) { this.x = 0; this.vx *= -ELASTICITY; }
        if (this.x > width) { this.x = width; this.vx *= -ELASTICITY; }
        if (this.y < 0) { this.y = 0; this.vy *= -ELASTICITY; }
        if (this.y > height) { this.y = height; this.vy *= -ELASTICITY; }
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, PARTICLE_SIZE, 0, Math.PI * 2);
        ctx.fill();
    }
}

function init() {
    resize();
    loop();
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    createParticles();
}

function createParticles() {
    particles = [];
    const cols = Math.ceil(width / SPACING);
    const rows = Math.ceil(height / SPACING);
    
    const centerX = width / 2;
    const centerY = height / 2;
    const maxDist = Math.sqrt(width*width + height*height) / 2;

    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const x = i * SPACING;
            const y = j * SPACING;
            
            // Skip corners to make it a circle/ellipse shape? No, fill screen.
            // But let's give them interesting colors.
            
            const dx = x - centerX;
            const dy = y - centerY;
            const dist = Math.sqrt(dx*dx + dy*dy);
            
            // HSL Color wheel based on angle and distance
            const angle = Math.atan2(dy, dx);
            const hue = ((angle + Math.PI) / (Math.PI * 2)) * 360;
            const sat = 60 + (dist / maxDist) * 40;
            const light = 40 + (dist / maxDist) * 40;
            
            const color = `hsl(${hue}, ${sat}%, ${light}%)`;

            particles.push(new Particle(x, y, color));
        }
    }
}

function loop() {
    ctx.fillStyle = 'rgba(26, 26, 26, 0.3)'; // Trails!
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(loop);
}

// Input handling
window.addEventListener('resize', resize);

canvas.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});

canvas.addEventListener('mousedown', e => {
    mouse.down = true;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    
    // Explosion on click
    particles.forEach(p => {
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        if (dist < MOUSE_RADIUS * 1.5) {
            const angle = Math.atan2(dy, dx);
            const force = 5 + Math.random() * 10;
            p.vx += Math.cos(angle) * force;
            p.vy += Math.sin(angle) * force;
        }
    });
});

canvas.addEventListener('mouseup', () => {
    mouse.down = false;
});

window.addEventListener('keydown', e => {
    if (e.code === 'Space') isReversing = true;
});

window.addEventListener('keyup', e => {
    if (e.code === 'Space') isReversing = false;
});

canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    const t = e.touches[0];
    mouse.x = t.clientX;
    mouse.y = t.clientY;
    
    // Explosion on touch
    particles.forEach(p => {
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        if (dist < MOUSE_RADIUS * 1.5) {
            const angle = Math.atan2(dy, dx);
            const force = 5 + Math.random() * 10;
            p.vx += Math.cos(angle) * force;
            p.vy += Math.sin(angle) * force;
        }
    });
}, { passive: false });

canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    const t = e.touches[0];
    mouse.x = t.clientX;
    mouse.y = t.clientY;
}, { passive: false });

canvas.addEventListener('touchend', () => {
    mouse.x = -1000;
    mouse.y = -1000;
});

init();
