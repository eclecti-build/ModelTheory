const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let monuments = [];
let time = 0;

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
resize();

class Monument {
    constructor() {
        this.reset();
    }

    reset() {
        // Position in 3D space
        // x, y are centered at 0
        this.x = (Math.random() - 0.5) * 800;
        this.y = (Math.random() - 0.5) * 800;
        this.z = Math.random() * 2000; // Start far away
        
        // Shape properties
        this.size = 50 + Math.random() * 150;
        this.sides = 3 + Math.floor(Math.random() * 5); // 3 to 7 sides
        this.rotation = Math.random() * Math.PI * 2;
        this.rotSpeed = (Math.random() - 0.5) * 0.05;
        
        // Velocity (flying towards camera)
        this.vz = -2 - Math.random() * 3; // Move towards z=0
    }

    update() {
        this.z += this.vz;
        this.rotation += this.rotSpeed;
        
        // Reset if passed camera or too far
        if (this.z < -500) {
            this.z = 2000;
            this.x = (Math.random() - 0.5) * 800;
            this.y = (Math.random() - 0.5) * 800;
        }
    }

    project(x, y, z) {
        const fov = 400;
        // Avoid division by zero
        const scale = fov / (fov + z);
        const sx = width / 2 + x * scale;
        const sy = height / 2 + y * scale;
        return { x: sx, y: sy, scale: scale };
    }

    draw() {
        const p = this.project(this.x, this.y, this.z);
        const r = this.size * p.scale;
        
        if (p.scale <= 0) return;

        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2 * p.scale; // Thicker when close
        
        // Jitter for "unstable" look
        const jitter = (amount) => (Math.random() - 0.5) * amount * p.scale;

        ctx.beginPath();
        for (let i = 0; i <= this.sides; i++) {
            const theta = (i / this.sides) * Math.PI * 2 + this.rotation;
            const px = p.x + Math.cos(theta) * r + jitter(5);
            const py = p.y + Math.sin(theta) * r + jitter(5);
            
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();

        // Inner wireframe (connecting to center)
        ctx.lineWidth = 1 * p.scale;
        ctx.beginPath();
        for (let i = 0; i < this.sides; i++) {
            const theta = (i / this.sides) * Math.PI * 2 + this.rotation;
            const px = p.x + Math.cos(theta) * r;
            const py = p.y + Math.sin(theta) * r;
            
            ctx.moveTo(p.x, p.y); // Center
            ctx.lineTo(px, py);   // Vertex
        }
        ctx.stroke();
    }
}

// Create fleet
for (let i = 0; i < 40; i++) {
    monuments.push(new Monument());
}

function loop() {
    requestAnimationFrame(loop);

    // Trails effect
    ctx.fillStyle = 'rgba(0, 0, 0, 0.15)'; // Fade out
    ctx.fillRect(0, 0, width, height);

    // Scanlines
    ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
    for (let y = 0; y < height; y += 4) {
        if ((y + time) % 8 < 4) ctx.fillRect(0, y, width, 1);
    }

    monuments.forEach(m => {
        m.update();
        m.draw();
    });

    time++;
}

loop();
