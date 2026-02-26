class ProbabilityNode {
    constructor(x, y, probability = Math.random()) {
        this.x = x;
        this.y = y;
        this.probability = probability;
        this.radius = 25;
        this.connections = [];
        this.dragging = false;
        this.dragOffset = { x: 0, y: 0 };
        this.id = Date.now() + Math.random();
    }

    draw(ctx) {
        // Draw connections first
        ctx.strokeStyle = '#00ff88';
        ctx.lineWidth = 2;
        this.connections.forEach(conn => {
            const targetNode = nodes.find(n => n.id === conn.targetId);
            if (targetNode) {
                ctx.beginPath();
                ctx.moveTo(this.x, this.y);
                ctx.lineTo(targetNode.x, targetNode.y);
                ctx.stroke();

                // Draw arrowhead
                const angle = Math.atan2(targetNode.y - this.y, targetNode.x - this.x);
                const arrowLength = 10;
                ctx.beginPath();
                ctx.moveTo(targetNode.x, targetNode.y);
                ctx.lineTo(
                    targetNode.x - arrowLength * Math.cos(angle - Math.PI/6),
                    targetNode.y - arrowLength * Math.sin(angle - Math.PI/6)
                );
                ctx.moveTo(targetNode.x, targetNode.y);
                ctx.lineTo(
                    targetNode.x - arrowLength * Math.cos(angle + Math.PI/6),
                    targetNode.y - arrowLength * Math.sin(angle + Math.PI/6)
                );
                ctx.stroke();
            }
        });

        // Draw node
        const intensity = this.probability;
        const r = Math.floor(255 * (1 - intensity));
        const g = Math.floor(255 * intensity);
        const b = Math.floor(100 * intensity);

        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, 2 * Math.PI);
        ctx.fill();

        // Draw border
        ctx.strokeStyle = this.dragging ? '#ffffff' : '#4a4a5e';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Draw probability text
        ctx.fillStyle = intensity > 0.5 ? '#000000' : '#ffffff';
        ctx.font = '12px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(Math.round(this.probability * 100) + '%', this.x, this.y);
    }

    containsPoint(x, y) {
        const dx = x - this.x;
        const dy = y - this.y;
        return Math.sqrt(dx * dx + dy * dy) <= this.radius;
    }

    startDrag(x, y) {
        this.dragging = true;
        this.dragOffset.x = x - this.x;
        this.dragOffset.y = y - this.y;
    }

    drag(x, y) {
        if (this.dragging) {
            this.x = x - this.dragOffset.x;
            this.y = y - this.dragOffset.y;
        }
    }

    stopDrag() {
        this.dragging = false;
    }

    connectTo(targetId) {
        if (!this.connections.find(c => c.targetId === targetId)) {
            this.connections.push({ targetId, strength: 0.8 });
        }
    }

    updateProbability() {
        // Simple propagation: average of connected nodes' probabilities
        if (this.connections.length > 0) {
            const connectedNodes = this.connections.map(conn => {
                return nodes.find(n => n.id === conn.targetId);
            }).filter(n => n);

            if (connectedNodes.length > 0) {
                const avgProbability = connectedNodes.reduce((sum, node) => sum + node.probability, 0) / connectedNodes.length;
                // Smooth transition
                this.probability = this.probability * 0.95 + avgProbability * 0.05;
            }
        }
    }
}

const canvas = document.getElementById('probabilityCanvas');
const ctx = canvas.getContext('2d');
const nodes = [];
let selectedNode = null;
let connectingNode = null;

function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
}

function getMousePos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
    };
}

function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Update probabilities
    nodes.forEach(node => node.updateProbability());

    // Draw all nodes
    nodes.forEach(node => node.draw(ctx));

    // Draw connection line if connecting
    if (connectingNode) {
        const mouse = getMousePos(event);
        ctx.strokeStyle = '#00ff88';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(connectingNode.x, connectingNode.y);
        ctx.lineTo(mouse.x, mouse.y);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    updateStats();
    requestAnimationFrame(animate);
}

function updateStats() {
    document.getElementById('nodeCount').textContent = nodes.length;
    const totalConnections = nodes.reduce((sum, node) => sum + node.connections.length, 0);
    document.getElementById('connectionCount').textContent = totalConnections;
}

// Event listeners
canvas.addEventListener('mousedown', (e) => {
    const mouse = getMousePos(e);

    // Check if clicking on existing node
    for (let node of nodes) {
        if (node.containsPoint(mouse.x, mouse.y)) {
            if (e.shiftKey) {
                // Start connecting
                connectingNode = node;
            } else {
                // Start dragging
                selectedNode = node;
                node.startDrag(mouse.x, mouse.y);
            }
            return;
        }
    }

    // Create new node
    const newNode = new ProbabilityNode(mouse.x, mouse.y);
    nodes.push(newNode);
});

canvas.addEventListener('mousemove', (e) => {
    const mouse = getMousePos(e);

    if (selectedNode) {
        selectedNode.drag(mouse.x, mouse.y);
    }
});

canvas.addEventListener('mouseup', (e) => {
    if (connectingNode) {
        const mouse = getMousePos(e);
        // Find target node
        for (let node of nodes) {
            if (node !== connectingNode && node.containsPoint(mouse.x, mouse.y)) {
                connectingNode.connectTo(node.id);
                break;
            }
        }
        connectingNode = null;
    }

    if (selectedNode) {
        selectedNode.stopDrag();
        selectedNode = null;
    }
});

document.getElementById('clearBtn').addEventListener('click', () => {
    nodes.length = 0;
});

document.getElementById('randomBtn').addEventListener('click', () => {
    nodes.forEach(node => {
        node.x = Math.random() * (canvas.width - 100) + 50;
        node.y = Math.random() * (canvas.height - 100) + 50;
    });
});

// Initialize
resizeCanvas();
window.addEventListener('resize', resizeCanvas);
animate();