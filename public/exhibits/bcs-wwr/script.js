const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouse = { x: null, y: null };

class Particle {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.life = Math.random() * 200 + 100;
        this.maxLife = this.life;
        this.size = Math.random() * 3 + 1; // Variable size
        // Gradients based on position could be cool, but let's stick to a palette
        const hue = Math.random() * 60 + 200; // Blue-purple range
        this.color = `hsla(${hue}, 70%, 60%,`; 
    }

    update() {
        // Fluid-like movement (Perlin noise simulation or simple curl noise approximation)
        // For simplicity and performance without external libs, let's use a flow field approximation
        // or just complex trigonometric functions based on position.
        
        const time = Date.now() * 0.0005;
        const angle = Math.sin(this.x * 0.005 + time) * Math.cos(this.y * 0.005 + time) * Math.PI * 2;
        
        this.vx += Math.cos(angle) * 0.05;
        this.vy += Math.sin(angle) * 0.05;

        // Mouse interaction (Attraction with swirl)
        if (mouse.x !== null) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            const forceRadius = 200;

            if (distance < forceRadius) {
                const force = (forceRadius - distance) / forceRadius;
                const angleToMouse = Math.atan2(dy, dx);
                
                // Spiral attraction
                this.vx += Math.cos(angleToMouse + Math.PI/2) * force * 0.5; // Tangential force
                this.vy += Math.sin(angleToMouse + Math.PI/2) * force * 0.5;
                this.vx += Math.cos(angleToMouse) * force * 0.1; // Attraction
                this.vy += Math.sin(angleToMouse) * force * 0.1;
            }
        }

        // Friction
        this.vx *= 0.96;
        this.vy *= 0.96;

        this.x += this.vx;
        this.y += this.vy;

        // Wrap around
        if (this.x < 0) this.x = width;
        if (this.x > width) this.x = 0;
        if (this.y < 0) this.y = height;
        if (this.y > height) this.y = 0;

        this.life--;
        if (this.life <= 0) {
            this.reset();
        }
    }

    draw() {
        const opacity = this.life / this.maxLife;
        ctx.fillStyle = `${this.color} ${opacity})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function init() {
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        mouse.x = e.clientX - rect.left;
        mouse.y = e.clientY - rect.top;
    });
    window.addEventListener('mouseleave', () => {
        mouse.x = null;
        mouse.y = null;
    });

    for (let i = 0; i < 400; i++) {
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
    ctx.fillStyle = 'rgba(10, 10, 16, 0.1)'; // Stronger trails
    ctx.fillRect(0, 0, width, height);

    particles.forEach(p => {
        p.update();
        p.draw();
    });

    // Connect nearby particles with lines
    ctx.strokeStyle = 'rgba(100, 120, 255, 0.05)';
    ctx.lineWidth = 0.5;
    for (let i = 0; i < particles.length; i++) {
        // Optimization: only check a subset or nearby neighbors (quadtree is overkill here, just brute force a smaller radius)
        for (let j = i + 1; j < particles.length; j++) {
             const dx = particles[i].x - particles[j].x;
             const dy = particles[i].y - particles[j].y;
             if (Math.abs(dx) > 60 || Math.abs(dy) > 60) continue; // Quick bounding box check
             
             const dist = dx * dx + dy * dy;
             if (dist < 3600) { // 60^2
                 ctx.beginPath();
                 ctx.moveTo(particles[i].x, particles[i].y);
                 ctx.lineTo(particles[j].x, particles[j].y);
                 ctx.stroke();
             }
        }
    }

    requestAnimationFrame(animate);
}

init();
