const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let nodes = [];
let activePulses = [];
const nodeCount = 80;
const connectionDistance = 180;

class Node {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.baseRadius = 1.5;
        this.radius = this.baseRadius;
        this.vx = (Math.random() - 0.5) * 0.4;
        this.vy = (Math.random() - 0.5) * 0.4;
        this.charge = 0;
        this.neighbors = [];
        this.lastFired = 0;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;

        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;

        if (this.charge > 0) {
            this.charge -= 0.015;
            if (this.charge < 0) this.charge = 0;
        }

        this.radius = this.baseRadius + (this.charge * 4);
    }

    draw() {
        const alpha = 0.3 + (this.charge * 0.7);
        ctx.fillStyle = `rgba(100, 200, 255, ${alpha})`;
        
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();

        if (this.charge > 0.5) {
            ctx.shadowBlur = 20 * this.charge;
            ctx.shadowColor = 'rgba(100, 200, 255, 0.6)';
        } else {
            ctx.shadowBlur = 0;
        }
    }

    fire(propagationDepth = 3) {
        const now = Date.now();
        if (now - this.lastFired < 500) return;
        this.lastFired = now;
        this.charge = 1;

        if (propagationDepth <= 0) return;

        this.neighbors.forEach(neighbor => {
            if (Math.random() > 0.5) {
                const delay = neighbor.dist * 2;
                setTimeout(() => {
                    createPulse(this, neighbor.node);
                    setTimeout(() => {
                        neighbor.node.fire(propagationDepth - 1);
                    }, 500); // Fire when pulse arrives roughly
                }, delay);
            }
        });
    }
}

class Pulse {
    constructor(startNode, endNode) {
        this.start = { x: startNode.x, y: startNode.y };
        this.end = { x: endNode.x, y: endNode.y };
        this.progress = 0;
        this.speed = 0.02 + Math.random() * 0.02;
    }

    update() {
        this.progress += this.speed;
        return this.progress >= 1;
    }

    draw() {
        const x = this.start.x + (this.end.x - this.start.x) * this.progress;
        const y = this.start.y + (this.end.y - this.start.y) * this.progress;

        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.fill();
        
        ctx.shadowBlur = 10;
        ctx.shadowColor = 'rgba(255, 255, 255, 0.8)';
    }
}

function createPulse(start, end) {
    activePulses.push(new Pulse(start, end));
}

function init() {
    resize();
    nodes = [];
    for (let i = 0; i < nodeCount; i++) {
        nodes.push(new Node(Math.random() * width, Math.random() * height));
    }
    
    // Initial neighbor finding
    findNeighbors();

    // Auto-fire occasionally
    setInterval(() => {
        if (Math.random() > 0.8 && nodes.length > 0) {
            nodes[Math.floor(Math.random() * nodes.length)].fire(2);
        }
    }, 3000);
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function findNeighbors() {
    nodes.forEach(node => {
        node.neighbors = [];
        nodes.forEach(other => {
            if (node === other) return;
            const dist = Math.hypot(node.x - other.x, node.y - other.y);
            if (dist < connectionDistance) {
                node.neighbors.push({ node: other, dist });
            }
        });
    });
}

function animate() {
    ctx.clearRect(0, 0, width, height);
    
    // Periodically re-calculate neighbors (less frequent for performance)
    if (Math.random() > 0.95) {
        findNeighbors();
    }

    // Draw connections
    ctx.lineWidth = 0.6;
    ctx.shadowBlur = 0;
    nodes.forEach(node => {
        node.neighbors.forEach(neighbor => {
            const alpha = (1 - neighbor.dist / connectionDistance) * 0.1;
            ctx.strokeStyle = `rgba(100, 200, 255, ${alpha})`;
            ctx.beginPath();
            ctx.moveTo(node.x, node.y);
            ctx.lineTo(neighbor.node.x, neighbor.node.y);
            ctx.stroke();
        });
    });

    // Update and draw pulses
    activePulses = activePulses.filter(pulse => {
        pulse.draw();
        return !pulse.update();
    });

    // Update and draw nodes
    nodes.forEach(node => {
        node.update();
        node.draw();
    });

    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', (e) => {
    // Subtle attraction or reaction?
});

window.addEventListener('mousedown', (e) => {
    const mouseX = e.clientX;
    const mouseY = e.clientY;
    
    let closest = null;
    let minDist = 150;

    nodes.forEach(node => {
        const dist = Math.hypot(node.x - mouseX, node.y - mouseY);
        if (dist < minDist) {
            minDist = dist;
            closest = node;
        }
    });

    if (closest) closest.fire(4);
});

init();
animate();
