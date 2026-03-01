// Echoes of the Void
// A generative particle system.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
let mouse = { x: -100, y: -100 };

// Particle class
class Particle {
    constructor(x, y, hue, size, vx, vy) {
        this.x = x;
        this.y = y;
        this.size = size || Math.random() * 3 + 1;
        this.hue = hue || Math.random() * 60 + 200; // Blue/Purple range
        this.vx = vx || (Math.random() - 0.5) * 2;
        this.vy = vy || (Math.random() - 0.5) * 2;
        this.life = 1.0;
        this.decay = Math.random() * 0.015 + 0.005;
        this.echoChance = 0.02; // Chance to split
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= this.decay;

        // Bounce off walls gently
        if (this.x < 0 || this.x > width) this.vx *= -0.8;
        if (this.y < 0 || this.y > height) this.vy *= -0.8;

        // Echo effect
        if (this.life > 0.2 && Math.random() < this.echoChance) {
            this.split();
        }
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size * this.life, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${this.hue}, 80%, 60%, ${this.life})`;
        ctx.fill();
    }

    split() {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 0.5;
        const newVx = Math.cos(angle) * speed;
        const newVy = Math.sin(angle) * speed;
        
        // Add a smaller, fainter echo particle
        const echo = new Particle(
            this.x, 
            this.y, 
            this.hue + 20, // Shift hue slightly
            this.size * 0.6, 
            this.vx + newVx, 
            this.vy + newVy
        );
        echo.life = this.life * 0.8; // Start with less life
        echo.decay = this.decay * 1.5; // Fade faster
        echo.echoChance = 0; // Echoes don't echo
        
        // Add directly to the main array (will be processed next frame)
        particles.push(echo);
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function init() {
    resize();
    window.addEventListener('resize', resize);
    
    // Mouse interaction
    window.addEventListener('mousemove', (e) => {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        
        // Spawn particles on move
        for(let i = 0; i < 3; i++) {
            spawn(mouse.x, mouse.y);
        }
    });

    window.addEventListener('touchmove', (e) => {
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
        for(let i = 0; i < 3; i++) {
            spawn(mouse.x, mouse.y);
        }
    });

    // Click to pulse
    window.addEventListener('click', (e) => {
        pulse(e.clientX, e.clientY);
    });
}

function spawn(x, y) {
    particles.push(new Particle(x, y));
}

function pulse(x, y) {
    for (let i = 0; i < 50; i++) {
        const angle = (Math.PI * 2 / 50) * i;
        const speed = Math.random() * 3 + 2;
        const vx = Math.cos(angle) * speed;
        const vy = Math.sin(angle) * speed;
        particles.push(new Particle(x, y, Math.random() * 60 + 300, 4, vx, vy));
    }
}

function animate() {
    // Fade out previous frame for trails
    ctx.fillStyle = 'rgba(13, 13, 13, 0.2)';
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

    requestAnimationFrame(animate);
}

init();
animate();
