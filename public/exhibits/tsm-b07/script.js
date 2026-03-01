const canvas = document.getElementById('garden');
const ctx = canvas.getContext('2d');
const ui = document.getElementById('ui');

let width, height;
let plants = [];
const maxPlants = 5; // Keep performance high

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    // Initial background
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, width, height);
}
window.addEventListener('resize', resize);
resize();

class Plant {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.hue = Math.random() * 360;
        this.branches = [];
        this.alive = true;
        
        // Create initial trunk
        this.branches.push(new Branch(x, y, -Math.PI / 2, 80 + Math.random() * 40, 10, 0, this.hue));
    }

    update() {
        // Update all branches
        let active = false;
        for (let i = this.branches.length - 1; i >= 0; i--) {
            let b = this.branches[i];
            if (b.growing) {
                b.grow(this.branches);
                active = true;
            }
            b.draw();
        }
        if (!active && this.branches.length > 200) {
            this.alive = false; // Stop processing old dead plants
        }
    }
}

class Branch {
    constructor(x, y, angle, maxLen, width, depth, hue) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.maxLen = maxLen;
        this.width = width;
        this.depth = depth;
        this.hue = hue;
        
        this.len = 0;
        this.growing = true;
        this.growthSpeed = 2 + Math.random() * 2;
        
        // Glitch properties
        this.glitch = Math.random() < 0.1; // 10% chance to be a "glitch" branch
        if (this.glitch) {
            this.hue = (this.hue + 180) % 360; // Invert color
            this.width *= 0.5; // Thinner
            this.growthSpeed *= 4; // Super fast
        }
    }

    grow(branchList) {
        if (!this.growing) return;

        this.len += this.growthSpeed;

        // Glitchy movement
        if (this.glitch && Math.random() < 0.2) {
            this.angle += (Math.random() - 0.5) * Math.PI; // Erratic turns
        }

        if (this.len >= this.maxLen) {
            this.len = this.maxLen;
            this.growing = false;

            // Spawn children if not too deep
            if (this.depth < 8) {
                let numChildren = Math.floor(Math.random() * 3) + 1; // 1 to 3
                if (this.depth === 0) numChildren = 3; // Trunk splits more

                for (let i = 0; i < numChildren; i++) {
                    let angleOffset = (Math.random() - 0.5) * Math.PI / 2;
                    let newAngle = this.angle + angleOffset;
                    
                    // Specific geometry glitch: 90 degree turns
                    if (Math.random() < 0.05) newAngle = this.angle + (Math.random() < 0.5 ? Math.PI/2 : -Math.PI/2);

                    let endX = this.x + Math.cos(this.angle) * this.len;
                    let endY = this.y + Math.sin(this.angle) * this.len;
                    
                    branchList.push(new Branch(
                        endX, endY,
                        newAngle,
                        this.maxLen * 0.75,
                        this.width * 0.7,
                        this.depth + 1,
                        this.hue + (Math.random() * 20 - 10)
                    ));
                }
            }
        }
    }

    draw() {
        let endX = this.x + Math.cos(this.angle) * this.len;
        let endY = this.y + Math.sin(this.angle) * this.len;

        ctx.strokeStyle = `hsl(${this.hue}, 70%, 50%)`;
        ctx.lineWidth = this.width;
        ctx.lineCap = this.glitch ? 'butt' : 'round';
        
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        ctx.lineTo(endX, endY);
        ctx.stroke();
    }
}

// Loop
function animate() {
    // Fade background trail
    ctx.fillStyle = 'rgba(5, 5, 5, 0.05)';
    ctx.fillRect(0, 0, width, height);

    // Update plants
    for (let i = plants.length - 1; i >= 0; i--) {
        plants[i].update();
        if (!plants[i].alive) {
           // Keep drawing them into the background (since we clear with alpha), 
           // but stop updating logic. Actually, we remove them from list to save CPU.
           // Their visual remains due to canvas persistence unless we fully clear.
           plants.splice(i, 1);
        }
    }

    if (plants.length < 1 && Math.random() < 0.02) {
        // Auto-plant
        plants.push(new Plant(Math.random() * width, height));
    }

    requestAnimationFrame(animate);
}

// Interaction
canvas.addEventListener('click', (e) => {
    // Remove UI hint
    ui.style.opacity = 0;
    
    if (plants.length < maxPlants) {
        plants.push(new Plant(e.clientX, e.clientY));
    }
});

// Start
plants.push(new Plant(width / 2, height));
animate();
