const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width = canvas.width = window.innerWidth;
let height = canvas.height = window.innerHeight;

let particles = [];
const numParticles = 1200;

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.speed = Math.random() * 1.2 + 0.3;
        this.size = Math.random() * 1.5 + 0.5;
        this.color = `hsla(${Math.random() * 40 + 200}, 80%, 60%, 0.8)`;
        this.life = Math.random() * 150;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }

    update(time) {
        let angle = (Math.sin(this.x * 0.003 + time) + Math.cos(this.y * 0.003 + time)) * Math.PI * 2;
        
        this.vx = Math.cos(angle) * this.speed;
        this.vy = Math.sin(angle) * this.speed;

        this.x += this.vx;
        this.y += this.vy;
        
        this.life--;

        if (this.x < 0 || this.x > width || this.y < 0 || this.y > height || this.life <= 0) {
            this.reset();
        }
    }
}

function init() {
    particles = [];
    for (let i = 0; i < numParticles; i++) {
        particles.push(new Particle());
    }
}

let time = 0;
function animate() {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.06)';
    ctx.fillRect(0, 0, width, height);
    
    time += 0.003;
    
    for (let i = 0; i < particles.length; i++) {
        particles[i].update(time);
        particles[i].draw();
    }
    requestAnimationFrame(animate);
}

window.addEventListener('resize', () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    init();
});

init();
animate();
