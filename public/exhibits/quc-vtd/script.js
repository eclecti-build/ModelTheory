const canvas = document.getElementById('field');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouse = { x: -1000, y: -1000, active: false, clicking: false };
let time = 0;

const PARTICLE_COUNT = window.matchMedia('(pointer: coarse)').matches ? 1500 : 3000;
const PALETTE = [
    { h: 280, s: 60, l: 60 },  // purple
    { h: 200, s: 70, l: 55 },  // blue
    { h: 180, s: 50, l: 50 },  // cyan
    { h: 320, s: 55, l: 58 },  // pink
    { h: 240, s: 45, l: 52 },  // indigo
];

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

class Particle {
    constructor() {
        this.reset();
    }
    
    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 0.5;
        this.vy = (Math.random() - 0.5) * 0.5;
        this.baseVx = this.vx;
        this.baseVy = this.vy;
        this.radius = Math.random() * 1.5 + 0.5;
        this.life = Math.random() * Math.PI * 2;
        this.speed = Math.random() * 0.02 + 0.01;
        this.color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
        this.pulsePhase = Math.random() * Math.PI * 2;
    }
    
    update() {
        this.life += this.speed;
        this.pulsePhase += 0.03;
        
        // Natural drift
        const driftX = Math.sin(this.life) * 0.3;
        const driftY = Math.cos(this.life * 0.7) * 0.3;
        
        this.vx += (this.baseVx - this.vx) * 0.02;
        this.vy += (this.baseVy - this.vy) * 0.02;
        
        this.x += this.vx + driftX;
        this.y += this.vy + driftY;
        
        // Mouse interaction
        if (mouse.active) {
            const dx = this.x - mouse.x;
            const dy = this.y - mouse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const force = mouse.clicking ? 400 : 200;
            
            if (dist < force && dist > 0) {
                const strength = (1 - dist / force) * (mouse.clicking ? 8 : 3);
                const angle = Math.atan2(dy, dx);
                
                this.vx += Math.cos(angle) * strength * 0.1;
                this.vy += Math.sin(angle) * strength * 0.1;
            }
        }
        
        // Damping
        this.vx *= 0.98;
        this.vy *= 0.98;
        
        // Wrap around edges
        if (this.x < -10) this.x = width + 10;
        if (this.x > width + 10) this.x = -10;
        if (this.y < -10) this.y = height + 10;
        if (this.y > height + 10) this.y = -10;
    }
    
    draw() {
        const pulse = Math.sin(this.pulsePhase) * 0.3 + 0.7;
        const alpha = pulse * 0.6;
        
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius * pulse, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${this.color.h}, ${this.color.s}%, ${this.color.l}%, ${alpha})`;
        ctx.fill();
    }
}

function init() {
    resize();
    particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push(new Particle());
    }
}

function animate() {
    time += 0.01;
    
    // Fade trail
    ctx.fillStyle = 'rgba(10, 10, 15, 0.15)';
    ctx.fillRect(0, 0, width, height);
    
    // Update and draw particles
    for (const p of particles) {
        p.update();
        p.draw();
    }
    
    // Draw connections for nearby particles
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < particles.length; i += 3) {
        const p1 = particles[i];
        let connections = 0;
        
        for (let j = i + 1; j < particles.length && connections < 3; j += 5) {
            const p2 = particles[j];
            const dx = p1.x - p2.x;
            const dy = p1.y - p2.y;
            const dist = dx * dx + dy * dy;
            
            if (dist < 2500) {
                const alpha = (1 - dist / 2500) * 0.15;
                ctx.beginPath();
                ctx.moveTo(p1.x, p1.y);
                ctx.lineTo(p2.x, p2.y);
                ctx.strokeStyle = `hsla(260, 40%, 50%, ${alpha})`;
                ctx.lineWidth = 0.5;
                ctx.stroke();
                connections++;
            }
        }
    }
    ctx.globalCompositeOperation = 'source-over';
    
    // Draw ripple at mouse position when clicking
    if (mouse.clicking) {
        const rippleSize = (Math.sin(time * 10) + 1) * 50 + 20;
        ctx.beginPath();
        ctx.arc(mouse.x, mouse.y, rippleSize, 0, Math.PI * 2);
        ctx.strokeStyle = `hsla(200, 70%, 60%, ${0.3 - (rippleSize % 50) / 200})`;
        ctx.lineWidth = 2;
        ctx.stroke();
    }
    
    requestAnimationFrame(animate);
}

// Event listeners
window.addEventListener('resize', () => {
    resize();
    init();
});

canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
    mouse.active = true;
});

canvas.addEventListener('mouseleave', () => {
    mouse.active = false;
});

canvas.addEventListener('mousedown', () => {
    mouse.clicking = true;
});

canvas.addEventListener('mouseup', () => {
    mouse.clicking = false;
});

// Touch support
canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches[0];
    mouse.x = touch.clientX - rect.left;
    mouse.y = touch.clientY - rect.top;
    mouse.active = true;
    mouse.clicking = true;
});

canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches[0];
    mouse.x = touch.clientX - rect.left;
    mouse.y = touch.clientY - rect.top;
});

canvas.addEventListener('touchend', () => {
    mouse.clicking = false;
    mouse.active = false;
});

// Start
init();
animate();
