const canvas = document.getElementById('garden');
const ctx = canvas.getContext('2d');
const clearBtn = document.getElementById('clear');

let plants = [];
let hue = 0;

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
}

window.addEventListener('resize', resize);
resize();

class Branch {
    constructor(x, y, angle, depth, maxDepth) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.depth = depth;
        this.maxDepth = maxDepth;
        this.speed = Math.random() * 2 + 1;
        this.life = 0;
        this.maxLife = Math.random() * 50 + 20;
        this.width = (maxDepth - depth) * 1.5;
        this.dead = false;
        this.color = `hsl(${hue + Math.random() * 20}, 70%, 50%)`;
    }

    update() {
        if (this.dead) return;

        this.life++;
        
        const oldX = this.x;
        const oldY = this.y;

        // Wiggle
        this.angle += (Math.random() - 0.5) * 0.2;
        
        this.x += Math.cos(this.angle) * this.speed;
        this.y += Math.sin(this.angle) * this.speed;

        ctx.beginPath();
        ctx.moveTo(oldX, oldY);
        ctx.lineTo(this.x, this.y);
        ctx.strokeStyle = this.color;
        ctx.lineWidth = Math.max(0.5, this.width * (1 - this.life / this.maxLife));
        ctx.lineCap = 'round';
        ctx.stroke();

        if (this.life >= this.maxLife) {
            this.dead = true;
            // Branch
            if (this.depth < this.maxDepth) {
                const numBranches = Math.floor(Math.random() * 2) + 2; // 2 or 3 branches
                for (let i = 0; i < numBranches; i++) {
                    const newAngle = this.angle + (Math.random() - 0.5) * 1.5;
                    plants.push(new Branch(this.x, this.y, newAngle, this.depth + 1, this.maxDepth));
                }
            } else {
                // Flower
                ctx.beginPath();
                ctx.arc(this.x, this.y, 3, 0, Math.PI * 2);
                ctx.fillStyle = `hsl(${Math.random() * 360}, 80%, 60%)`;
                ctx.fill();
            }
        }
    }
}

function animate() {
    plants = plants.filter(p => !p.dead);
    plants.forEach(p => p.update());
    
    // Slowly change global hue
    hue += 0.1;
    
    requestAnimationFrame(animate);
}

function plantSeed(x, y) {
    // Start growing upwards
    plants.push(new Branch(x, y, -Math.PI / 2, 0, 4)); // Start with depth 0, go to 4
}

canvas.addEventListener('mousedown', (e) => {
    plantSeed(e.clientX, e.clientY);
});

canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    plantSeed(touch.clientX, touch.clientY);
}, { passive: false });

clearBtn.addEventListener('click', () => {
    plants = [];
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
});

animate();
