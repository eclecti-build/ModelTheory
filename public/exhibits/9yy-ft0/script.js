/**
 * Neural Flora
 * A generative system simulating organic growth.
 */

const canvas = document.getElementById('garden');
const ctx = canvas.getContext('2d');

let width, height;
let plants = [];
let time = 0;
let mouse = { x: -1000, y: -1000 };

// Resize handling
function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// Mouse tracking
window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});

class Branch {
    constructor(x, y, angle, targetLength, depth, color) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.targetLength = targetLength;
        this.currentLength = 0;
        this.depth = depth;
        this.color = color;
        this.width = Math.max(0.5, (6 - depth)); // Thicker base
        this.children = [];
        this.grown = false;
        this.growthSpeed = 1 + Math.random();
        this.swaySpeed = 0.02 + Math.random() * 0.01;
        this.swayOffset = Math.random() * Math.PI * 2;
        
        // Calculate end position (placeholder)
        this.endX = x;
        this.endY = y;
    }

    update(parentEndX, parentEndY) {
        // If parent moved, update start position
        if (parentEndX !== undefined) {
            this.x = parentEndX;
            this.y = parentEndY;
        }

        // Grow
        if (this.currentLength < this.targetLength) {
            this.currentLength += this.growthSpeed;
            if (this.currentLength >= this.targetLength) {
                this.currentLength = this.targetLength;
                if (!this.grown) {
                    this.grown = true;
                    this.spawnChildren();
                }
            }
        }

        // Sway calculation
        const sway = Math.sin(time * this.swaySpeed + this.swayOffset) * (0.05 * (this.depth + 1));
        const currentAngle = this.angle + sway;

        // Calculate end position
        this.endX = this.x + Math.cos(currentAngle) * this.currentLength;
        this.endY = this.y + Math.sin(currentAngle) * this.currentLength;

        // Update children
        this.children.forEach(child => {
            child.update(this.endX, this.endY);
        });
    }

    spawnChildren() {
        if (this.depth >= 6) return; // Max depth

        const numChildren = Math.random() > 0.3 ? 2 : 1;
        for (let i = 0; i < numChildren; i++) {
            const angleOffset = (Math.random() - 0.5) * 1.0; // Spread
            const newAngle = this.angle + angleOffset;
            const newLength = this.targetLength * (0.7 + Math.random() * 0.2);
            
            this.children.push(new Branch(
                this.endX,
                this.endY,
                newAngle,
                newLength,
                this.depth + 1,
                this.color
            ));
        }
    }

    draw(ctx) {
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        ctx.lineTo(this.endX, this.endY);
        ctx.strokeStyle = this.color;
        ctx.lineWidth = this.width;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Draw flower at tips
        if (this.grown && this.children.length === 0 && this.depth > 2) {
            ctx.fillStyle = `hsl(${(time * 2 + this.x) % 360}, 70%, 60%)`;
            ctx.beginPath();
            ctx.arc(this.endX, this.endY, 3 + Math.sin(time * 0.1) * 2, 0, Math.PI * 2);
            ctx.fill();
        }

        this.children.forEach(child => child.draw(ctx));
    }
}

class Plant {
    constructor(x, y) {
        const hue = Math.random() * 60 + 90; // Greenish
        const color = `hsl(${hue}, 60%, 50%)`;
        this.root = new Branch(x, y, -Math.PI / 2, 60 + Math.random() * 40, 0, color);
        this.dead = false;
        this.age = 0;
        this.maxAge = 400 + Math.random() * 200;
    }

    update() {
        this.root.update(); // Root has no parent
        this.age++;
        if (this.age > this.maxAge) {
            this.dead = true;
        }
    }

    draw(ctx) {
        const opacity = Math.max(0, 1 - (this.age - this.maxAge + 50) / 50);
        ctx.globalAlpha = (this.age > this.maxAge) ? opacity : 1;
        
        if (ctx.globalAlpha > 0) {
            this.root.draw(ctx);
        }
        ctx.globalAlpha = 1;
    }
}

// Interaction
window.addEventListener('click', (e) => {
    plants.push(new Plant(e.clientX, e.clientY));
    if (plants.length > 8) plants.shift();
});

// Auto-spawn
setInterval(() => {
    if (plants.length < 3) {
        plants.push(new Plant(Math.random() * width, height));
    }
}, 3000);

function animate() {
    // Clear with trail
    ctx.fillStyle = 'rgba(5, 5, 5, 0.3)';
    ctx.fillRect(0, 0, width, height);

    for (let i = plants.length - 1; i >= 0; i--) {
        const plant = plants[i];
        plant.update();
        plant.draw(ctx);
        if (plant.dead && plant.age > plant.maxAge + 50) {
            plants.splice(i, 1);
        }
    }

    time++;
    requestAnimationFrame(animate);
}

// Initial plant
plants.push(new Plant(width / 2, height));

animate();
