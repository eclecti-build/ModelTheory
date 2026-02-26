const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const instruction = document.getElementById('instruction');

let particles = [];
let hue = 0;
let mouse = { x: undefined, y: undefined };

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// Mouse interaction
canvas.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    
    // Create trail
    for (let i = 0; i < 3; i++) {
        particles.push(new Particle());
    }
    
    hideInstruction();
});

canvas.addEventListener('mouseleave', () => {
    mouse.x = undefined;
    mouse.y = undefined;
});

// Keyboard interaction
window.addEventListener('keydown', (e) => {
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    
    // Burst from center
    for (let i = 0; i < 10; i++) {
        particles.push(new Particle(cx, cy));
    }
    
    hideInstruction();
});

function hideInstruction() {
    if (instruction.style.opacity !== '0') {
        instruction.style.opacity = '0';
        // Remove from flow after transition
        setTimeout(() => {
            instruction.style.display = 'none';
        }, 2000);
    }
}

class Particle {
    constructor(x, y) {
        // Use provided coordinates, or mouse coordinates, or random
        if (x !== undefined && y !== undefined) {
            this.x = x;
            this.y = y;
        } else if (mouse.x !== undefined && mouse.y !== undefined) {
            this.x = mouse.x;
            this.y = mouse.y;
        } else {
            this.x = Math.random() * canvas.width;
            this.y = Math.random() * canvas.height;
        }
        
        this.x += (Math.random() - 0.5) * 10; // Jitter
        this.y += (Math.random() - 0.5) * 10;
        
        this.size = Math.random() * 10 + 2;
        this.speedX = Math.random() * 3 - 1.5;
        this.speedY = Math.random() * 3 - 1.5;
        
        this.color = 'hsl(' + hue + ', 100%, 50%)';
        this.life = 100;
    }

    update() {
        this.x += this.speedX;
        this.y += this.speedY;
        
        // Shrink
        if (this.size > 0.1) this.size -= 0.1;
        
        this.life--;
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

function handleParticles() {
    for (let i = 0; i < particles.length; i++) {
        particles[i].update();
        particles[i].draw();
        
        if (particles[i].size <= 0.3 || particles[i].life <= 0) {
            particles.splice(i, 1);
            i--;
        }
    }
}

function animate() {
    // Clear with fade effect for trails
    ctx.fillStyle = 'rgba(5, 5, 16, 0.2)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    handleParticles();
    
    hue += 2; // Cycle colors faster
    requestAnimationFrame(animate);
}

animate();
