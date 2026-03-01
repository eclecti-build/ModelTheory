const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const particleCount = 150;
const connectionDistance = 100;
const mouseRadius = 150;

let mouse = { x: null, y: null, active: false };

class Particle {
    constructor() {
        this.reset();
        // Start at random positions
        this.x = Math.random() * width;
        this.y = Math.random() * height;
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 0.5;
        this.vy = (Math.random() - 0.5) * 0.5;
        this.size = Math.random() * 2 + 1;
        this.baseColor = {
            h: 180 + Math.random() * 60, // Cyan to Blue
            s: 70 + Math.random() * 30,
            l: 50 + Math.random() * 10
        };
        this.energy = 0;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;

        // Wrap around screen
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;

        // Mouse interaction
        if (mouse.active) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < mouseRadius) {
                const force = (mouseRadius - distance) / mouseRadius;
                const angle = Math.atan2(dy, dx);
                const pushX = Math.cos(angle) * force * 0.5;
                const pushY = Math.sin(angle) * force * 0.5;

                this.vx -= pushX;
                this.vy -= pushY;
                this.energy = Math.min(this.energy + 0.05, 1);
            }
        }

        // Dampen velocity but keep minimum movement
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > 2) {
            this.vx *= 0.95;
            this.vy *= 0.95;
        } else if (speed < 0.2) {
            this.vx *= 1.05;
            this.vy *= 1.05;
        }

        // Decay energy
        this.energy *= 0.98;
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        
        // Color based on energy
        const h = this.baseColor.h - (this.energy * 30); // Shift towards purple/white when energetic
        const l = this.baseColor.l + (this.energy * 40);
        const a = 0.3 + (this.energy * 0.7);
        
        ctx.fillStyle = `hsla(${h}, ${this.baseColor.s}%, ${l}%, ${a})`;
        ctx.fill();
    }
}

function init() {
    resize();
    particles = [];
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function animate() {
    ctx.fillStyle = 'rgba(5, 5, 16, 0.2)'; // Trails
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => p.update());

    // Draw connections
    ctx.lineWidth = 0.5;
    for (let i = 0; i < particles.length; i++) {
        const p1 = particles[i];
        p1.draw();

        for (let j = i + 1; j < particles.length; j++) {
            const p2 = particles[j];
            const dx = p1.x - p2.x;
            const dy = p1.y - p2.y;
            
            // Simple distance check (ignoring wrap-around for connections to keep it clean)
            const distSq = dx * dx + dy * dy;
            
            if (distSq < connectionDistance * connectionDistance) {
                const dist = Math.sqrt(distSq);
                const opacity = 1 - (dist / connectionDistance);
                
                // Connection color blends the two particles
                const avgEnergy = (p1.energy + p2.energy) / 2;
                const h = (p1.baseColor.h + p2.baseColor.h) / 2;
                
                ctx.strokeStyle = `hsla(${h}, 80%, ${50 + avgEnergy * 40}%, ${opacity * (0.2 + avgEnergy)})`;
                ctx.beginPath();
                ctx.moveTo(p1.x, p1.y);
                ctx.lineTo(p2.x, p2.y);
                ctx.stroke();
            }
        }
    }

    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});
window.addEventListener('mousedown', () => mouse.active = true);
window.addEventListener('mouseup', () => mouse.active = false);
window.addEventListener('mouseleave', () => mouse.active = false);
window.addEventListener('touchmove', e => {
    e.preventDefault();
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    mouse.active = true;
}, { passive: false });

init();
animate();
