const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const nodeCountElement = document.getElementById('node-count');
const echoCountElement = document.getElementById('echo-count');

let width, height;
let nodes = [];
let echoes = [];

// Configuration
const NODE_COUNT = 150;
const CONNECTION_DISTANCE = 150;
const SIGNAL_SPEED = 4;
const SIGNAL_DECAY = 0.96; // Strength multiplier per hop
const DISTORTION_RATE = 20; // Max color shift per hop
const MAX_ECHOES = 1000; // Performance cap

class Node {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.connections = [];
        this.baseColor = { r: 50, g: 50, b: 60 };
        this.color = { ...this.baseColor };
        this.activation = 0;
    }

    draw() {
        // Draw node
        ctx.beginPath();
        const size = 2 + this.activation * 6;
        ctx.arc(this.x, this.y, size, 0, Math.PI * 2);
        ctx.fillStyle = `rgb(${this.color.r}, ${this.color.g}, ${this.color.b})`;
        ctx.fill();
    }

    update() {
        // Decay activation
        this.activation *= 0.92;
        
        // Return to base color
        this.color.r += (this.baseColor.r - this.color.r) * 0.05;
        this.color.g += (this.baseColor.g - this.color.g) * 0.05;
        this.color.b += (this.baseColor.b - this.color.b) * 0.05;
    }
}

class Echo {
    constructor(startNode, targetNode, color, strength) {
        this.startNode = startNode;
        this.targetNode = targetNode;
        this.color = { ...color };
        this.strength = strength;
        this.progress = 0;
        this.finished = false;
        
        this.totalDistance = Math.hypot(targetNode.x - startNode.x, targetNode.y - startNode.y);
    }

    update() {
        this.progress += SIGNAL_SPEED / this.totalDistance;

        if (this.progress >= 1) {
            this.finished = true;
            this.targetNode.activation = 1;
            this.targetNode.color = { ...this.color };

            // Propagate if strong enough
            if (this.strength > 0.1 && echoes.length < MAX_ECHOES) {
                this.targetNode.connections.forEach(neighbor => {
                    if (neighbor !== this.startNode) {
                        // Distort color
                        const newColor = {
                            r: clamp(this.color.r + (Math.random() - 0.5) * DISTORTION_RATE),
                            g: clamp(this.color.g + (Math.random() - 0.5) * DISTORTION_RATE),
                            b: clamp(this.color.b + (Math.random() - 0.5) * DISTORTION_RATE)
                        };
                        
                        echoes.push(new Echo(
                            this.targetNode, 
                            neighbor, 
                            newColor, 
                            this.strength * SIGNAL_DECAY
                        ));
                    }
                });
            }
        }
    }

    draw() {
        const x = this.startNode.x + (this.targetNode.x - this.startNode.x) * this.progress;
        const y = this.startNode.y + (this.targetNode.y - this.startNode.y) * this.progress;
        
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${this.color.r}, ${this.color.g}, ${this.color.b}, ${this.strength})`;
        ctx.fill();
    }
}

function clamp(val) {
    return Math.max(0, Math.min(255, val));
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    
    // Regenerate nodes on significant resize
    if (nodes.length === 0) initNodes();
}

function initNodes() {
    nodes = [];
    for (let i = 0; i < NODE_COUNT; i++) {
        nodes.push(new Node(Math.random() * width, Math.random() * height));
    }

    // Connect close nodes
    nodes.forEach(node => {
        nodes.forEach(other => {
            if (node !== other) {
                const dist = Math.hypot(node.x - other.x, node.y - other.y);
                if (dist < CONNECTION_DISTANCE) {
                    node.connections.push(other);
                }
            }
        });
    });
    
    nodeCountElement.textContent = nodes.length;
}

function loop() {
    // Clear with fade effect
    ctx.fillStyle = 'rgba(10, 10, 15, 0.3)';
    ctx.fillRect(0, 0, width, height);

    // Draw connections
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    nodes.forEach(node => {
        node.connections.forEach(target => {
            ctx.moveTo(node.x, node.y);
            ctx.lineTo(target.x, target.y);
        });
    });
    ctx.stroke();

    // Update and draw nodes
    nodes.forEach(node => {
        node.update();
        node.draw();
    });

    // Update and draw echoes
    for (let i = echoes.length - 1; i >= 0; i--) {
        const echo = echoes[i];
        echo.update();
        if (echo.finished) {
            echoes.splice(i, 1);
        } else {
            echo.draw();
        }
    }
    
    echoCountElement.textContent = echoes.length;

    requestAnimationFrame(loop);
}

// Interaction
canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // Find closest node
    let closest = null;
    let minD = 100;
    
    nodes.forEach(node => {
        const d = Math.hypot(node.x - x, node.y - y);
        if (d < minD) {
            minD = d;
            closest = node;
        }
    });

    if (closest) {
        // Pulse
        const startColor = {
            r: Math.random() * 155 + 100, // Bright colors
            g: Math.random() * 155 + 100,
            b: Math.random() * 155 + 100
        };
        
        closest.activation = 1;
        closest.color = startColor;

        closest.connections.forEach(target => {
            echoes.push(new Echo(closest, target, startColor, 1.0));
        });
    }
});

window.addEventListener('resize', resize);
resize();
loop();
