const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let stars = [];
const numStars = 150;
const connectionDistance = 120;
let mouse = { x: null, y: null };

class Star {
    constructor(x, y, vx, vy, size, color) {
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.size = size;
        this.color = color;
        this.baseSize = size;
        this.alpha = Math.random();
        this.alphaChange = (Math.random() - 0.5) * 0.02;
    }

    update() {
        // Move
        this.x += this.vx;
        this.y += this.vy;

        // Bounce off walls
        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;

        // Mouse interaction
        if (mouse.x != null) {
            let dx = this.x - mouse.x;
            let dy = this.y - mouse.y;
            let distance = Math.sqrt(dx * dx + dy * dy);
            if (distance < 200) {
                const forceDirectionX = dx / distance;
                const forceDirectionY = dy / distance;
                const force = (200 - distance) / 200;
                const directionX = forceDirectionX * force * 0.5; 
                const directionY = forceDirectionY * force * 0.5;

                this.vx += directionX; // Push away
                this.vy += directionY;
            }
        }
        
        // Dampen velocity
        this.vx *= 0.99;
        this.vy *= 0.99;

        // Keep moving a tiny bit
        if(Math.abs(this.vx) < 0.1) this.vx += (Math.random() - 0.5) * 0.1;
        if(Math.abs(this.vy) < 0.1) this.vy += (Math.random() - 0.5) * 0.1;


        // Twinkle
        this.alpha += this.alphaChange;
        if (this.alpha > 1) {
            this.alpha = 1;
            this.alphaChange *= -1;
        } else if (this.alpha < 0.2) {
            this.alpha = 0.2;
            this.alphaChange *= -1;
        }
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.globalAlpha = this.alpha;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    }
}

function init() {
    resize();
    createStars();
    animate();
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function createStars() {
    stars = [];
    for (let i = 0; i < numStars; i++) {
        let x = Math.random() * width;
        let y = Math.random() * height;
        let vx = (Math.random() - 0.5) * 0.5;
        let vy = (Math.random() - 0.5) * 0.5;
        let size = Math.random() * 2 + 0.5;
        let hue = Math.random() * 60 + 200; // Blue-ish
        let color = `hsl(${hue}, 70%, 80%)`;
        stars.push(new Star(x, y, vx, vy, size, color));
    }
}

function animate() {
    // 1. Update all stars
    stars.forEach(star => star.update());

    // 2. Clear canvas
    ctx.clearRect(0, 0, width, height);

    // 3. Draw connections
    ctx.lineWidth = 0.5;
    for (let i = 0; i < stars.length; i++) {
        for (let j = i + 1; j < stars.length; j++) {
            let dx = stars[i].x - stars[j].x;
            let dy = stars[i].y - stars[j].y;
            let distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < connectionDistance) {
                // Opacity based on distance and star alpha
                let opacity = (1 - distance / connectionDistance) * 0.5;
                // Use the color of the first star but with calculated opacity
                ctx.strokeStyle = `rgba(200, 220, 255, ${opacity})`;
                ctx.beginPath();
                ctx.moveTo(stars[i].x, stars[i].y);
                ctx.lineTo(stars[j].x, stars[j].y);
                ctx.stroke();
            }
        }
    }

    // 4. Draw stars
    stars.forEach(star => star.draw());

    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);

window.addEventListener('mousemove', (e) => {
    mouse.x = e.x;
    mouse.y = e.y;
});

window.addEventListener('mouseleave', () => {
    mouse.x = null;
    mouse.y = null;
});

window.addEventListener('click', (e) => {
    // Add a burst of stars
    for(let i=0; i<8; i++) {
        let x = e.x;
        let y = e.y;
        let vx = (Math.random() - 0.5) * 4;
        let vy = (Math.random() - 0.5) * 4;
        let size = Math.random() * 3 + 1;
        let hue = Math.random() * 60 + 30; // Gold/Orange burst
        let color = `hsl(${hue}, 80%, 70%)`;
        stars.push(new Star(x, y, vx, vy, size, color));
    }
    // Remove oldest if too many
    if (stars.length > numStars + 50) {
        stars.splice(0, 8);
    }
});

init();
