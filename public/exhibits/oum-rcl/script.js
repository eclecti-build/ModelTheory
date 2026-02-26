const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const PARTICLE_COUNT = 80;
const CONNECTION_DISTANCE = 150;
const MOUSE_RADIUS = 200;

const COLORS = [
    { r: 0, g: 255, b: 255 },   // Cyan
    { r: 255, g: 0, b: 255 },   // Magenta
    { r: 255, g: 255, b: 0 }    // Yellow
];

class Particle {
    constructor(x, y) {
        this.x = x || Math.random() * width;
        this.y = y || Math.random() * height;
        this.vx = (Math.random() - 0.5) * 1.5;
        this.vy = (Math.random() - 0.5) * 1.5;
        this.radius = Math.random() * 2 + 1.5;
        this.color = COLORS[Math.floor(Math.random() * COLORS.length)];
        this.dragging = false;
    }

    update() {
        if (this.dragging) return;

        this.x += this.vx;
        this.y += this.vy;

        // Bounce off walls
        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;

        // Keep within bounds
        this.x = Math.max(0, Math.min(width, this.x));
        this.y = Math.max(0, Math.min(height, this.y));

        // Damping
        this.vx *= 0.99;
        this.vy *= 0.99;

        // Random jiggle to keep moving
        if (Math.abs(this.vx) < 0.1) this.vx += (Math.random() - 0.5) * 0.1;
        if (Math.abs(this.vy) < 0.1) this.vy += (Math.random() - 0.5) * 0.1;
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${this.color.r}, ${this.color.g}, ${this.color.b}, 0.8)`;
        ctx.fill();
    }
}

function init() {
    resize();
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push(new Particle());
    }
    animate();
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function animate() {
    ctx.clearRect(0, 0, width, height);
    
    // Connections first (so they are behind particles)
    for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
            const dx = particles[i].x - particles[j].x;
            const dy = particles[i].y - particles[j].y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < CONNECTION_DISTANCE) {
                const opacity = 1 - (dist / CONNECTION_DISTANCE);
                
                // Color blending
                const r = (particles[i].color.r + particles[j].color.r) / 2;
                const g = (particles[i].color.g + particles[j].color.g) / 2;
                const b = (particles[i].color.b + particles[j].color.b) / 2;
                
                ctx.beginPath();
                ctx.moveTo(particles[i].x, particles[i].y);
                ctx.lineTo(particles[j].x, particles[j].y);
                ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${opacity * 0.4})`;
                ctx.lineWidth = opacity;
                ctx.stroke();

                // Gentle attraction between connected nodes
                const force = (CONNECTION_DISTANCE - dist) * 0.00005;
                if (!particles[i].dragging) {
                    particles[i].vx -= dx * force;
                    particles[i].vy -= dy * force;
                }
                if (!particles[j].dragging) {
                    particles[j].vx += dx * force;
                    particles[j].vy += dy * force;
                }
            }
        }
    }

    // Particles on top
    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(animate);
}

// Interaction
let dragParticle = null;

canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Check if clicked near a particle
    let clicked = false;
    for (let p of particles) {
        const dx = p.x - x;
        const dy = p.y - y;
        if (dx * dx + dy * dy < 400) { // 20px radius click area
            dragParticle = p;
            p.dragging = true;
            clicked = true;
            break; // Only drag one
        }
    }

    // Spawn burst if clicked empty space
    if (!clicked) {
        for (let i = 0; i < 3; i++) {
            const p = new Particle(x, y);
            p.vx = (Math.random() - 0.5) * 4;
            p.vy = (Math.random() - 0.5) * 4;
            particles.push(p);
        }
        // Cap population
        if (particles.length > PARTICLE_COUNT + 20) {
            particles.splice(0, 3);
        }
    }
});

canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (dragParticle) {
        dragParticle.x = x;
        dragParticle.y = y;
        dragParticle.vx = 0;
        dragParticle.vy = 0;
    } else {
        // Repel from mouse cursor
        particles.forEach(p => {
            const dx = p.x - x;
            const dy = p.y - y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < MOUSE_RADIUS) {
                const force = (MOUSE_RADIUS - dist) / MOUSE_RADIUS;
                const angle = Math.atan2(dy, dx);
                p.vx += Math.cos(angle) * force * 0.2;
                p.vy += Math.sin(angle) * force * 0.2;
            }
        });
    }
});

canvas.addEventListener('mouseup', () => {
    if (dragParticle) {
        dragParticle.dragging = false;
        // Give it a little toss
        dragParticle.vx = (Math.random() - 0.5) * 2;
        dragParticle.vy = (Math.random() - 0.5) * 2;
        dragParticle = null;
    }
});

window.addEventListener('resize', resize);

init();
