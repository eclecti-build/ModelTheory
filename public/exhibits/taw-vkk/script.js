const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const numParticles = 2500;
let zOff = 0;

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
resize();

class Particle {
    constructor() {
        this.reset();
    }
    
    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = 0;
        this.vy = 0;
        this.speed = Math.random() * 1.5 + 0.5;
        this.life = Math.random() * 150 + 50;
        this.color = `hsl(${Math.random() * 40 + 200}, 80%, 60%)`;
    }
    
    update() {
        const scale = 0.004;
        const angle = (Math.sin(this.x * scale + zOff) + Math.cos(this.y * scale + zOff)) * Math.PI * 2;
        
        this.vx = Math.cos(angle) * this.speed;
        this.vy = Math.sin(angle) * this.speed;
        
        this.x += this.vx;
        this.y += this.vy;
        
        this.life--;
        
        if (this.life <= 0 || this.x < 0 || this.x > width || this.y < 0 || this.y > height) {
            this.reset();
        }
    }
    
    draw() {
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, 1.5, 1.5);
    }
}

for (let i = 0; i < numParticles; i++) {
    particles.push(new Particle());
}

function animate() {
    ctx.fillStyle = 'rgba(10, 10, 10, 0.08)';
    ctx.fillRect(0, 0, width, height);
    
    for (let p of particles) {
        p.update();
        p.draw();
    }
    
    zOff += 0.002;
    requestAnimationFrame(animate);
}

animate();
