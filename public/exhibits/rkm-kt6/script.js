const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let nodes = [];
const nodeCount = 100; // Adjusted for performance
const connectionDistance = 150;
const mouse = { x: 0, y: 0, active: false };

// Configuration
const config = {
    baseColor: { r: 0, g: 255, b: 255 }, // Cyan
    activeColor: { r: 255, g: 0, b: 255 }, // Magenta
    activationDecay: 0.95,
    activationThreshold: 0.1,
    impulseSpeed: 0.05
};

class Node {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * 1;
        this.vy = (Math.random() - 0.5) * 1;
        this.radius = Math.random() * 2 + 1;
        this.activation = 0;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;

        // Bounce off walls
        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;

        // Decay activation
        this.activation *= config.activationDecay;
        if (this.activation < 0.01) this.activation = 0;

        // Mouse interaction
        if (mouse.active) {
            const dx = this.x - mouse.x;
            const dy = this.y - mouse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 150) {
                this.activation = Math.min(this.activation + 0.2, 1);
                // Push away slightly
                const angle = Math.atan2(dy, dx);
                this.vx += Math.cos(angle) * 0.05;
                this.vy += Math.sin(angle) * 0.05;
            }
        }
        
        // Dampen velocity
        this.vx *= 0.99;
        this.vy *= 0.99;
    }

    draw() {
        const r = Math.floor(config.baseColor.r + (config.activeColor.r - config.baseColor.r) * this.activation);
        const g = Math.floor(config.baseColor.g + (config.activeColor.g - config.baseColor.g) * this.activation);
        const b = Math.floor(config.baseColor.b + (config.activeColor.b - config.baseColor.b) * this.activation);

        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius + this.activation * 3, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${0.5 + this.activation * 0.5})`;
        ctx.fill();
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function init() {
    resize();
    nodes = [];
    for (let i = 0; i < nodeCount; i++) {
        nodes.push(new Node());
    }
}

function animate() {
    // Fade trail
    ctx.fillStyle = 'rgba(5, 5, 16, 0.2)';
    ctx.fillRect(0, 0, width, height);

    // Update and Draw Nodes
    nodes.forEach(node => {
        node.update();
        node.draw();
    });

    // Draw Connections
    ctx.lineWidth = 0.5;
    for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
            const nodeA = nodes[i];
            const nodeB = nodes[j];
            const dx = nodeA.x - nodeB.x;
            const dy = nodeA.y - nodeB.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < connectionDistance) {
                // Spread activation
                if (nodeA.activation > config.activationThreshold && nodeB.activation < nodeA.activation) {
                    nodeB.activation += (nodeA.activation - nodeB.activation) * config.impulseSpeed;
                }
                if (nodeB.activation > config.activationThreshold && nodeA.activation < nodeB.activation) {
                    nodeA.activation += (nodeB.activation - nodeA.activation) * config.impulseSpeed;
                }

                const combinedActivation = (nodeA.activation + nodeB.activation) / 2;
                if (combinedActivation > 0.05) {
                    const alpha = (1 - dist / connectionDistance) * combinedActivation;
                    
                    const r = Math.floor(config.baseColor.r + (config.activeColor.r - config.baseColor.r) * combinedActivation);
                    const g = Math.floor(config.baseColor.g + (config.activeColor.g - config.baseColor.g) * combinedActivation);
                    const b = Math.floor(config.baseColor.b + (config.activeColor.b - config.baseColor.b) * combinedActivation);

                    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
                    ctx.beginPath();
                    ctx.moveTo(nodeA.x, nodeA.y);
                    ctx.lineTo(nodeB.x, nodeB.y);
                    ctx.stroke();
                }
            }
        }
    }

    requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
    clearTimeout(window.mouseTimer);
    window.mouseTimer = setTimeout(() => { mouse.active = false; }, 100);
});

window.addEventListener('mousedown', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
    
    // Shockwave
    nodes.forEach(node => {
        const dx = node.x - mouse.x;
        const dy = node.y - mouse.y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        if (dist < 300) {
            node.activation = 1;
            const angle = Math.atan2(dy, dx);
            node.vx += Math.cos(angle) * 5;
            node.vy += Math.sin(angle) * 5;
        }
    });
});

init();
animate();
