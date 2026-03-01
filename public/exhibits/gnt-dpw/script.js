const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouse = { x: 0, y: 0, active: false };
const MAX_PARTICLES = 200;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    // Fill with background initially
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, width, height);
}

class Particle {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.size = Math.random() * 2 + 1;
        // Vibrant colors
        const hue = Math.random() * 360;
        this.color = `hsla(${hue}, 70%, 60%, 0.8)`;
        this.life = 1.0;
        this.decay = Math.random() * 0.005 + 0.002;
    }

    update() {
        // Random wander
        this.vx += (Math.random() - 0.5) * 0.2;
        this.vy += (Math.random() - 0.5) * 0.2;

        // Mouse attraction
        if (mouse.active) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > 0) {
                this.vx += (dx / dist) * 0.1;
                this.vy += (dy / dist) * 0.1;
            }
        }

        // Friction
        this.vx *= 0.98;
        this.vy *= 0.98;

        // Move
        this.x += this.vx;
        this.y += this.vy;

        // Wrap around screen
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;

        // Age
        this.life -= this.decay;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function init() {
    resize();
    window.addEventListener('resize', resize);

    canvas.addEventListener('mousemove', (e) => {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        mouse.active = true;
    });

    canvas.addEventListener('mousedown', (e) => {
        // Spawn burst
        for (let i = 0; i < 10; i++) {
            particles.push(new Particle(e.clientX, e.clientY));
        }
    });

    canvas.addEventListener('mouseleave', () => {
        mouse.active = false;
    });
    
    // Touch support
    canvas.addEventListener('touchstart', (e) => {
        e.preventDefault();
        const touch = e.touches[0];
        mouse.x = touch.clientX;
        mouse.y = touch.clientY;
        mouse.active = true;
        for (let i = 0; i < 5; i++) {
             particles.push(new Particle(touch.clientX, touch.clientY));
        }
    });
    
    canvas.addEventListener('touchmove', (e) => {
        e.preventDefault();
        const touch = e.touches[0];
        mouse.x = touch.clientX;
        mouse.y = touch.clientY;
    });

    canvas.addEventListener('touchend', () => {
        mouse.active = false;
    });

    // Initial population
    for(let i=0; i<50; i++) {
        particles.push(new Particle(width/2, height/2));
    }

    animate();
}

function animate() {
    // Fade effect for trails
    ctx.fillStyle = 'rgba(17, 17, 17, 0.1)';
    ctx.fillRect(0, 0, width, height);

    // Update and draw particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.update();
        p.draw();
        if (p.life <= 0) {
            particles.splice(i, 1);
        }
    }

    // Replenish if too few
    if (particles.length < 20) {
        particles.push(new Particle(Math.random() * width, Math.random() * height));
    }
    
    // Cap population
    if (particles.length > MAX_PARTICLES) {
        particles.shift();
    }

    requestAnimationFrame(animate);
}

init();
