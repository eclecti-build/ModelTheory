const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const particleCount = 1500;
let mouse = { x: null, y: null };
let isMouseDown = false;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

window.addEventListener('resize', resize);
resize();

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});

window.addEventListener('mousedown', () => {
    isMouseDown = true;
});

window.addEventListener('mouseup', () => {
    isMouseDown = false;
});

window.addEventListener('touchstart', (e) => {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    isMouseDown = true;
});

window.addEventListener('touchend', () => {
    isMouseDown = false;
    mouse.x = null;
    mouse.y = null;
});

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.life = Math.random() * 100 + 100;
        this.maxLife = this.life;
        this.size = Math.random() * 2 + 1;
        this.baseHue = Math.random() * 60 + 180; // Blue/Cyan range
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life--;

        // Mouse interaction
        if (mouse.x !== null && mouse.y !== null) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            // Interaction radius
            if (dist < 200) {
                const angle = Math.atan2(dy, dx);
                const force = isMouseDown ? -0.5 : 0.05; // Repel if clicking, slight attract otherwise
                
                this.vx += Math.cos(angle) * force;
                this.vy += Math.sin(angle) * force;
            }
        }

        // Friction
        this.vx *= 0.96;
        this.vy *= 0.96;

        // Reset if dead or out of bounds
        if (this.life <= 0 || 
            this.x < 0 || this.x > width || 
            this.y < 0 || this.y > height) {
            this.reset();
        }
    }

    draw() {
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        const hue = (this.baseHue + speed * 10) % 360;
        const alpha = this.life / this.maxLife;
        
        ctx.fillStyle = `hsla(${hue}, 70%, 60%, ${alpha})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function init() {
    particles = [];
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
}

function animate() {
    // Fade effect for trails
    ctx.fillStyle = 'rgba(10, 10, 10, 0.15)'; // Low opacity creates trails
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(animate);
}

init();
animate();
