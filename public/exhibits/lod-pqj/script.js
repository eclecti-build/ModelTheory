class TruthSeeker {
    constructor(x, y, canvas) {
        this.x = x;
        this.y = y;
        this.canvas = canvas;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.size = Math.random() * 3 + 1;
        this.color = this.getRandomColor();
        this.trail = [];
        this.maxTrail = 20;
        this.curiosity = Math.random() * 0.02 + 0.01; // How strongly attracted to truth
        this.wanderStrength = Math.random() * 0.5 + 0.5; // How much random movement
    }

    getRandomColor() {
        const colors = [
            '#ff6b6b', '#4ecdc4', '#45b7d1', '#96ceb4',
            '#ffeaa7', '#dda0dd', '#98d8c8', '#f7dc6f'
        ];
        return colors[Math.floor(Math.random() * colors.length)];
    }

    update(truthPoints) {
        // Add current position to trail
        this.trail.push({ x: this.x, y: this.y });
        if (this.trail.length > this.maxTrail) {
            this.trail.shift();
        }

        // Calculate forces from truth points
        let forceX = 0;
        let forceY = 0;

        truthPoints.forEach(point => {
            const dx = point.x - this.x;
            const dy = point.y - this.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance > 0) {
                // Attraction force decreases with distance
                const force = this.curiosity / (distance * distance + 1);
                forceX += (dx / distance) * force;
                forceY += (dy / distance) * force;
            }
        });

        // Add wandering behavior
        forceX += (Math.random() - 0.5) * this.wanderStrength;
        forceY += (Math.random() - 0.5) * this.wanderStrength;

        // Apply forces
        this.vx += forceX * 0.1;
        this.vy += forceY * 0.1;

        // Dampen velocity
        this.vx *= 0.98;
        this.vy *= 0.98;

        // Limit velocity
        const maxSpeed = 3;
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > maxSpeed) {
            this.vx = (this.vx / speed) * maxSpeed;
            this.vy = (this.vy / speed) * maxSpeed;
        }

        // Update position
        this.x += this.vx;
        this.y += this.vy;

        // Wrap around edges
        if (this.x < 0) this.x = this.canvas.width;
        if (this.x > this.canvas.width) this.x = 0;
        if (this.y < 0) this.y = this.canvas.height;
        if (this.y > this.canvas.height) this.y = 0;
    }

    draw(ctx) {
        // Draw trail
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.3;

        for (let i = 1; i < this.trail.length; i++) {
            const prev = this.trail[i - 1];
            const curr = this.trail[i];
            const alpha = i / this.trail.length;
            ctx.globalAlpha = alpha * 0.5;
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(curr.x, curr.y);
            ctx.stroke();
        }

        // Draw seeker
        ctx.globalAlpha = 1;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();

        // Draw glow effect
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size * 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    }
}

class TruthExhibit {
    constructor() {
        this.canvas = document.getElementById('truthCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.seekers = [];
        this.truthPoints = [];
        this.animationId = null;

        this.resizeCanvas();
        this.setupEventListeners();
        this.createInitialSeekers();
        this.animate();

        window.addEventListener('resize', () => this.resizeCanvas());
    }

    resizeCanvas() {
        const rect = this.canvas.getBoundingClientRect();
        this.canvas.width = Math.min(rect.width, window.innerWidth - 40);
        this.canvas.height = Math.min(600, window.innerHeight - 200);
    }

    setupEventListeners() {
        this.canvas.addEventListener('click', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            this.addTruthPoint(x, y);
        });

        document.getElementById('resetBtn').addEventListener('click', () => {
            this.resetSeekers();
        });
    }

    createInitialSeekers() {
        const numSeekers = 50;
        for (let i = 0; i < numSeekers; i++) {
            const x = Math.random() * this.canvas.width;
            const y = Math.random() * this.canvas.height;
            this.seekers.push(new TruthSeeker(x, y, this.canvas));
        }
        this.updateStats();
    }

    addTruthPoint(x, y) {
        this.truthPoints.push({ x, y, age: 0, maxAge: 600 }); // Lasts about 10 seconds at 60fps
    }

    resetSeekers() {
        this.seekers = [];
        this.truthPoints = [];
        this.createInitialSeekers();
    }

    updateStats() {
        const seekerCount = this.seekers.length;
        const truthDensity = this.calculateTruthDensity();

        document.getElementById('seekerCount').textContent = `Seekers: ${seekerCount}`;
        document.getElementById('truthFound').textContent = `Truth Found: ${Math.round(truthDensity)}%`;
    }

    calculateTruthDensity() {
        if (this.seekers.length === 0) return 0;

        let clusteredSeekers = 0;
        const clusterRadius = 30;

        this.seekers.forEach(seeker => {
            let nearTruth = false;
            this.truthPoints.forEach(point => {
                const dx = point.x - seeker.x;
                const dy = point.y - seeker.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                if (distance < clusterRadius) {
                    nearTruth = true;
                }
            });
            if (nearTruth) clusteredSeekers++;
        });

        return (clusteredSeekers / this.seekers.length) * 100;
    }

    animate() {
        // Clear canvas with slight trail effect
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // Update truth points (age them)
        this.truthPoints = this.truthPoints.filter(point => {
            point.age++;
            return point.age < point.maxAge;
        });

        // Update seekers
        this.seekers.forEach(seeker => {
            seeker.update(this.truthPoints);
        });

        // Draw truth points
        this.truthPoints.forEach(point => {
            const alpha = 1 - (point.age / point.maxAge);
            this.ctx.globalAlpha = alpha;
            this.ctx.fillStyle = '#ffffff';
            this.ctx.beginPath();
            this.ctx.arc(point.x, point.y, 8, 0, Math.PI * 2);
            this.ctx.fill();

            // Glow effect
            this.ctx.shadowColor = '#ffffff';
            this.ctx.shadowBlur = 20;
            this.ctx.beginPath();
            this.ctx.arc(point.x, point.y, 12, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.shadowBlur = 0;
        });

        this.ctx.globalAlpha = 1;

        // Draw seekers
        this.seekers.forEach(seeker => {
            seeker.draw(this.ctx);
        });

        // Update stats occasionally
        if (Math.random() < 0.02) {
            this.updateStats();
        }

        this.animationId = requestAnimationFrame(() => this.animate());
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new TruthExhibit();
});