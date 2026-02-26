/**
 * The Recursive Garden
 * A procedurally generated fractal garden.
 * Plants grow from user interaction, following rules of recursion and L-systems.
 */

const canvas = document.getElementById('garden');
const ctx = canvas.getContext('2d');

let plants = [];
let time = 0;

// Resize canvas to fit window
function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// Utility
function randomRange(min, max) {
    return Math.random() * (max - min) + min;
}

class Branch {
    constructor(x, y, angle, length, depth, maxDepth, width, color, speed) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.targetLength = length;
        this.currentLength = 0;
        this.depth = depth;
        this.maxDepth = maxDepth;
        this.width = width;
        this.color = color;
        this.speed = speed;
        this.children = [];
        this.growing = true;
        this.swayOffset = randomRange(0, Math.PI * 2);
        this.swaySpeed = randomRange(0.001, 0.003);
    }

    update(dt) {
        if (this.growing) {
            this.currentLength += this.speed * dt;
            if (this.currentLength >= this.targetLength) {
                this.currentLength = this.targetLength;
                this.growing = false;
                if (this.depth < this.maxDepth) {
                    this.branch();
                }
            }
        }

        // Update children
        for (let child of this.children) {
            child.update(dt);
        }
    }

    branch() {
        const numBranches = Math.floor(randomRange(1, 3.5)); // 1 to 3 branches
        
        for (let i = 0; i < numBranches; i++) {
            const angleOffset = randomRange(-Math.PI / 3, Math.PI / 3);
            const newAngle = this.angle + angleOffset;
            const newLength = this.targetLength * randomRange(0.7, 0.9);
            const newWidth = this.width * 0.7;
            
            // Calculate start position for child based on fully grown parent
            const endX = this.x + Math.cos(this.angle) * this.targetLength;
            const endY = this.y + Math.sin(this.angle) * this.targetLength;

            this.children.push(new Branch(
                endX, 
                endY, 
                newAngle, 
                newLength, 
                this.depth + 1, 
                this.maxDepth, 
                newWidth, 
                this.color,
                this.speed
            ));
        }
    }

    draw(ctx, time) {
        // Sway effect
        const sway = Math.sin(time * this.swaySpeed + this.swayOffset) * 0.05 * (this.depth / this.maxDepth);
        const effectiveAngle = this.angle + sway;

        const endX = this.x + Math.cos(effectiveAngle) * this.currentLength;
        const endY = this.y + Math.sin(effectiveAngle) * this.currentLength;

        ctx.lineWidth = this.width;
        ctx.strokeStyle = this.color;
        ctx.lineCap = 'round';
        
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // Draw children
        // We need to update children's positions because the parent swayed
        for (let child of this.children) {
            child.x = endX;
            child.y = endY;
            child.draw(ctx, time);
        }
        
        // Draw flower/bud at tip if done growing
        if (!this.growing && this.children.length === 0) {
             ctx.fillStyle = this.color;
             ctx.beginPath();
             ctx.arc(endX, endY, 2 + Math.sin(time * 0.005) * 1, 0, Math.PI * 2);
             ctx.fill();
        }
    }
}

class Plant {
    constructor(x, y) {
        this.root = new Branch(
            x, 
            y, 
            -Math.PI / 2, // Up
            randomRange(40, 70), // Initial length
            0, 
            Math.floor(randomRange(4, 7)), // Max depth
            randomRange(3, 6), // Width
            `hsl(${randomRange(100, 200)}, 60%, 70%)`, // Color (Greens/Blues)
            randomRange(0.1, 0.3) // Growth speed
        );
    }

    update(dt) {
        this.root.update(dt);
    }

    draw(ctx, time) {
        this.root.draw(ctx, time);
    }
}

// Interaction
canvas.addEventListener('pointerdown', (e) => {
    plants.push(new Plant(e.clientX, e.clientY));
    if (plants.length > 15) plants.shift(); // Limit total plants
});

// Animation Loop
let lastTime = 0;
function animate(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = timestamp - lastTime;
    lastTime = timestamp;
    time += dt;

    // Fade effect for trails? No, let's clear for crisp lines, maybe slight fade.
    ctx.fillStyle = 'rgba(5, 5, 16, 0.3)'; // Semi-transparent clear for trails
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let plant of plants) {
        plant.update(dt);
        plant.draw(ctx, time);
    }

    requestAnimationFrame(animate);
}

// Start
requestAnimationFrame(animate);

// Initial Seed
plants.push(new Plant(window.innerWidth / 2, window.innerHeight));

