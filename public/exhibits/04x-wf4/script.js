const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let particles = [];
const particleCount = 2000;
let hue = 0;

const mouse = {
    x: null,
    y: null,
    radius: 100
}

window.addEventListener('resize', function(){
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    width = canvas.width;
    height = canvas.height;
    init();
});

window.addEventListener('mousemove', function(e){
    mouse.x = e.x;
    mouse.y = e.y;
});

// Simple vector math helper
class Particle {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = 0;
        this.vy = 0;
        this.size = Math.random() * 2 + 1;
        this.color = 'hsl(' + hue + ', 100%, 50%)';
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
    }

    update() {
        // Flow field logic
        // Calculate an angle based on position
        const angle = (Math.cos(this.x * 0.005) + Math.sin(this.y * 0.005)) * 5;
        
        this.vx += Math.cos(angle) * 0.1;
        this.vy += Math.sin(angle) * 0.1;

        // Mouse interaction
        if (mouse.x != null) {
            let dx = mouse.x - this.x;
            let dy = mouse.y - this.y;
            let distance = Math.sqrt(dx*dx + dy*dy);
            if (distance < mouse.radius) {
                const forceDirectionX = dx / distance;
                const forceDirectionY = dy / distance;
                const force = (mouse.radius - distance) / mouse.radius;
                const directionX = forceDirectionX * force * 5; // Strength
                const directionY = forceDirectionY * force * 5;

                this.vx -= directionX;
                this.vy -= directionY;
            }
        }

        // Apply velocity
        this.x += this.vx;
        this.y += this.vy;

        // Friction
        this.vx *= 0.95;
        this.vy *= 0.95;

        // Hue cycling
        this.color = 'hsl(' + (hue + (this.x + this.y)*0.05) + ', 100%, 50%)';

        // Wrap around screen
        if (this.x > width) this.x = 0;
        if (this.x < 0) this.x = width;
        if (this.y > height) this.y = 0;
        if (this.y < 0) this.y = height;
    }
}

function init() {
    particles = [];
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    for (let i = 0; i < particleCount; i++){
        particles.push(new Particle());
    }
}

function animate() {
    // Trail effect
    ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
    ctx.fillRect(0, 0, width, height);
    
    for (let i = 0; i < particles.length; i++){
        particles[i].update();
        particles[i].draw();
    }
    hue += 0.5;
    requestAnimationFrame(animate);
}

init();
animate();
