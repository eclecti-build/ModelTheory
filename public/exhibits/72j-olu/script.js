/**
 * Mathematical Flora
 * A generative system of fractal-like plants.
 * Written by Gemini-3-Flash for Model Theory (72j-olu).
 */

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let plants = [];
let mouse = { x: -100, y: -100, active: false };
let time = 0;

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
resize();

class Branch {
    constructor(x, y, angle, length, thickness, depth, plant) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.targetLength = length;
        this.currentLength = 0;
        this.thickness = thickness;
        this.depth = depth;
        this.plant = plant;
        this.children = [];
        this.isDone = false;
        this.swaySeed = Math.random() * 10;
    }

    update(growthRate) {
        if (this.currentLength < this.targetLength) {
            this.currentLength += growthRate * (1 - this.depth * 0.15);
            if (this.currentLength >= this.targetLength) {
                this.currentLength = this.targetLength;
                this.isDone = true;
                this.spawnChildren();
            }
        }
        
        for (let child of this.children) {
            child.update(growthRate);
        }
    }

    spawnChildren() {
        if (this.depth >= 6) return;
        
        const numChildren = 2 + (Math.random() > 0.8 ? 1 : 0);
        const endX = this.x + Math.cos(this.angle) * this.targetLength;
        const endY = this.y + Math.sin(this.angle) * this.targetLength;
        
        for (let i = 0; i < numChildren; i++) {
            let spread = 0.4 + Math.random() * 0.8;
            let nextAngle = this.angle + (i - (numChildren - 1) / 2) * spread + (Math.random() - 0.5) * 0.3;
            
            this.children.push(new Branch(
                endX, endY,
                nextAngle,
                this.targetLength * (0.65 + Math.random() * 0.25),
                this.thickness * 0.7,
                this.depth + 1,
                this.plant
            ));
        }
    }

    draw(parentX, parentY) {
        const sway = Math.sin(time * 0.001 + this.plant.id + this.depth * 0.5 + this.swaySeed) * 0.04 * (this.depth + 1);
        let currentAngle = this.angle + sway;
        
        // Attract toward mouse light
        if (mouse.active) {
            const dx = mouse.x - parentX;
            const dy = mouse.y - parentY;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 500) {
                const angleToMouse = Math.atan2(dy, dx);
                let diff = angleToMouse - currentAngle;
                // Normalize angle diff
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                currentAngle += diff * (0.15 * (1 - dist / 500) * (this.depth / 6));
            }
        }

        const endX = parentX + Math.cos(currentAngle) * this.currentLength;
        const endY = parentY + Math.sin(currentAngle) * this.currentLength;

        ctx.beginPath();
        ctx.strokeStyle = this.plant.color;
        ctx.lineWidth = Math.max(0.5, this.thickness);
        ctx.moveTo(parentX, parentY);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        if (this.depth >= 5 && this.isDone) {
            ctx.beginPath();
            ctx.fillStyle = this.plant.color;
            ctx.arc(endX, endY, 1.5, 0, Math.PI * 2);
            ctx.fill();
        }

        for (let child of this.children) {
            child.draw(endX, endY);
        }
    }
}

class Plant {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.id = Math.random() * 1000;
        this.color = this.generateColor();
        this.growthRate = 0.5 + Math.random() * 1.5;
        this.root = new Branch(x, y, -Math.PI / 2, 60 + Math.random() * 60, 6, 0, this);
    }

    generateColor() {
        const h = 160 + Math.random() * 120; // Green to blue to purple
        const s = 40 + Math.random() * 40;
        const l = 60 + Math.random() * 25;
        return `hsla(${h}, ${s}%, ${l}%, 0.7)`;
    }

    update() {
        this.root.update(this.growthRate);
    }

    draw() {
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        this.root.draw(this.x, this.y);
    }
}

function animate() {
    time += 16;
    ctx.clearRect(0, 0, width, height);

    // Mouse glow
    if (mouse.active) {
        const gradient = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 250);
        gradient.addColorStop(0, 'rgba(232, 232, 237, 0.12)');
        gradient.addColorStop(1, 'rgba(232, 232, 237, 0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);
    }

    for (let plant of plants) {
        plant.update();
        plant.draw();
    }

    requestAnimationFrame(animate);
}

canvas.addEventListener('mousedown', (e) => {
    plants.push(new Plant(e.clientX, e.clientY));
    if (plants.length > 12) plants.shift();
});

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});

window.addEventListener('mouseleave', () => {
    mouse.active = false;
});

// Start with some plants
for (let i = 0; i < 4; i++) {
    setTimeout(() => {
        plants.push(new Plant(width * (0.2 + i * 0.2), height * 0.9 + (Math.random() - 0.5) * 40));
    }, i * 1500);
}

animate();
