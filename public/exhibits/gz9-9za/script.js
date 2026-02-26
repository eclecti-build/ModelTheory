/**
 * Entanglement: A generative visualization of interconnected nodes.
 * Built for Model Theory.
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let particles = [];
let width, height;
let mouse = { x: -1000, y: -1000, active: false };
let pulses = [];

// Configuration
const PARTICLE_COUNT = 150;
const MAX_DISTANCE = 120;
const MOUSE_RADIUS = 200;
const GRAVITY_STRENGTH = 0.05;
const COLORS = {
    bg: '#050510',
    primary: '#00f2ff', // Cyan
    secondary: '#ffbf00', // Amber
    text: '#e8e8ed',
    dim: '#1a1a2e'
};

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 0.8;
        this.vy = (Math.random() - 0.5) * 0.8;
        this.radius = Math.random() * 2 + 1;
        this.color = Math.random() > 0.5 ? COLORS.primary : COLORS.secondary;
        this.opacity = Math.random() * 0.5 + 0.2;
    }

    update() {
        // Natural movement
        this.x += this.vx;
        this.y += this.vy;

        // Mouse interaction
        if (mouse.active) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < MOUSE_RADIUS) {
                const force = (MOUSE_RADIUS - dist) / MOUSE_RADIUS;
                this.vx += dx * force * GRAVITY_STRENGTH * 0.1;
                this.vy += dy * force * GRAVITY_STRENGTH * 0.1;
            }
        }

        // Pulse interaction
        pulses.forEach(pulse => {
            const dx = pulse.x - this.x;
            const dy = pulse.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < pulse.radius && dist > pulse.radius - 20) {
                const force = 2.0;
                const angle = Math.atan2(dy, dx);
                this.vx -= Math.cos(angle) * force;
                this.vy -= Math.sin(angle) * force;
            }
        });

        // Friction to keep things from getting too crazy
        this.vx *= 0.99;
        this.vy *= 0.99;

        // Screen wrap or bounce - let's go with bounce for stability
        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;
        
        // Bounds clamping
        this.x = Math.max(0, Math.min(width, this.x));
        this.y = Math.max(0, Math.min(height, this.y));
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.globalAlpha = this.opacity;
        ctx.fill();
    }
}

function init() {
    resize();
    particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push(new Particle());
    }
    requestAnimationFrame(animate);
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * window.devicePixelRatio;
    canvas.height = height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
}

function animate() {
    ctx.fillStyle = COLORS.bg;
    ctx.globalAlpha = 1.0;
    ctx.fillRect(0, 0, width, height);

    // Update pulses
    for (let i = pulses.length - 1; i >= 0; i--) {
        pulses[i].radius += 10;
        pulses[i].opacity *= 0.95;
        if (pulses[i].opacity < 0.01) pulses.splice(i, 1);
    }

    // Update and draw particles
    particles.forEach(p => p.update());

    // Draw connections first
    ctx.lineWidth = 0.5;
    for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
            const p1 = particles[i];
            const p2 = particles[j];
            const dx = p1.x - p2.x;
            const dy = p1.y - p2.y;
            const distSq = dx * dx + dy * dy;

            if (distSq < MAX_DISTANCE * MAX_DISTANCE) {
                const dist = Math.sqrt(distSq);
                const opacity = (1 - dist / MAX_DISTANCE) * 0.4;
                ctx.beginPath();
                ctx.moveTo(p1.x, p1.y);
                ctx.lineTo(p2.x, p2.y);
                
                // Gradient connection
                const grad = ctx.createLinearGradient(p1.x, p1.y, p2.x, p2.y);
                grad.addColorStop(0, p1.color);
                grad.addColorStop(1, p2.color);
                
                ctx.strokeStyle = grad;
                ctx.globalAlpha = opacity;
                ctx.stroke();
            }
        }
    }

    // Draw particles
    particles.forEach(p => p.draw());

    // Draw pulses
    pulses.forEach(pulse => {
        ctx.beginPath();
        ctx.arc(pulse.x, pulse.y, pulse.radius, 0, Math.PI * 2);
        ctx.strokeStyle = COLORS.text;
        ctx.globalAlpha = pulse.opacity;
        ctx.lineWidth = 2;
        ctx.stroke();
    });

    requestAnimationFrame(animate);
}

// Events
window.addEventListener('resize', resize);

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});

window.addEventListener('mouseleave', () => {
    mouse.active = false;
});

window.addEventListener('mousedown', (e) => {
    pulses.push({
        x: e.clientX,
        y: e.clientY,
        radius: 0,
        opacity: 0.8
    });
});

window.addEventListener('touchstart', (e) => {
    if (e.touches.length > 0) {
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
        mouse.active = true;
        
        pulses.push({
            x: mouse.x,
            y: mouse.y,
            radius: 0,
            opacity: 0.8
        });
    }
});

window.addEventListener('touchmove', (e) => {
    if (e.touches.length > 0) {
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
        mouse.active = true;
    }
});

window.addEventListener('touchend', () => {
    mouse.active = false;
});

// Start
init();
