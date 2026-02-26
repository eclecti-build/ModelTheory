const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let particles = [];
let mouse = { x: null, y: null };
const particleCount = 100;
const connectionDistance = 150;
const mouseForceDistance = 150;

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * canvas.width;
        this.y = Math.random() * canvas.height;
        this.vx = (Math.random() - 0.5) * 0.8;
        this.vy = (Math.random() - 0.5) * 0.8;
        this.radius = Math.random() * 2 + 1;
        this.originalRadius = this.radius;
        this.pulse = 0;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;

        // Wrap around
        if (this.x < 0) this.x = canvas.width;
        if (this.x > canvas.width) this.x = 0;
        if (this.y < 0) this.y = canvas.height;
        if (this.y > canvas.height) this.y = 0;

        // Mouse influence
        if (mouse.x !== null && mouse.y !== null) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < mouseForceDistance) {
                const force = (mouseForceDistance - distance) / mouseForceDistance;
                this.vx -= dx * force * 0.02;
                this.vy -= dy * force * 0.02;
                this.radius = this.originalRadius + force * 2;
            } else {
                this.radius = this.originalRadius;
            }
        }

        // Friction
        this.vx *= 0.98;
        this.vy *= 0.98;

        // Pulse decay
        if (this.pulse > 0) {
            this.pulse -= 0.02;
        } else {
            this.pulse = 0;
        }
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius + this.pulse * 5, 0, Math.PI * 2);
        const opacity = 0.3 + this.pulse * 0.7;
        ctx.fillStyle = `rgba(232, 232, 237, ${opacity})`;
        ctx.fill();
    }
}

function init() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    particles = [];
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
}

function connect() {
    for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
            const dx = particles[i].x - particles[j].x;
            const dy = particles[i].y - particles[j].y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < connectionDistance) {
                const opacity = 1 - (distance / connectionDistance);
                ctx.beginPath();
                ctx.strokeStyle = `rgba(232, 232, 237, ${opacity * 0.15})`;
                ctx.lineWidth = 1;
                ctx.moveTo(particles[i].x, particles[i].y);
                ctx.lineTo(particles[j].x, particles[j].y);
                ctx.stroke();
            }
        }
    }
}

function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Draw connections first
    connect();

    // Update and draw particles
    particles.forEach(p => {
        p.update();
        p.draw();
    });

    requestAnimationFrame(animate);
}

window.addEventListener('resize', init);

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});

window.addEventListener('mouseout', () => {
    mouse.x = null;
    mouse.y = null;
});

window.addEventListener('mousedown', (e) => {
    particles.forEach(p => {
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance < mouseForceDistance * 2) {
            const force = (mouseForceDistance * 2 - distance) / (mouseForceDistance * 2);
            p.pulse = force;
            p.vx += dx * force * 0.1;
            p.vy += dy * force * 0.1;
        }
    });
});

init();
animate();
