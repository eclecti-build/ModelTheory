const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let emitters = [];
const mouse = { x: -1000, y: -1000, active: false };

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
resize();

class Particle {
    constructor(x, y, type) {
        this.x = x;
        this.y = y;
        this.type = type; // 0: circle, 1: square, 2: triangle
        this.size = Math.random() * 5 + 2;
        this.angle = Math.random() * Math.PI * 2;
        this.velocity = Math.random() * 0.5 + 0.2;
        this.life = 1.0;
        this.decay = Math.random() * 0.01 + 0.005;
        this.color = `hsla(${220 + Math.random() * 40}, 70%, 70%, `;
    }

    update() {
        this.x += Math.cos(this.angle) * this.velocity;
        this.y += Math.sin(this.angle) * this.velocity;
        this.life -= this.decay;
        
        // Influence by mouse
        if (mouse.active) {
            const dx = this.x - mouse.x;
            const dy = this.y - mouse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 100) {
                const force = (100 - dist) / 1000;
                this.x += dx * force;
                this.y += dy * force;
            }
        }
    }

    draw() {
        ctx.strokeStyle = this.color + this.life + ')';
        ctx.lineWidth = 1;
        ctx.beginPath();
        
        if (this.type === 0) {
            ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        } else if (this.type === 1) {
            ctx.rect(this.x - this.size, this.y - this.size, this.size * 2, this.size * 2);
        } else {
            ctx.moveTo(this.x, this.y - this.size);
            ctx.lineTo(this.x + this.size, this.y + this.size);
            ctx.lineTo(this.x - this.size, this.y + this.size);
            ctx.closePath();
        }
        
        ctx.stroke();
    }
}

class Emitter {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.life = 1.0;
        this.decay = 0.002;
        this.spawnRate = 0.1;
        this.radius = 0;
    }

    update() {
        this.life -= this.decay;
        this.radius += 2;
        if (Math.random() < this.spawnRate && this.life > 0.1) {
            particles.push(new Particle(this.x, this.y, Math.floor(Math.random() * 3)));
        }
    }

    draw() {
        ctx.strokeStyle = `rgba(255, 255, 255, ${this.life * 0.2})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.stroke();
    }
}

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
    
    // Spawn transient particles on move
    if (Math.random() > 0.8) {
        particles.push(new Particle(mouse.x, mouse.y, Math.floor(Math.random() * 3)));
    }
});

window.addEventListener('mousedown', (e) => {
    emitters.push(new Emitter(e.clientX, e.clientY));
});

function animate() {
    ctx.fillStyle = 'rgba(10, 10, 26, 0.1)';
    ctx.fillRect(0, 0, width, height);

    particles = particles.filter(p => p.life > 0);
    particles.forEach(p => {
        p.update();
        p.draw();
    });

    emitters = emitters.filter(e => e.life > 0);
    emitters.forEach(e => {
        e.update();
        e.draw();
    });

    requestAnimationFrame(animate);
}

animate();
