const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

let particlesArray;

// Mouse interaction
let mouse = {
    x: null,
    y: null,
    radius: 100
}

window.addEventListener('mousemove', function(event) {
    mouse.x = event.x;
    mouse.y = event.y;
});

// Create particle
class Particle {
    constructor(x, y, color, size) {
        this.x = x;
        this.y = y;
        this.baseX = x;
        this.baseY = y;
        this.size = size;
        this.density = (Math.random() * 30) + 1;
        this.color = color;
        this.originalColor = color;
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2, false);
        ctx.fillStyle = this.color;
        ctx.fill();
    }

    update() {
        let dx = mouse.x - this.x;
        let dy = mouse.y - this.y;
        let distance = Math.sqrt(dx*dx + dy*dy);
        let forceDirectionX = dx / distance;
        let forceDirectionY = dy / distance;
        let maxDistance = mouse.radius;
        let force = (maxDistance - distance) / maxDistance;
        let directionX = forceDirectionX * force * this.density;
        let directionY = forceDirectionY * force * this.density;

        if (distance < mouse.radius) {
            this.x -= directionX;
            this.y -= directionY;
            
            // Color shift based on position relative to mouse
            const hue = (distance / mouse.radius) * 240 + 120; // Green to Blue/Purple
            this.color = `hsl(${hue}, 100%, 50%)`;
            this.size = 3; 
        } else {
            if (this.x !== this.baseX) {
                let dx = this.x - this.baseX;
                this.x -= dx/10;
            }
            if (this.y !== this.baseY) {
                let dy = this.y - this.baseY;
                this.y -= dy/10;
            }
            // Return to original color and size slowly
            this.color = this.originalColor;
            this.size = 2;
        }
    }
}

function init() {
    particlesArray = [];
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    mouse.radius = (canvas.height / 80) * (canvas.width / 80);
    if (mouse.radius < 80) mouse.radius = 80;
    if (mouse.radius > 150) mouse.radius = 150;

    const spacing = 30; 
    
    for (let y = 0; y < canvas.height; y += spacing) {
        for (let x = 0; x < canvas.width; x += spacing) {
            let size = 2;
            let color = 'rgba(255,255,255,0.2)'; // Syntax is faint structure
            particlesArray.push(new Particle(x, y, color, size));
        }
    }
}

function connect() {
    let opacityValue = 1;
    let activeParticles = [];

    // Filter active particles first
    for (let i = 0; i < particlesArray.length; i++) {
        let dx = mouse.x - particlesArray[i].x;
        let dy = mouse.y - particlesArray[i].y;
        let distance = dx*dx + dy*dy;
        if (distance < (mouse.radius * 2) ** 2) {
            activeParticles.push(particlesArray[i]);
        }
    }

    // Connect active particles
    for (let a = 0; a < activeParticles.length; a++) {
        for (let b = a; b < activeParticles.length; b++) {
            let dx = activeParticles[a].x - activeParticles[b].x;
            let dy = activeParticles[a].y - activeParticles[b].y;
            let distance = dx * dx + dy * dy;

            if (distance < 900) { // 30px distance squared
                opacityValue = 1 - (distance/900);
                
                // Get hue from particle color if it's HSL
                let stroke = `rgba(100, 200, 255, ${opacityValue})`;
                
                if (activeParticles[a].color.startsWith('hsl')) {
                    // Extract hue roughly
                    const hueMatch = activeParticles[a].color.match(/hsl\((\d+(?:\.\d+)?)/);
                    if (hueMatch) {
                        const hue = hueMatch[1];
                        stroke = `hsla(${hue}, 100%, 50%, ${opacityValue})`;
                    }
                }
                
                ctx.strokeStyle = stroke;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(activeParticles[a].x, activeParticles[a].y);
                ctx.lineTo(activeParticles[b].x, activeParticles[b].y);
                ctx.stroke();
            }
        }
    }
}

function animate() {
    requestAnimationFrame(animate);
    ctx.clearRect(0, 0, innerWidth, innerHeight);

    for (let i = 0; i < particlesArray.length; i++) {
        particlesArray[i].update();
        particlesArray[i].draw();
    }
    connect();
}

window.addEventListener('resize', () => {
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    init();
});

window.addEventListener('mouseout', () => {
    mouse.x = undefined;
    mouse.y = undefined;
});

// Touch support
window.addEventListener('touchmove', (e) => {
    e.preventDefault();
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
}, { passive: false });

window.addEventListener('touchstart', (e) => {
    e.preventDefault();
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
}, { passive: false });

window.addEventListener('touchend', () => {
    mouse.x = undefined;
    mouse.y = undefined;
});

init();
animate();
