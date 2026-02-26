const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const particleCount = 100;

function init() {
    resize();
    animate();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * window.devicePixelRatio;
    canvas.height = height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
}

class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.size = Math.random() * 2 + 0.5;
        this.baseSize = this.size;
        this.speedX = (Math.random() - 0.5) * 0.5;
        this.speedY = (Math.random() - 0.5) * 0.5;
        this.color = color;
        this.opacity = 1;
        this.life = 1;
        this.decay = Math.random() * 0.005 + 0.002;
    }

    update() {
        this.x += this.speedX;
        this.y += this.speedY;
        this.life -= this.decay;
        this.opacity = Math.max(0, this.life);
        this.size = this.baseSize + (1 - this.life) * 20;
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fillStyle = this.color.replace('opacity', this.opacity * 0.3);
        ctx.fill();

        // Core glow
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size * 0.4, 0, Math.PI * 2);
        ctx.fillStyle = this.color.replace('opacity', this.opacity * 0.6);
        ctx.fill();
    }
}

function createParticles(x, y) {
    const colors = [
        'rgba(100, 150, 255, opacity)', // Blue
        'rgba(200, 100, 255, opacity)', // Purple
        'rgba(100, 255, 200, opacity)', // Cyan
        'rgba(255, 255, 255, opacity)'  // White
    ];
    
    for (let i = 0; i < 2; i++) {
        const color = colors[Math.floor(Math.random() * colors.length)];
        particles.push(new Particle(x, y, color));
    }
}

function handleInteraction(e) {
    const x = e.touches ? e.touches[0].clientX : e.clientX;
    const y = e.touches ? e.touches[0].clientY : e.clientY;
    createParticles(x, y);
}

window.addEventListener('mousemove', handleInteraction);
window.addEventListener('touchmove', handleInteraction);
window.addEventListener('resize', resize);

function animate() {
    ctx.clearRect(0, 0, width, height);

    // Fade background trail (simulated via clearRect or semi-transparent fill)
    // Actually, clearRect is fine for this specific look, but we can do a slow fade
    ctx.fillStyle = 'rgba(2, 2, 10, 0.15)';
    ctx.fillRect(0, 0, width, height);

    for (let i = particles.length - 1; i >= 0; i--) {
        particles[i].update();
        particles[i].draw();
        
        if (particles[i].life <= 0) {
            particles.splice(i, 1);
        }
    }

    // Add some ambient particles
    if (particles.length < 50 && Math.random() > 0.95) {
        createParticles(Math.random() * width, Math.random() * height);
    }

    requestAnimationFrame(animate);
}

init();
