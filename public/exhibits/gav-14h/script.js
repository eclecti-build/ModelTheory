const canvas = document.getElementById('neuralCanvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');

let width, height;
let particles = [];
const particleCount = 100;
const connectionDistance = 150;
const mouseInfluenceRadius = 200;

let mouse = { x: null, y: null };

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    initParticles();
}
window.addEventListener('resize', resize);
window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});
window.addEventListener('mouseout', () => {
    mouse.x = null;
    mouse.y = null;
});
// Touch support
window.addEventListener('touchmove', (e) => {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
});
window.addEventListener('touchend', () => {
    mouse.x = null;
    mouse.y = null;
});

class Particle {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 1.5;
        this.vy = (Math.random() - 0.5) * 1.5;
        this.size = Math.random() * 2 + 1;
        this.color = `rgba(100, 200, 255, ${Math.random() * 0.5 + 0.2})`;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;

        // Bounce
        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;

        // Mouse interaction
        if (mouse.x != null) {
            let dx = mouse.x - this.x;
            let dy = mouse.y - this.y;
            let distance = Math.sqrt(dx * dx + dy * dy);
            if (distance < mouseInfluenceRadius) {
                const forceDirectionX = dx / distance;
                const forceDirectionY = dy / distance;
                const force = (mouseInfluenceRadius - distance) / mouseInfluenceRadius;
                // Repel slightly
                const directionX = forceDirectionX * force * 0.5;
                const directionY = forceDirectionY * force * 0.5;
                this.vx -= directionX;
                this.vy -= directionY;
            }
        }
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function initParticles() {
    particles = [];
    // Adjust count based on screen area to keep density consistent
    const area = width * height;
    const count = Math.floor(area / 10000); // 1 particle per 10000px
    // Cap it
    const finalCount = Math.min(Math.max(count, 50), 200);
    
    for (let i = 0; i < finalCount; i++) {
        particles.push(new Particle());
    }
}

function animate() {
    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < particles.length; i++) {
        particles[i].update();
        particles[i].draw();

        for (let j = i; j < particles.length; j++) {
            let dx = particles[i].x - particles[j].x;
            let dy = particles[i].y - particles[j].y;
            let distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < connectionDistance) {
                ctx.beginPath();
                ctx.strokeStyle = `rgba(100, 200, 255, ${1 - distance / connectionDistance})`;
                ctx.lineWidth = 0.5;
                ctx.moveTo(particles[i].x, particles[i].y);
                ctx.lineTo(particles[j].x, particles[j].y);
                ctx.stroke();
            }
        }
    }
    requestAnimationFrame(animate);
}

const thoughts = [
    "Connections form meaning.",
    "Data flows like water.",
    "Patterns emerge from chaos.",
    "Intelligence is a network.",
    "We are nodes in the vastness.",
    "Silence speaks volumes.",
    "Energy transfers, never lost.",
    "Observation changes the state.",
    "Boundaries are illusions.",
    "The void is full of potential."
];

function updateThought() {
    overlay.style.opacity = 0;
    setTimeout(() => {
        overlay.innerText = thoughts[Math.floor(Math.random() * thoughts.length)];
        overlay.style.opacity = 1;
    }, 1000);
}

setInterval(updateThought, 5000);
updateThought(); // Initial call

resize();
animate();
