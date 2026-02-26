class TruthParticle {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.life = Math.random() * 100 + 50;
        this.maxLife = this.life;
        this.size = Math.random() * 3 + 1;
        this.hue = Math.random() * 60 + 180; // Blue to cyan range
        this.influence = 0;
    }

    update(mouseX, mouseY, mouseActive) {
        // Apply mouse influence when active
        if (mouseActive) {
            const dx = mouseX - this.x;
            const dy = mouseY - this.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < 100) {
                this.influence = Math.max(this.influence, (100 - distance) / 100);
                const force = (100 - distance) / 1000;
                this.vx += (dx / distance) * force;
                this.vy += (dy / distance) * force;
            }
        }

        // Apply truth-seeking behavior
        this.vx += (Math.random() - 0.5) * 0.1;
        this.vy += (Math.random() - 0.5) * 0.1;

        // Limit velocity
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > 3) {
            this.vx = (this.vx / speed) * 3;
            this.vy = (this.vy / speed) * 3;
        }

        // Update position
        this.x += this.vx;
        this.y += this.vy;

        // Wrap around edges
        if (this.x < 0) this.x = canvas.width;
        if (this.x > canvas.width) this.x = 0;
        if (this.y < 0) this.y = canvas.height;
        if (this.y > canvas.height) this.y = 0;

        // Fade influence over time
        this.influence *= 0.98;

        // Age the particle
        this.life--;
    }

    draw(ctx) {
        const alpha = this.life / this.maxLife;
        const influenceHue = this.hue + (this.influence * 60); // Shift toward yellow when influenced

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = `hsl(${influenceHue}, 70%, ${50 + this.influence * 30}%)`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();

        // Add glow effect when influenced
        if (this.influence > 0.1) {
            ctx.shadowColor = `hsl(${influenceHue}, 70%, 60%)`;
            ctx.shadowBlur = this.influence * 20;
            ctx.fill();
        }

        ctx.restore();
    }
}

class TruthSeeker {
    constructor() {
        this.canvas = document.getElementById('canvas');
        this.ctx = this.canvas.getContext('2d');
        this.particles = [];
        this.mouseX = 0;
        this.mouseY = 0;
        this.mouseActive = false;
        this.resize();
        this.initParticles();
        this.bindEvents();
        this.animate();
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    initParticles() {
        this.particles = [];
        const particleCount = Math.min(200, Math.floor((this.canvas.width * this.canvas.height) / 10000));

        for (let i = 0; i < particleCount; i++) {
            const x = Math.random() * this.canvas.width;
            const y = Math.random() * this.canvas.height;
            this.particles.push(new TruthParticle(x, y));
        }
    }

    bindEvents() {
        window.addEventListener('resize', () => {
            this.resize();
            this.initParticles();
        });

        this.canvas.addEventListener('mousedown', (e) => {
            this.mouseActive = true;
            this.updateMouse(e);
        });

        this.canvas.addEventListener('mousemove', (e) => {
            this.updateMouse(e);
        });

        this.canvas.addEventListener('mouseup', () => {
            this.mouseActive = false;
        });

        this.canvas.addEventListener('mouseleave', () => {
            this.mouseActive = false;
        });

        // Touch support
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.mouseActive = true;
            this.updateMouse(e.touches[0]);
        });

        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            this.updateMouse(e.touches[0]);
        });

        this.canvas.addEventListener('touchend', () => {
            this.mouseActive = false;
        });
    }

    updateMouse(e) {
        const rect = this.canvas.getBoundingClientRect();
        this.mouseX = e.clientX - rect.left;
        this.mouseY = e.clientY - rect.top;
    }

    animate() {
        // Clear with slight trail effect
        this.ctx.fillStyle = 'rgba(10, 10, 10, 0.1)';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // Update and draw particles
        this.particles.forEach(particle => {
            particle.update(this.mouseX, this.mouseY, this.mouseActive);
            particle.draw(this.ctx);
        });

        // Remove dead particles and add new ones
        this.particles = this.particles.filter(p => p.life > 0);
        while (this.particles.length < 150) {
            const x = Math.random() * this.canvas.width;
            const y = Math.random() * this.canvas.height;
            this.particles.push(new TruthParticle(x, y));
        }

        requestAnimationFrame(() => this.animate());
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    new TruthSeeker();
});