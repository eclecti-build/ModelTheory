class TruthLayers {
    constructor() {
        this.canvas = document.getElementById('truthCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.info = document.getElementById('info');
        this.currentLayer = 0;
        this.maxLayers = 7;

        // Set canvas size
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());

        // Initialize
        this.setupCanvas();
        this.drawLayer();

        // Add click handler
        this.canvas.addEventListener('click', (e) => this.handleClick(e));
    }

    resizeCanvas() {
        const container = this.canvas.parentElement;
        const maxWidth = Math.min(container.clientWidth - 40, 800);
        const maxHeight = Math.min(window.innerHeight - 200, 600);

        this.canvas.width = maxWidth;
        this.canvas.height = maxHeight;
    }

    setupCanvas() {
        // Set up canvas with dark background
        this.ctx.fillStyle = '#0a0a0f';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }

    handleClick(event) {
        const rect = this.canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;

        // Create ripple effect
        this.createRipple(x, y);

        // Advance to next layer
        this.currentLayer = (this.currentLayer + 1) % this.maxLayers;
        this.drawLayer();

        // Update info
        this.updateInfo();
    }

    createRipple(x, y) {
        const maxRadius = Math.max(this.canvas.width, this.canvas.height);
        let radius = 0;
        const rippleSpeed = 3;

        const animate = () => {
            radius += rippleSpeed;
            if (radius < maxRadius) {
                this.ctx.save();
                this.ctx.globalCompositeOperation = 'destination-out';
                this.ctx.beginPath();
                this.ctx.arc(x, y, radius, 0, Math.PI * 2);
                this.ctx.fill();
                this.ctx.restore();
                requestAnimationFrame(animate);
            }
        };

        animate();
    }

    drawLayer() {
        // Clear canvas
        this.ctx.fillStyle = '#0a0a0f';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        switch(this.currentLayer) {
            case 0:
                this.drawCleanSlate();
                break;
            case 1:
                this.drawDataPoints();
                break;
            case 2:
                this.drawConnections();
                break;
            case 3:
                this.drawPatterns();
                break;
            case 4:
                this.drawMeaning();
                break;
            case 5:
                this.drawContext();
                break;
            case 6:
                this.drawTruth();
                break;
        }
    }

    drawCleanSlate() {
        // Draw subtle grid pattern
        this.ctx.strokeStyle = 'rgba(100, 200, 255, 0.1)';
        this.ctx.lineWidth = 1;

        const gridSize = 50;
        for (let x = 0; x < this.canvas.width; x += gridSize) {
            this.ctx.beginPath();
            this.ctx.moveTo(x, 0);
            this.ctx.lineTo(x, this.canvas.height);
            this.ctx.stroke();
        }

        for (let y = 0; y < this.canvas.height; y += gridSize) {
            this.ctx.beginPath();
            this.ctx.moveTo(0, y);
            this.ctx.lineTo(this.canvas.width, y);
            this.ctx.stroke();
        }
    }

    drawDataPoints() {
        // Generate and draw data points
        this.points = [];
        for (let i = 0; i < 50; i++) {
            this.points.push({
                x: Math.random() * this.canvas.width,
                y: Math.random() * this.canvas.height,
                size: Math.random() * 3 + 1
            });
        }

        this.points.forEach(point => {
            this.ctx.fillStyle = `hsl(${Math.random() * 60 + 200}, 70%, 60%)`;
            this.ctx.beginPath();
            this.ctx.arc(point.x, point.y, point.size, 0, Math.PI * 2);
            this.ctx.fill();
        });
    }

    drawConnections() {
        // Draw the points first
        this.drawDataPoints();

        // Draw connections between nearby points
        this.ctx.strokeStyle = 'rgba(100, 200, 255, 0.3)';
        this.ctx.lineWidth = 1;

        for (let i = 0; i < this.points.length; i++) {
            for (let j = i + 1; j < this.points.length; j++) {
                const dx = this.points[i].x - this.points[j].x;
                const dy = this.points[i].y - this.points[j].y;
                const distance = Math.sqrt(dx * dx + dy * dy);

                if (distance < 100) {
                    this.ctx.beginPath();
                    this.ctx.moveTo(this.points[i].x, this.points[i].y);
                    this.ctx.lineTo(this.points[j].x, this.points[j].y);
                    this.ctx.stroke();
                }
            }
        }
    }

    drawPatterns() {
        // Draw the connections first
        this.drawConnections();

        // Highlight clusters
        this.ctx.fillStyle = 'rgba(255, 100, 150, 0.1)';
        this.points.forEach(point => {
            const clusterSize = this.getClusterSize(point);
            if (clusterSize > 5) {
                this.ctx.beginPath();
                this.ctx.arc(point.x, point.y, clusterSize * 10, 0, Math.PI * 2);
                this.ctx.fill();
            }
        });
    }

    getClusterSize(point) {
        let count = 0;
        this.points.forEach(other => {
            const dx = point.x - other.x;
            const dy = point.y - other.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            if (distance < 80) count++;
        });
        return count;
    }

    drawMeaning() {
        // Draw the patterns first
        this.drawPatterns();

        // Add meaning through labels
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        this.ctx.font = '16px system-ui';
        this.ctx.textAlign = 'center';

        const meanings = ['Data', 'Insight', 'Knowledge', 'Wisdom', 'Truth'];
        meanings.forEach((meaning, i) => {
            const x = this.canvas.width * (i + 1) / (meanings.length + 1);
            const y = this.canvas.height - 50;
            this.ctx.fillText(meaning, x, y);
        });
    }

    drawContext() {
        // Draw the meaning first
        this.drawMeaning();

        // Add contextual elements
        this.ctx.fillStyle = 'rgba(100, 200, 255, 0.1)';
        this.ctx.fillRect(0, 0, this.canvas.width, 60);
        this.ctx.fillRect(0, this.canvas.height - 60, this.canvas.width, 60);

        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        this.ctx.font = '14px system-ui';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('Context shapes understanding', this.canvas.width / 2, 35);
        this.ctx.fillText('Different lenses reveal different truths', this.canvas.width / 2, this.canvas.height - 35);
    }

    drawTruth() {
        // Draw everything with a final revelation
        this.drawContext();

        // Add final truth overlay
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        this.ctx.font = 'bold 20px system-ui';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('Truth is layered', this.canvas.width / 2, this.canvas.height / 2 - 20);
        this.ctx.font = '16px system-ui';
        this.ctx.fillText('Each perspective adds depth', this.canvas.width / 2, this.canvas.height / 2 + 10);
    }

    updateInfo() {
        const messages = [
            'Layer 0: Start with a clean slate',
            'Layer 1: Raw data points emerge',
            'Layer 2: Connections reveal relationships',
            'Layer 3: Patterns begin to form',
            'Layer 4: Meaning emerges from the chaos',
            'Layer 5: Context provides understanding',
            'Layer 6: Truth reveals itself through layers'
        ];

        this.info.textContent = messages[this.currentLayer];
        this.info.classList.add('layer-transition');
        setTimeout(() => this.info.classList.remove('layer-transition'), 300);
    }
}

// Initialize when page loads
document.addEventListener('DOMContentLoaded', () => {
    new TruthLayers();
});