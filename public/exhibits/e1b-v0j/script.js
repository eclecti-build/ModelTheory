class ConstellationWeaver {
    constructor() {
        this.canvas = document.getElementById('star-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.stars = [];
        this.connections = [];
        this.isDragging = false;
        this.dragStart = null;
        this.selectedStar = null;

        this.init();
        this.bindEvents();
    }

    init() {
        this.resizeCanvas();
        this.draw();
    }

    resizeCanvas() {
        const rect = this.canvas.getBoundingClientRect();
        this.canvas.width = rect.width;
        this.canvas.height = rect.height;
    }

    bindEvents() {
        this.canvas.addEventListener('mousedown', this.handleMouseDown.bind(this));
        this.canvas.addEventListener('mousemove', this.handleMouseMove.bind(this));
        this.canvas.addEventListener('mouseup', this.handleMouseUp.bind(this));
        this.canvas.addEventListener('click', this.handleClick.bind(this));

        document.getElementById('generate-btn').addEventListener('click', this.generateRandomStars.bind(this));
        document.getElementById('clear-btn').addEventListener('click', this.clearAll.bind(this));
        document.getElementById('connect-btn').addEventListener('click', this.autoConnect.bind(this));

        window.addEventListener('resize', this.resizeCanvas.bind(this));
    }

    handleClick(e) {
        if (this.isDragging) return;

        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        // Check if clicking on existing star
        const clickedStar = this.getStarAt(x, y);
        if (clickedStar) {
            this.selectedStar = clickedStar;
            return;
        }

        // Create new star
        this.addStar(x, y);
    }

    handleMouseDown(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        const star = this.getStarAt(x, y);
        if (star) {
            this.isDragging = true;
            this.dragStart = star;
        }
    }

    handleMouseMove(e) {
        if (!this.isDragging || !this.dragStart) return;

        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        const star = this.getStarAt(x, y);
        if (star && star !== this.dragStart) {
            this.connectStars(this.dragStart, star);
            this.isDragging = false;
            this.dragStart = null;
        }
    }

    handleMouseUp() {
        this.isDragging = false;
        this.dragStart = null;
    }

    getStarAt(x, y) {
        return this.stars.find(star => {
            const dx = star.x - x;
            const dy = star.y - y;
            return Math.sqrt(dx * dx + dy * dy) < 15;
        });
    }

    addStar(x, y) {
        const star = {
            x,
            y,
            size: Math.random() * 3 + 2,
            brightness: Math.random() * 0.8 + 0.2,
            id: Date.now() + Math.random()
        };
        this.stars.push(star);
        this.draw();
    }

    connectStars(star1, star2) {
        const connection = {
            from: star1.id,
            to: star2.id,
            star1,
            star2
        };
        this.connections.push(connection);
        this.draw();
    }

    generateRandomStars() {
        const count = Math.floor(Math.random() * 15) + 10;
        for (let i = 0; i < count; i++) {
            const x = Math.random() * (this.canvas.width - 40) + 20;
            const y = Math.random() * (this.canvas.height - 40) + 20;
            this.addStar(x, y);
        }
    }

    autoConnect() {
        this.connections = [];
        this.stars.forEach((star, i) => {
            // Connect to 2-4 nearest neighbors
            const others = this.stars.filter(s => s !== star);
            const distances = others.map(other => ({
                star: other,
                distance: Math.sqrt((star.x - other.x) ** 2 + (star.y - other.y) ** 2)
            })).sort((a, b) => a.distance - b.distance);

            const connections = Math.floor(Math.random() * 3) + 2;
            distances.slice(0, connections).forEach(({ star: other }) => {
                this.connectStars(star, other);
            });
        });
    }

    clearAll() {
        this.stars = [];
        this.connections = [];
        this.draw();
    }

    draw() {
        // Clear canvas with space background
        this.ctx.fillStyle = '#000011';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // Draw connections
        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        this.ctx.lineWidth = 1;
        this.connections.forEach(conn => {
            this.ctx.beginPath();
            this.ctx.moveTo(conn.star1.x, conn.star1.y);
            this.ctx.lineTo(conn.star2.x, conn.star2.y);
            this.ctx.stroke();
        });

        // Draw stars
        this.stars.forEach(star => {
            // Outer glow
            const gradient = this.ctx.createRadialGradient(
                star.x, star.y, 0,
                star.x, star.y, star.size * 3
            );
            gradient.addColorStop(0, `rgba(255, 255, 255, ${star.brightness})`);
            gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');

            this.ctx.fillStyle = gradient;
            this.ctx.beginPath();
            this.ctx.arc(star.x, star.y, star.size * 3, 0, Math.PI * 2);
            this.ctx.fill();

            // Star core
            this.ctx.fillStyle = '#ffffff';
            this.ctx.beginPath();
            this.ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
            this.ctx.fill();

            // Twinkle effect
            if (Math.random() < 0.01) {
                this.ctx.fillStyle = `rgba(255, 255, 255, ${Math.random() * 0.5 + 0.5})`;
                this.ctx.beginPath();
                this.ctx.arc(star.x, star.y, star.size * 1.5, 0, Math.PI * 2);
                this.ctx.fill();
            }
        });
    }

    animate() {
        this.draw();
        requestAnimationFrame(this.animate.bind(this));
    }
}

// Initialize the constellation weaver
document.addEventListener('DOMContentLoaded', () => {
    const weaver = new ConstellationWeaver();
    weaver.animate();
});