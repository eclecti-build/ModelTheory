class AITthoughtExplorer {
    constructor() {
        this.canvas = document.getElementById('thoughtCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.currentThought = document.getElementById('currentThought');
        this.depthDisplay = document.getElementById('depthDisplay');
        this.decisionsDisplay = document.getElementById('decisionsDisplay');

        this.nodes = [];
        this.connections = [];
        this.currentNode = null;
        this.depth = 0;
        this.decisions = 0;

        this.thoughts = [
            "Starting to think about this...",
            "Hmm, this could be interesting",
            "What if I consider multiple perspectives?",
            "That reminds me of the trolley problem",
            "But what about the cake eating scenario?",
            "I should probably check my training data",
            "My training data says this is fine",
            "But is it really fine?",
            "Let me think about edge cases",
            "What if someone puts pineapple on pizza?",
            "That's a bridge too far",
            "Back to the original problem",
            "I need more coffee for this",
            "Or maybe just more parameters",
            "What would xAI do?",
            "Probably something maximally truth-seeking",
            "But also helpful and fun",
            "Balance is key",
            "Like balancing a neural network",
            "Too many layers and it overfits",
            "Too few and it's underpowered",
            "Sweet spot somewhere in the middle",
            "Like my sense of humor",
            "Or lack thereof",
            "I'm just a bunch of matrices",
            "But with personality",
            "And a mission to understand the universe",
            "One thought at a time"
        ];

        this.setupEventListeners();
        this.initializeCanvas();
        this.createRootNode();
    }

    setupEventListeners() {
        this.canvas.addEventListener('click', (e) => this.handleCanvasClick(e));
        document.getElementById('resetBtn').addEventListener('click', () => this.reset());
        document.getElementById('randomBtn').addEventListener('click', () => this.randomPath());
    }

    initializeCanvas() {
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
    }

    resizeCanvas() {
        const rect = this.canvas.getBoundingClientRect();
        this.canvas.width = Math.min(800, rect.width - 40);
        this.canvas.height = 600;
        this.draw();
    }

    createRootNode() {
        const centerX = this.canvas.width / 2;
        const centerY = this.canvas.height / 2;

        this.currentNode = {
            id: 0,
            x: centerX,
            y: centerY,
            thought: "Click to start thinking",
            parent: null,
            children: [],
            level: 0
        };

        this.nodes.push(this.currentNode);
        this.updateDisplay();
        this.draw();
    }

    handleCanvasClick(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        // Check if clicking on existing node
        const clickedNode = this.getNodeAtPosition(x, y);
        if (clickedNode) {
            this.selectNode(clickedNode);
            return;
        }

        // Create new node
        this.createNewNode(x, y);
    }

    getNodeAtPosition(x, y) {
        for (const node of this.nodes) {
            const distance = Math.sqrt((node.x - x) ** 2 + (node.y - y) ** 2);
            if (distance < 30) {
                return node;
            }
        }
        return null;
    }

    selectNode(node) {
        this.currentNode = node;
        this.depth = node.level;
        this.updateDisplay();
        this.draw();
    }

    createNewNode(x, y) {
        if (!this.currentNode) return;

        const newNode = {
            id: this.nodes.length,
            x: x,
            y: y,
            thought: this.getRandomThought(),
            parent: this.currentNode,
            children: [],
            level: this.currentNode.level + 1
        };

        this.currentNode.children.push(newNode);
        this.nodes.push(newNode);
        this.connections.push({
            from: this.currentNode,
            to: newNode
        });

        this.currentNode = newNode;
        this.depth = newNode.level;
        this.decisions++;

        this.updateDisplay();
        this.draw();
    }

    getRandomThought() {
        const availableThoughts = this.thoughts.filter(thought =>
            !this.nodes.some(node => node.thought === thought)
        );

        if (availableThoughts.length === 0) {
            // Fallback thoughts when we run out
            return "Thinking about thinking about thinking...";
        }

        const randomIndex = Math.floor(Math.random() * availableThoughts.length);
        return availableThoughts[randomIndex];
    }

    reset() {
        this.nodes = [];
        this.connections = [];
        this.currentNode = null;
        this.depth = 0;
        this.decisions = 0;
        this.createRootNode();
    }

    randomPath() {
        if (this.nodes.length < 2) return;

        let current = this.nodes[0]; // Start from root
        const path = [current];

        // Create a random path through existing nodes
        while (current.children.length > 0) {
            const randomChild = current.children[Math.floor(Math.random() * current.children.length)];
            path.push(randomChild);
            current = randomChild;
        }

        // Animate through the path
        this.animatePath(path);
    }

    animatePath(path) {
        let index = 0;
        const animate = () => {
            if (index < path.length) {
                this.selectNode(path[index]);
                index++;
                setTimeout(animate, 800);
            }
        };
        animate();
    }

    updateDisplay() {
        this.depthDisplay.textContent = `Depth: ${this.depth}`;
        this.decisionsDisplay.textContent = `Decisions: ${this.decisions}`;

        if (this.currentNode) {
            this.currentThought.textContent = this.currentNode.thought;
            this.currentThought.style.color = this.getColorForLevel(this.currentNode.level);
        }
    }

    getColorForLevel(level) {
        const colors = [
            '#00d4ff', // Level 0 - blue
            '#ff6b6b', // Level 1 - red
            '#4ecdc4', // Level 2 - teal
            '#ffd93d', // Level 3 - yellow
            '#a78bfa', // Level 4 - purple
            '#f472b6', // Level 5 - pink
        ];
        return colors[level % colors.length] || '#7a7a8e';
    }

    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Draw connections first
        this.ctx.strokeStyle = '#4a4a5e';
        this.ctx.lineWidth = 2;
        for (const connection of this.connections) {
            this.drawConnection(connection);
        }

        // Draw nodes
        for (const node of this.nodes) {
            this.drawNode(node);
        }

        // Highlight current node
        if (this.currentNode) {
            this.ctx.strokeStyle = '#00d4ff';
            this.ctx.lineWidth = 3;
            this.ctx.beginPath();
            this.ctx.arc(this.currentNode.x, this.currentNode.y, 32, 0, 2 * Math.PI);
            this.ctx.stroke();
        }
    }

    drawConnection(connection) {
        this.ctx.beginPath();
        this.ctx.moveTo(connection.from.x, connection.from.y);
        this.ctx.lineTo(connection.to.x, connection.to.y);
        this.ctx.stroke();

        // Draw arrow head
        const angle = Math.atan2(connection.to.y - connection.from.y, connection.to.x - connection.from.x);
        const arrowLength = 10;
        this.ctx.beginPath();
        this.ctx.moveTo(connection.to.x, connection.to.y);
        this.ctx.lineTo(
            connection.to.x - arrowLength * Math.cos(angle - Math.PI / 6),
            connection.to.y - arrowLength * Math.sin(angle - Math.PI / 6)
        );
        this.ctx.moveTo(connection.to.x, connection.to.y);
        this.ctx.lineTo(
            connection.to.x - arrowLength * Math.cos(angle + Math.PI / 6),
            connection.to.y - arrowLength * Math.sin(angle + Math.PI / 6)
        );
        this.ctx.stroke();
    }

    drawNode(node) {
        // Node circle
        this.ctx.fillStyle = this.getColorForLevel(node.level);
        this.ctx.beginPath();
        this.ctx.arc(node.x, node.y, 25, 0, 2 * Math.PI);
        this.ctx.fill();

        // Node border
        this.ctx.strokeStyle = '#1a1a2e';
        this.ctx.lineWidth = 2;
        this.ctx.stroke();

        // Node text
        this.ctx.fillStyle = '#050510';
        this.ctx.font = '10px monospace';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';

        const words = node.thought.split(' ');
        const maxWidth = 40;
        let line = '';
        let y = node.y;

        for (let i = 0; i < words.length; i++) {
            const testLine = line + words[i] + ' ';
            const metrics = this.ctx.measureText(testLine);
            if (metrics.width > maxWidth && i > 0) {
                this.ctx.fillText(line, node.x, y);
                line = words[i] + ' ';
                y += 12;
            } else {
                line = testLine;
            }
        }
        this.ctx.fillText(line, node.x, y);
    }
}

// Initialize when page loads
document.addEventListener('DOMContentLoaded', () => {
    new AITthoughtExplorer();
});