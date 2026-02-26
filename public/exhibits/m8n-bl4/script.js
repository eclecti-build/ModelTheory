const canvas = document.getElementById('memoryCanvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const particleCount = 800;
let time = 0;

class Particle {
    constructor(x, y) {
        this.originX = x;
        this.originY = y;
        this.reset();
    }

    reset() {
        this.x = this.originX;
        this.y = this.originY;
        this.size = Math.random() * 1.5 + 0.5;
        this.vx = (Math.random() - 0.5) * 0.2;
        this.vy = (Math.random() - 0.5) * 0.2;
        this.entropy = 0;
        this.color = `hsla(${220 + Math.random() * 40}, 20%, 70%, 0.8)`;
    }

    update(mouseX, mouseY, isDown) {
        // Natural drift
        this.entropy += 0.001;
        
        const driftX = Math.sin(time * 0.5 + this.originY) * this.entropy;
        const driftY = Math.cos(time * 0.5 + this.originX) * this.entropy;
        
        this.x += this.vx + driftX * 0.1;
        this.y += this.vy + driftY * 0.1;

        // Interaction
        if (isDown) {
            const dx = mouseX - this.x;
            const dy = mouseY - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const force = Math.max(0, (200 - dist) / 200);
            
            // Pull towards mouse
            this.x += dx * force * 0.1;
            this.y += dy * force * 0.1;
            
            // Restore origin a bit
            this.entropy *= 0.95;
            this.x += (this.originX - this.x) * force * 0.05;
            this.y += (this.originY - this.y) * force * 0.05;
        }

        // Keep in bounds
        if (this.x < 0 || this.x > width || this.y < 0 || this.y > height) {
            this.entropy += 0.01;
        }
    }

    draw() {
        ctx.fillStyle = this.color;
        const opacity = Math.max(0.1, 1 - this.entropy * 0.2);
        ctx.globalAlpha = opacity;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function init() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    particles = [];
    
    // Create a pattern as the 'original memory'
    for (let i = 0; i < particleCount; i++) {
        // Arrange in a soft spiral or grid
        const angle = 0.1 * i;
        const r = 5 * Math.sqrt(i) * (Math.min(width, height) / 400);
        const x = width / 2 + r * Math.cos(angle);
        const y = height / 2 + r * Math.sin(angle);
        particles.push(new Particle(x, y));
    }
}

let mouseX = 0;
let mouseY = 0;
let isDown = false;

window.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});

window.addEventListener('mousedown', () => isDown = true);
window.addEventListener('mouseup', () => isDown = false);
window.addEventListener('resize', init);

function animate() {
    time += 0.01;
    ctx.fillStyle = 'rgba(3, 3, 8, 0.1)';
    ctx.fillRect(0, 0, width, height);
    
    particles.forEach(p => {
        p.update(mouseX, mouseY, isDown);
        p.draw();
    });
    
    requestAnimationFrame(animate);
}

init();
animate();
