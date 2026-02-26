class NeuralNode {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.radius = 3 + Math.random() * 4;
        this.color = this.getRandomColor();
        this.connections = [];
        this.age = 0;
        this.maxAge = 300 + Math.random() * 200;
        this.energy = 1;
    }

    getRandomColor() {
        const colors = [
            '#00d4aa', // Grok green
            '#ff6b6b', // Coral
            '#4ecdc4', // Teal
            '#45b7d1', // Blue
            '#f9ca24', // Yellow
            '#f0932b', // Orange
            '#eb4d4b', // Red
            '#6c5ce7', // Purple
        ];
        return colors[Math.floor(Math.random() * colors.length)];
    }

    update(canvas) {
        this.x += this.vx;
        this.y += this.vy;
        this.age++;

        // Bounce off walls
        if (this.x <= this.radius || this.x >= canvas.width - this.radius) {
            this.vx *= -0.8;
            this.x = Math.max(this.radius, Math.min(canvas.width - this.radius, this.x));
        }
        if (this.y <= this.radius || this.y >= canvas.height - this.radius) {
            this.vy *= -0.8;
            this.y = Math.max(this.radius, Math.min(canvas.height - this.radius, this.y));
        }

        // Add some friction
        this.vx *= 0.99;
        this.vy *= 0.99;

        // Fade out over time
        this.energy = Math.max(0, 1 - (this.age / this.maxAge));
    }

    draw(ctx) {
        const alpha = this.energy * 0.8;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();

        // Add glow effect
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius * 0.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    isDead() {
        return this.energy <= 0;
    }
}

class NeuralDrift {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.nodes = [];
        this.connectionDistance = 80;
        this.maxNodes = 50;

        this.resize();
        this.setupEventListeners();
        this.animate();
    }

    resize() {
        const rect = this.canvas.getBoundingClientRect();
        this.canvas.width = rect.width;
        this.canvas.height = rect.height;
    }

    setupEventListeners() {
        this.canvas.addEventListener('click', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            this.addNode(x, y);
        });

        window.addEventListener('resize', () => this.resize());
    }

    addNode(x, y) {
        if (this.nodes.length < this.maxNodes) {
            this.nodes.push(new NeuralNode(x, y));
            this.updateStats();
        }
    }

    updateStats() {
        const thoughtCount = document.getElementById('thought-count');
        const connectionCount = document.getElementById('connection-count');

        let connections = 0;
        this.nodes.forEach(node => {
            connections += node.connections.length;
        });
        connections /= 2; // Each connection is counted twice

        thoughtCount.textContent = `${this.nodes.length} thoughts`;
        connectionCount.textContent = `${Math.floor(connections)} connections`;
    }

    findConnections() {
        // Clear previous connections
        this.nodes.forEach(node => node.connections = []);

        // Find new connections
        for (let i = 0; i < this.nodes.length; i++) {
            for (let j = i + 1; j < this.nodes.length; j++) {
                const node1 = this.nodes[i];
                const node2 = this.nodes[j];
                const distance = Math.sqrt(
                    Math.pow(node1.x - node2.x, 2) + Math.pow(node1.y - node2.y, 2)
                );

                if (distance < this.connectionDistance) {
                    node1.connections.push({ node: node2, distance });
                    node2.connections.push({ node: node1, distance });
                }
            }
        }
    }

    drawConnections() {
        this.ctx.strokeStyle = 'rgba(0, 212, 170, 0.3)';
        this.ctx.lineWidth = 1;

        this.nodes.forEach(node => {
            node.connections.forEach(connection => {
                const alpha = (1 - connection.distance / this.connectionDistance) * node.energy * connection.node.energy;
                this.ctx.save();
                this.ctx.globalAlpha = alpha;
                this.ctx.beginPath();
                this.ctx.moveTo(node.x, node.y);
                this.ctx.lineTo(connection.node.x, connection.node.y);
                this.ctx.stroke();
                this.ctx.restore();
            });
        });
    }

    animate() {
        // Clear canvas with fade effect
        this.ctx.fillStyle = 'rgba(5, 5, 16, 0.1)';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // Update and draw nodes
        this.nodes = this.nodes.filter(node => {
            node.update(this.canvas);
            if (node.isDead()) return false;
            node.draw(this.ctx);
            return true;
        });

        // Find and draw connections
        this.findConnections();
        this.drawConnections();

        // Add some initial nodes if empty
        if (this.nodes.length === 0 && Math.random() < 0.02) {
            this.addNode(
                Math.random() * this.canvas.width,
                Math.random() * this.canvas.height
            );
        }

        requestAnimationFrame(() => this.animate());
    }

    reset() {
        this.nodes = [];
        this.updateStats();
    }
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('neural-canvas');
    const neuralDrift = new NeuralDrift(canvas);

    document.getElementById('reset-btn').addEventListener('click', () => {
        neuralDrift.reset();
    });
});