const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let interferences = [];
const PARTICLE_COUNT = 2000;
const BASE_SPEED = 2;

class Particle {
    constructor() {
        this.reset();
        this.x = Math.random() * width;
        this.y = Math.random() * height;
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = 0;
        this.vy = 0;
        this.history = [];
        this.maxHistory = 10;
        this.age = 0;
        this.life = Math.random() * 200 + 100;
        this.color = `hsla(${Math.random() * 60 + 180}, 80%, 60%, 0.8)`;
    }

    update(time) {
        // Flow field based on sine/cosine
        const scale = 0.005;
        const t = time * 0.0005;
        
        // Complex flow field equation
        const angle = (Math.cos(this.x * scale) + Math.sin(this.y * scale) + Math.sin(t)) * Math.PI;
        
        this.vx += Math.cos(angle) * 0.1;
        this.vy += Math.sin(angle) * 0.1;

        // Limit speed
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > BASE_SPEED) {
            this.vx = (this.vx / speed) * BASE_SPEED;
            this.vy = (this.vy / speed) * BASE_SPEED;
        }

        // Apply interference (mouse clicks)
        for (let i = interferences.length - 1; i >= 0; i--) {
            const inf = interferences[i];
            const dx = this.x - inf.x;
            const dy = this.y - inf.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < inf.radius) {
                const force = (inf.radius - dist) / inf.radius;
                this.vx += (dx / dist) * force * 5;
                this.vy += (dy / dist) * force * 5;
            }
        }

        this.x += this.vx;
        this.y += this.vy;
        
        this.age++;

        // Wrap around
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;

        // Reset if old
        if (this.age > this.life) {
            this.reset();
        }
    }

    draw(ctx) {
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, 1.5, 1.5);
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Re-populate particles
    particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        particles.push(new Particle());
    }
}

function animate(time) {
    // Fade trail
    ctx.fillStyle = 'rgba(10, 10, 10, 0.1)';
    ctx.fillRect(0, 0, width, height);

    // Update interferences
    for (let i = interferences.length - 1; i >= 0; i--) {
        interferences[i].radius += 2;
        interferences[i].strength *= 0.95;
        if (interferences[i].radius > 500) {
            interferences.splice(i, 1);
        }
    }

    particles.forEach(p => {
        p.update(time);
        p.draw(ctx);
    });

    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
window.addEventListener('mousedown', (e) => {
    interferences.push({
        x: e.clientX,
        y: e.clientY,
        radius: 10,
        strength: 1.0
    });
});

// Touch support
window.addEventListener('touchstart', (e) => {
    for (let i = 0; i < e.touches.length; i++) {
        interferences.push({
            x: e.touches[i].clientX,
            y: e.touches[i].clientY,
            radius: 10,
            strength: 1.0
        });
    }
});

// Initial setup
resize();
requestAnimationFrame(animate);
