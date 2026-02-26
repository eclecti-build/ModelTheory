const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let nodes = [];
let mouse = { x: -1000, y: -1000 };

const NODE_COUNT = 100;
const CONNECTION_DISTANCE = 150;
const MOUSE_INFLUENCE = 200;

class Node {
    constructor() {
        this.reset();
    }

    reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 0.5;
        this.vy = (Math.random() - 0.5) * 0.5;
        this.radius = Math.random() * 2 + 1;
        this.pulse = Math.random() * Math.PI * 2;
        this.pulseSpeed = 0.02 + Math.random() * 0.03;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;

        // Bounce off edges
        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;

        // Mouse attraction/repulsion
        const dx = mouse.x - this.x;
        const dy = mouse.y - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < MOUSE_INFLUENCE) {
            const force = (MOUSE_INFLUENCE - dist) / MOUSE_INFLUENCE;
            this.vx -= dx * force * 0.01;
            this.vy -= dy * force * 0.01;
        }

        // Apply friction
        this.vx *= 0.99;
        this.vy *= 0.99;

        this.pulse += this.pulseSpeed;
    }

    draw() {
        const alpha = 0.3 + Math.sin(this.pulse) * 0.2;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(180, 200, 255, ${alpha})`;
        ctx.fill();
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    
    nodes = [];
    for (let i = 0; i < NODE_COUNT; i++) {
        nodes.push(new Node());
    }
}

function animate() {
    ctx.clearRect(0, 0, width, height);

    // Draw connections first
    for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
            const dx = nodes[i].x - nodes[j].x;
            const dy = nodes[i].y - nodes[j].y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < CONNECTION_DISTANCE) {
                const alpha = (1 - dist / CONNECTION_DISTANCE) * 0.15;
                ctx.beginPath();
                ctx.moveTo(nodes[i].x, nodes[i].y);
                ctx.lineTo(nodes[j].x, nodes[j].y);
                ctx.strokeStyle = `rgba(150, 180, 255, ${alpha})`;
                ctx.lineWidth = 1;
                ctx.stroke();

                // Draw a small "signal" pulse along some connections
                if (Math.sin(nodes[i].pulse + nodes[j].pulse) > 0.98) {
                    const signalPos = (Math.sin(Date.now() * 0.005) + 1) / 2;
                    const sx = nodes[i].x + (nodes[j].x - nodes[i].x) * signalPos;
                    const sy = nodes[i].y + (nodes[j].y - nodes[i].y) * signalPos;
                    
                    ctx.beginPath();
                    ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
                    ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 5})`;
                    ctx.fill();
                }
            }
        }
    }

    // Draw nodes
    nodes.forEach(node => {
        node.update();
        node.draw();
    });

    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});

// For touch devices
window.addEventListener('touchstart', e => {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
});

window.addEventListener('touchmove', e => {
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
});

resize();
animate();
