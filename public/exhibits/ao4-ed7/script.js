const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const resetButton = document.getElementById('reset');
const container = document.getElementById('container');

let width, height;
let branches = [];
let mouseX = 0;
let mouseY = 0;

function resize() {
    width = container.clientWidth;
    height = container.clientHeight;
    canvas.width = width;
    canvas.height = height;
}

window.addEventListener('resize', resize);
// Initial resize
resize();

// Track mouse relative to canvas
canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
});

class Branch {
    constructor(x, y, angle, length, depth, hue) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.length = length;
        this.depth = depth;
        this.hue = hue;
        this.growth = 0;
        this.growthSpeed = 2 + Math.random() * 2;
        this.spawned = false;
        this.dead = false;
    }

    update() {
        if (this.growth < this.length) {
            this.growth += this.growthSpeed;
        } else if (!this.spawned && this.depth < 8) {
            this.spawned = true;
            // Spawn 1-3 branches
            const count = Math.floor(Math.random() * 3) + 1;
            for (let i = 0; i < count; i++) {
                const newAngle = this.angle + (Math.random() - 0.5) * 1.5;
                const newLength = this.length * (0.7 + Math.random() * 0.2);
                const endX = this.x + Math.cos(this.angle) * this.length;
                const endY = this.y + Math.sin(this.angle) * this.length;
                
                branches.push(new Branch(
                    endX,
                    endY,
                    newAngle,
                    newLength,
                    this.depth + 1,
                    (this.hue + 15 + Math.random() * 10) % 360
                ));
            }
        }
    }

    draw() {
        // Calculate end point based on current growth
        let currentLen = Math.min(this.growth, this.length);
        let endX = this.x + Math.cos(this.angle) * currentLen;
        let endY = this.y + Math.sin(this.angle) * currentLen;

        // Glitch effect
        // Distance from mouse to branch center
        const centerX = (this.x + endX) / 2;
        const centerY = (this.y + endY) / 2;
        const dist = Math.hypot(mouseX - centerX, mouseY - centerY);
        
        let drawX = this.x;
        let drawY = this.y;
        let drawEndX = endX;
        let drawEndY = endY;
        let drawHue = this.hue;
        let lineWidth = Math.max(0.5, 6 - this.depth);

        if (dist < 150) {
            const intensity = (150 - dist) / 150; // 0 to 1
            const jitter = intensity * 10;
            
            drawX += (Math.random() - 0.5) * jitter;
            drawY += (Math.random() - 0.5) * jitter;
            drawEndX += (Math.random() - 0.5) * jitter * 2;
            drawEndY += (Math.random() - 0.5) * jitter * 2;
            
            drawHue = (drawHue + Math.random() * 100 * intensity) % 360;
            lineWidth += Math.random() * 2 * intensity;
            
            // Randomly don't draw some frames for flicker
            if (Math.random() < 0.1 * intensity) return;
        }

        ctx.strokeStyle = `hsl(${drawHue}, 70%, 50%)`;
        ctx.lineWidth = lineWidth;
        ctx.lineCap = 'round';
        
        ctx.beginPath();
        ctx.moveTo(drawX, drawY);
        ctx.lineTo(drawEndX, drawEndY);
        ctx.stroke();
    }
}

function init() {
    branches = [];
    // Plant initial seeds
    startSeed(width / 2, height);
    startSeed(width * 0.2, height);
    startSeed(width * 0.8, height);
}

function startSeed(x, y) {
    branches.push(new Branch(x, y, -Math.PI / 2, 80 + Math.random() * 40, 0, Math.random() * 360));
}

function animate() {
    // Fade out trails
    ctx.fillStyle = 'rgba(10, 10, 10, 0.2)';
    ctx.fillRect(0, 0, width, height);

    for (let i = branches.length - 1; i >= 0; i--) {
        const b = branches[i];
        b.update();
        b.draw();
        
        // Cleanup huge arrays if needed, but 1000s are fine on modern JS
        if (branches.length > 3000 && b.depth > 6 && b.spawned) {
             // Keep the visual but stop updating? No, just remove old ones if we must.
             // For this demo, let's just let them accumulate, it's a "garden".
             // But if it gets too slow, we can slice.
        }
    }

    requestAnimationFrame(animate);
}

// Interaction
canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    // Plant a seed at click, growing UP
    startSeed(x, height); 
    // Or maybe growing from click point? Let's grow from click point upwards
    branches.push(new Branch(x, y, -Math.PI / 2 + (Math.random() - 0.5), 60, 0, Math.random() * 360));
});

resetButton.addEventListener('click', () => {
    branches = [];
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, width, height);
});

// Start
init();
animate();
