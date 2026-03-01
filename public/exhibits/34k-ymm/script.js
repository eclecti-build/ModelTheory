const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const fontSize = 14;
const spacing = 20; // Increased spacing for better performance and aesthetics
const font = `${fontSize}px "Courier New"`;

let mouse = { x: -1000, y: -1000 };

// Physics constants
const SPRING_STRENGTH = 0.08;
const DAMPING = 0.92;
const MOUSE_RADIUS = 100;
const MOUSE_FORCE = 15;

class Particle {
    constructor(targetX, targetY, char) {
        this.x = Math.random() * window.innerWidth; 
        this.y = Math.random() * window.innerHeight;
        this.tx = targetX; 
        this.ty = targetY;
        this.vx = 0;
        this.vy = 0;
        this.char = char;
        this.color = '#333';
    }

    update() {
        // Spring force towards target
        const dx = this.tx - this.x;
        const dy = this.ty - this.y;
        
        const ax = dx * SPRING_STRENGTH;
        const ay = dy * SPRING_STRENGTH;

        this.vx += ax;
        this.vy += ay;

        // Interaction with mouse
        const mdx = this.x - mouse.x;
        const mdy = this.y - mouse.y;
        const dist = Math.sqrt(mdx * mdx + mdy * mdy);

        if (dist < MOUSE_RADIUS) {
            const force = (MOUSE_RADIUS - dist) / MOUSE_RADIUS;
            const angle = Math.atan2(mdy, mdx);
            
            // Push away heavily
            this.vx += Math.cos(angle) * force * MOUSE_FORCE;
            this.vy += Math.sin(angle) * force * MOUSE_FORCE;
        }

        // Damping
        this.vx *= DAMPING;
        this.vy *= DAMPING;

        // Update position
        this.x += this.vx;
        this.y += this.vy;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.fillText(this.char, this.x, this.y);
    }
}

function init() {
    window.addEventListener('resize', onResize);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    
    onResize(); // Initial setup
    animate();
}

function onResize() {
    width = window.innerWidth;
    height = window.innerHeight;
    
    // Set display size (css pixels)
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    
    // Set actual size in memory (scaled to account for extra pixel density)
    const scale = window.devicePixelRatio;
    canvas.width = Math.floor(width * scale);
    canvas.height = Math.floor(height * scale);
    
    // Normalize coordinate system to use css pixels
    ctx.scale(scale, scale);
    
    createParticles();
}

function createParticles() {
    particles = [];
    const cols = Math.floor(width / spacing);
    const rows = Math.floor(height / spacing);
    
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+=-[]{}|;':,./<>?";

    // Center the grid
    const startX = (width - cols * spacing) / 2 + spacing / 2;
    const startY = (height - rows * spacing) / 2 + spacing / 2;

    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const x = startX + i * spacing;
            const y = startY + j * spacing;
            const char = chars[Math.floor(Math.random() * chars.length)];
            particles.push(new Particle(x, y, char));
        }
    }
}

function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
}

function onTouchMove(e) {
    e.preventDefault();
    const touch = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    mouse.x = touch.clientX - rect.left;
    mouse.y = touch.clientY - rect.top;
}

function animate() {
    ctx.clearRect(0, 0, width, height);
    
    ctx.font = font;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    for (const p of particles) {
        p.update();
        p.draw();
    }

    requestAnimationFrame(animate);
}

init();
