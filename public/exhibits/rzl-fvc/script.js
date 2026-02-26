const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouse = { x: 0, y: 0, active: false };

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
resize();

class Particle {
    constructor(x, y, hue) {
        this.x = x;
        this.y = y;
        this.hue = hue;
        this.radius = Math.random() * 2 + 1;
        this.velocity = {
            x: (Math.random() - 0.5) * 4,
            y: (Math.random() - 0.5) * 4
        };
        this.life = 1.0;
        this.decay = Math.random() * 0.01 + 0.005;
        this.trail = [];
        this.maxTrail = 10;
    }

    update() {
        this.trail.push({ x: this.x, y: this.y });
        if (this.trail.length > this.maxTrail) this.trail.shift();

        this.x += this.velocity.x;
        this.y += this.velocity.y;
        this.life -= this.decay;
        
        if (mouse.active) {
            const dx = this.x - mouse.x;
            const dy = this.y - mouse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 150) {
                const angle = Math.atan2(dy, dx);
                const force = (150 - dist) / 150;
                this.velocity.x += Math.cos(angle) * force * 0.5;
                this.velocity.y += Math.sin(angle) * force * 0.5;
            }
        }
        
        this.velocity.x *= 0.99;
        this.velocity.y *= 0.99;
    }

    draw() {
        ctx.beginPath();
        ctx.moveTo(this.trail[0]?.x || this.x, this.trail[0]?.y || this.y);
        for (let i = 1; i < this.trail.length; i++) {
            ctx.lineTo(this.trail[i].x, this.trail[i].y);
        }
        ctx.lineTo(this.x, this.y);
        ctx.strokeStyle = `hsla(${this.hue}, 80%, 60%, ${this.life * 0.5})`;
        ctx.lineWidth = this.radius;
        ctx.stroke();

        ctx.fillStyle = `hsla(${this.hue}, 80%, 70%, ${this.life})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
    }
}

function createParticle(x, y) {
    const hue = (Date.now() / 20 + Math.random() * 30) % 360;
    particles.push(new Particle(x, y, hue));
}

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
    for (let i = 0; i < 2; i++) {
        createParticle(e.clientX, e.clientY);
    }
});

window.addEventListener('mousedown', (e) => {
    for (let i = 0; i < 50; i++) {
        createParticle(e.clientX, e.clientY);
    }
});

function animate() {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
    ctx.fillRect(0, 0, width, height);

    particles = particles.filter(p => p.life > 0);
    particles.forEach(p => {
        p.update();
        p.draw();
    });

    if (particles.length < 50) {
        createParticle(Math.random() * width, Math.random() * height);
    }

    requestAnimationFrame(animate);
}

animate();
