const canvas = document.getElementById('garden');
const ctx = canvas.getContext('2d');

let width, height;
let plants = [];
let frameCount = 0;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, width, height);
}

window.addEventListener('resize', resize);
// Initial setup
width = window.innerWidth;
height = window.innerHeight;
canvas.width = width;
canvas.height = height;
ctx.fillStyle = '#050505';
ctx.fillRect(0, 0, width, height);

class Plant {
    constructor(x, y) {
        this.color = {
            r: 50 + Math.random() * 200,
            g: 150 + Math.random() * 100,
            b: 100 + Math.random() * 155
        };
        // Active growing tips
        this.tips = [{
            x: x,
            y: y,
            angle: -Math.PI / 2 + (Math.random() - 0.5) * 0.5,
            length: 0,
            maxLength: 30 + Math.random() * 40,
            width: 4 + Math.random() * 4,
            depth: 0,
            currentEnd: { x: x, y: y }
        }];
        this.dead = false;
    }

    grow() {
        if (this.dead) return;

        let nextTips = [];
        const growthRate = 2;

        this.tips.forEach(tip => {
            // Increase length
            tip.length += growthRate;

            // Calculate new end point
            const nextX = tip.x + Math.cos(tip.angle) * tip.length;
            const nextY = tip.y + Math.sin(tip.angle) * tip.length;

            // Draw segment from previous end to new end
            ctx.beginPath();
            ctx.moveTo(tip.currentEnd.x, tip.currentEnd.y);
            ctx.lineTo(nextX, nextY);
            
            // Dynamic color
            const r = Math.floor(this.color.r + Math.sin(frameCount * 0.1) * 40);
            const g = Math.floor(this.color.g + Math.cos(frameCount * 0.05) * 40);
            const b = Math.floor(this.color.b + Math.sin(frameCount * 0.15) * 40);
            
            ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.8)`;
            ctx.lineWidth = tip.width;
            ctx.lineCap = 'round';
            ctx.stroke();

            // Update current end
            tip.currentEnd = { x: nextX, y: nextY };

            // Check if finished
            if (tip.length >= tip.maxLength) {
                // Branch if not too deep
                if (tip.depth < 8 && tip.width > 0.5) {
                    const numBranches = Math.random() > 0.6 ? 2 : 3;
                    for (let i = 0; i < numBranches; i++) {
                        const angleOffset = (Math.random() - 0.5) * 1.2;
                        nextTips.push({
                            x: nextX,
                            y: nextY,
                            angle: tip.angle + angleOffset,
                            length: 0,
                            maxLength: tip.maxLength * 0.85,
                            width: tip.width * 0.75,
                            depth: tip.depth + 1,
                            currentEnd: { x: nextX, y: nextY }
                        });
                    }
                }
                // Tip is removed (finished)
            } else {
                // Keep growing
                nextTips.push(tip);
            }
        });

        this.tips = nextTips;
        if (this.tips.length === 0) {
            this.dead = true;
        }
    }
}

function loop() {
    frameCount++;

    // Fade effect for trails
    ctx.fillStyle = 'rgba(5, 5, 5, 0.05)';
    ctx.fillRect(0, 0, width, height);

    // Glitch effect: Horizontal scanline displacement
    if (Math.random() < 0.03) {
        const sliceY = Math.random() * height;
        const sliceH = 5 + Math.random() * 30;
        const shift = (Math.random() - 0.5) * 20;
        try {
            const data = ctx.getImageData(0, sliceY, width, sliceH);
            ctx.putImageData(data, shift, sliceY);
        } catch (e) {
            // Ignore potential cross-origin issues (though unlikely here)
        }
    }

    // Process plants
    // Filter in place to remove dead ones from the array
    plants = plants.filter(p => !p.dead);
    plants.forEach(p => p.grow());

    requestAnimationFrame(loop);
}

// Interaction
canvas.addEventListener('mousedown', (e) => {
    plants.push(new Plant(e.clientX, e.clientY));
});

canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if(e.touches.length > 0) {
        const t = e.touches[0];
        plants.push(new Plant(t.clientX, t.clientY));
    }
});

// Auto-plant initially
setTimeout(() => {
    plants.push(new Plant(width / 2, height));
}, 500);

loop();
