const canvas = document.getElementById('garden');
const ctx = canvas.getContext('2d');
const info = document.getElementById('info');

let width, height;
let plants = [];
let wind = 0;
let mouseX = 0;
let mouseY = 0;
let time = 0;

class Branch {
    constructor(angle, length, depth, maxDepth, hue, parentLength) {
        this.angle = angle;
        this.baseAngle = angle;
        this.currentAngle = angle; // Initialize
        this.length = 0;
        this.targetLength = length;
        this.depth = depth;
        this.maxDepth = maxDepth;
        this.hue = hue;
        this.thickness = Math.max(0.5, (maxDepth - depth) * 0.8);
        this.children = [];
        this.grown = false;
        this.swayOffset = Math.random() * 1000;
        this.swaySpeed = 0.002 + Math.random() * 0.001;
        this.growthRate = 1.0 + Math.random() * 1.5;
        this.parentLength = parentLength || length;
    }

    update(windForce) {
        // Growth
        if (this.length < this.targetLength) {
            this.length += this.growthRate;
            if (this.length >= this.targetLength) {
                this.length = this.targetLength;
                if (!this.grown) {
                    this.spawnChildren();
                    this.grown = true;
                }
            }
        } else {
            // Check if children need growing
            for (let child of this.children) {
                child.update(windForce);
            }
        }

        // Sway physics
        const noise = Math.sin(time * this.swaySpeed + this.swayOffset);
        const sway = noise * 0.05 * (this.depth * 0.5); 
        
        // Wind influence
        // normalized -1 to 1
        const windEffect = windForce * (this.depth * 0.05 + 0.1) * (1 + noise * 0.2);

        this.currentAngle = this.baseAngle + sway + windEffect;
    }

    spawnChildren() {
        if (this.depth >= this.maxDepth) return;

        const numBranches = 2 + Math.floor(Math.random() * 2); // 2 or 3 branches
        const spread = 0.6 + Math.random() * 0.4; // Spread angle in radians
        
        for (let i = 0; i < numBranches; i++) {
            // Spread children around the parent's direction
            const relAngle = -spread/2 + (spread / (numBranches - 1)) * i;
            
            const randomOffset = (Math.random() - 0.5) * 0.2;
            const childBaseAngle = this.baseAngle + relAngle + randomOffset;

            // Reduce length for next generation
            const newLength = this.targetLength * (0.7 + Math.random() * 0.1);
            
            this.children.push(new Branch(
                childBaseAngle,
                newLength,
                this.depth + 1,
                this.maxDepth,
                this.hue + (Math.random() - 0.5) * 15,
                this.length
            ));
        }
    }

    draw(startX, startY, parentAngleDeflection = 0) {
        // Apply parent's deflection to our current calculated angle
        // This ensures the branch stays rigidly attached to parent's rotation
        const effectiveAngle = this.currentAngle + parentAngleDeflection;

        const endX = startX + Math.cos(effectiveAngle) * this.length;
        const endY = startY + Math.sin(effectiveAngle) * this.length;

        // Draw segment
        ctx.strokeStyle = `hsl(${this.hue}, 60%, ${70 - this.depth * 5}%)`;
        ctx.lineWidth = this.thickness;
        ctx.lineCap = 'round';
        
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // Calculate our own deflection to pass to children
        // Our deflection is (effectiveAngle - baseAngle)
        // But wait, baseAngle is absolute. 
        // If parent deflected, our baseAngle (which is absolute rest) is now "wrong" relative to parent.
        // So the total deflection we are experiencing is (effectiveAngle - baseAngle).
        // And we pass THIS to children so they add it to their local sway.
        
        const myDeflection = effectiveAngle - this.baseAngle;

        for (let child of this.children) {
            child.draw(endX, endY, myDeflection);
        }
    }
}

class Plant {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.alive = true;
        this.life = 1.0;
        this.decayRate = 0.0005 + Math.random() * 0.001;
        this.hue = Math.random() * 360;
        
        // Initial trunk
        this.root = new Branch(
            -Math.PI / 2 + (Math.random() - 0.5) * 0.2, 
            60 + Math.random() * 40, 
            0, 
            5 + Math.floor(Math.random() * 3), 
            this.hue
        );
    }

    update() {
        if (this.root.grown) {
            this.life -= this.decayRate;
            if (this.life <= 0) this.alive = false;
        }
        this.root.update(wind);
    }

    draw() {
        if (!this.alive) return;
        
        ctx.save();
        ctx.globalAlpha = Math.max(0, this.life);
        this.root.draw(this.x, this.y, 0);
        ctx.restore();
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function spawnPlant(x, y) {
    plants.push(new Plant(x, y));
    if (plants.length > 15) {
        plants.shift();
    }
}

function loop() {
    requestAnimationFrame(loop);
    time += 16;

    // Clear with trail effect
    ctx.fillStyle = 'rgba(11, 5, 16, 0.4)'; 
    ctx.fillRect(0, 0, width, height);

    // Filter dead plants
    plants = plants.filter(p => p.alive);

    for (let plant of plants) {
        plant.update();
        plant.draw();
    }
}

function init() {
    resize();
    window.addEventListener('resize', resize);
    
    // Create initial plants
    spawnPlant(width * 0.5, height);
    spawnPlant(width * 0.3, height);
    spawnPlant(width * 0.7, height);
    
    canvas.addEventListener('mousemove', (e) => {
        mouseX = e.clientX;
        mouseY = e.clientY;
        
        const center = width / 2;
        const dist = (mouseX - center) / center; // -1 to 1
        
        // Mouse on right pushes plants left (negative angle)
        // Mouse on left pushes plants right (positive angle)
        // Wait, if I wave my hand left to right, I want the wind to follow my hand?
        // Let's stick to position-based wind field.
        wind = -dist * 0.8; 
    });

    canvas.addEventListener('click', (e) => {
        spawnPlant(e.clientX, height);
        info.style.opacity = '0';
    });

    loop();
}

init();
