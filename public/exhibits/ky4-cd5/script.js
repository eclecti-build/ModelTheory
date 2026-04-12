const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouse = { x: -1000, y: -1000, active: false };

const config = {
    particleCount: 400,
    baseRadius: 1.5,
    maxRadius: 4,
    colorPalette: ['#4facfe', '#00f2fe', '#f093fb', '#f5576c', '#ff0844', '#ffb199'],
    friction: 0.95,
    ease: 0.05,
    mouseForce: 150
};

class Particle {
    constructor() {
        this.reset();
        this.x = Math.random() * width;
        this.y = Math.random() * height;
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.baseX = this.x;
        this.baseY = this.y;
        this.color = config.colorPalette[Math.floor(Math.random() * config.colorPalette.length)];
        this.radius = config.baseRadius + Math.random() * 2;
        this.targetX = this.x;
        this.targetY = this.y;
    }

    update() {
        if (mouse.active) {
            let dx = mouse.x - this.x;
            let dy = mouse.y - this.y;
            let distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance < config.mouseForce) {
                let force = (config.mouseForce - distance) / config.mouseForce;
                let angle = Math.atan2(dy, dx);
                
                this.targetX = this.x - Math.cos(angle) * force * 50;
                this.targetY = this.y - Math.sin(angle) * force * 50;
            } else {
                this.targetX = this.baseX;
                this.targetY = this.baseY;
            }
        } else {
            this.targetX = this.baseX;
            this.targetY = this.baseY;
        }

        this.vx += (this.targetX - this.x) * config.ease;
        this.vy += (this.targetY - this.y) * config.ease;
        
        this.vx *= config.friction;
        this.vy *= config.friction;
        
        this.x += this.vx;
        this.y += this.vy;
        
        // Wrap around slowly to create drift
        this.baseX += (Math.random() - 0.5) * 0.5;
        this.baseY += (Math.random() - 0.5) * 0.5;
        
        if (this.baseX < 0) this.baseX = width;
        if (this.baseX > width) this.baseX = 0;
        if (this.baseY < 0) this.baseY = height;
        if (this.baseY > height) this.baseY = 0;
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.closePath();
    }
}

function init() {
    resize();
    particles = [];
    for (let i = 0; i < config.particleCount; i++) {
        particles.push(new Particle());
    }
    animate();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

function animate() {
    ctx.fillStyle = 'rgba(5, 5, 16, 0.2)';
    ctx.fillRect(0, 0, width, height);
    
    particles.forEach(p => {
        p.update();
        p.draw();
    });
    
    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});

window.addEventListener('touchmove', (e) => {
    if (e.touches.length > 0) {
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
        mouse.active = true;
    }
}, { passive: true });

window.addEventListener('mouseleave', () => {
    mouse.active = false;
});

window.addEventListener('touchend', () => {
    mouse.active = false;
});

init();
