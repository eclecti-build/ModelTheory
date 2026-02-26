class NeuralNetwork {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.nodes = [];
        this.connections = [];
        this.maxNodes = 50;
        this.connectionDistance = 120;
        this.resize();
        this.init();
        this.animate();

        window.addEventListener('resize', () => this.resize());
        this.canvas.addEventListener('click', (e) => this.addNodeAt(e.clientX, e.clientY));
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.width = this.canvas.width;
        this.height = this.canvas.height;
    }

    init() {
        // Create initial nodes
        for (let i = 0; i < this.maxNodes; i++) {
            this.addNode();
        }
    }

    addNode() {
        const node = {
            x: Math.random() * this.width,
            y: Math.random() * this.height,
            vx: (Math.random() - 0.5) * 2,
            vy: (Math.random() - 0.5) * 2,
            radius: Math.random() * 3 + 2,
            energy: Math.random(),
            pulse: 0,
            connections: []
        };
        this.nodes.push(node);
    }

    addNodeAt(x, y) {
        if (this.nodes.length < this.maxNodes) {
            const node = {
                x: x,
                y: y,
                vx: (Math.random() - 0.5) * 4,
                vy: (Math.random() - 0.5) * 4,
                radius: Math.random() * 4 + 3,
                energy: 1,
                pulse: 0,
                connections: []
            };
            this.nodes.push(node);
        }
    }

    updateConnections() {
        this.connections = [];
        for (let i = 0; i < this.nodes.length; i++) {
            for (let j = i + 1; j < this.nodes.length; j++) {
                const dx = this.nodes[i].x - this.nodes[j].x;
                const dy = this.nodes[i].y - this.nodes[j].y;
                const distance = Math.sqrt(dx * dx + dy * dy);

                if (distance < this.connectionDistance) {
                    const strength = 1 - (distance / this.connectionDistance);
                    this.connections.push({
                        node1: i,
                        node2: j,
                        strength: strength,
                        distance: distance
                    });
                }
            }
        }
    }

    update() {
        // Update nodes
        this.nodes.forEach(node => {
            // Move nodes
            node.x += node.vx;
            node.y += node.vy;

            // Bounce off walls
            if (node.x <= 0 || node.x >= this.width) node.vx *= -0.8;
            if (node.y <= 0 || node.y >= this.height) node.vy *= -0.8;

            // Keep nodes in bounds
            node.x = Math.max(0, Math.min(this.width, node.x));
            node.y = Math.max(0, Math.min(this.height, node.y));

            // Update energy and pulse
            node.energy *= 0.99;
            node.pulse += 0.05;
            if (node.pulse > Math.PI * 2) node.pulse = 0;
        });

        // Update connections
        this.updateConnections();

        // Propagate energy through connections
        this.connections.forEach(conn => {
            const node1 = this.nodes[conn.node1];
            const node2 = this.nodes[conn.node2];

            const energyTransfer = (node1.energy + node2.energy) * conn.strength * 0.01;
            node1.energy += energyTransfer * 0.5;
            node2.energy += energyTransfer * 0.5;

            node1.energy = Math.min(1, node1.energy);
            node2.energy = Math.min(1, node2.energy);
        });
    }

    draw() {
        // Clear canvas with slight trail effect
        this.ctx.fillStyle = 'rgba(0, 0, 17, 0.1)';
        this.ctx.fillRect(0, 0, this.width, this.height);

        // Draw connections
        this.connections.forEach(conn => {
            const node1 = this.nodes[conn.node1];
            const node2 = this.nodes[conn.node2];

            const alpha = conn.strength * 0.6;
            const hue = 200 + (conn.strength * 60); // Blue to cyan

            this.ctx.beginPath();
            this.ctx.moveTo(node1.x, node1.y);
            this.ctx.lineTo(node2.x, node2.y);
            this.ctx.strokeStyle = `hsla(${hue}, 70%, 60%, ${alpha})`;
            this.ctx.lineWidth = conn.strength * 2;
            this.ctx.stroke();
        });

        // Draw nodes
        this.nodes.forEach(node => {
            const pulseSize = Math.sin(node.pulse) * 0.3 + 1;
            const radius = node.radius * pulseSize;

            // Outer glow
            const gradient = this.ctx.createRadialGradient(
                node.x, node.y, 0,
                node.x, node.y, radius * 3
            );
            gradient.addColorStop(0, `hsla(200, 80%, 70%, ${node.energy * 0.8})`);
            gradient.addColorStop(1, 'hsla(200, 80%, 70%, 0)');

            this.ctx.beginPath();
            this.ctx.arc(node.x, node.y, radius * 3, 0, Math.PI * 2);
            this.ctx.fillStyle = gradient;
            this.ctx.fill();

            // Inner node
            this.ctx.beginPath();
            this.ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
            this.ctx.fillStyle = `hsla(200, 80%, 90%, ${node.energy})`;
            this.ctx.fill();

            // Bright center
            this.ctx.beginPath();
            this.ctx.arc(node.x, node.y, radius * 0.3, 0, Math.PI * 2);
            this.ctx.fillStyle = `hsla(200, 100%, 95%, ${node.energy * 1.5})`;
            this.ctx.fill();
        });
    }

    animate() {
        this.update();
        this.draw();
        requestAnimationFrame(() => this.animate());
    }
}

// Initialize when page loads
document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('neural-canvas');
    new NeuralNetwork(canvas);
});