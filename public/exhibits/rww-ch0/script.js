class Particle {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.ax = 0;
        this.ay = 0;
        this.size = Math.random() * 3 + 1;
        this.color = this.getRandomColor();
        this.life = Math.random() * 100 + 50;
        this.maxLife = this.life;
    }

    getRandomColor() {
        const colors = [
            '#ff6b6b', '#4ecdc4', '#45b7d1', '#f9ca24',
            '#f0932b', '#eb4d4b', '#6c5ce7', '#a29bfe',
            '#fd79a8', '#00b894'
        ];
        return colors[Math.floor(Math.random() * colors.length)];
    }

    update(mouseX, mouseY, mode) {
        // Apply forces based on mouse interaction
        if (mouseX !== null && mouseY !== null) {
            const dx = mouseX - this.x;
            const dy = mouseY - this.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            const force = Math.min(500 / (distance * distance + 1), 0.5);

            if (mode === 'attract') {
                this.ax += (dx / distance) * force;
                this.ay += (dy / distance) * force;
            } else if (mode === 'repel') {
                this.ax -= (dx / distance) * force;
                this.ay -= (dy / distance) * force;
            }
        }

        // Apply damping
        this.ax *= 0.95;
        this.ay *= 0.95;

        // Update velocity
        this.vx += this.ax;
        this.vy += this.ay;

        // Apply velocity damping
        this.vx *= 0.99;
        this.vy *= 0.99;

        // Update position
        this.x += this.vx;
        this.y += this.vy;

        // Wrap around edges
        if (this.x < 0) this.x = canvas.width;
        if (this.x > canvas.width) this.x = 0;
        if (this.y < 0) this.y = canvas.height;
        if (this.y > canvas.height) this.y = 0;

        // Age particle
        this.life--;

        // Fade color based on life
        const alpha = this.life / this.maxLife;
        this.currentColor = this.color + Math.floor(alpha * 255).toString(16).padStart(2, '0');
    }

    draw(ctx) {
        const alpha = this.life / this.maxLife;
        ctx.globalAlpha = alpha;

        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();

        // Add glow effect
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.globalAlpha = 1;
    }

    isDead() {
        return this.life <= 0;
    }
}

class ChaosGarden {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.particles = [];
        this.mouseX = null;
        this.mouseY = null;
        this.mode = 'attract';
        this.maxParticles = 150;

        this.resize();
        this.bindEvents();
        this.animate();

        // Auto-add particles
        setInterval(() => {
            if (this.particles.length < this.maxParticles) {
                this.addParticle();
            }
        }, 200);
    }

    resize() {
        this.canvas.width = this.canvas.offsetWidth;
        this.canvas.height = this.canvas.offsetHeight;
    }

    bindEvents() {
        this.canvas.addEventListener('mousemove', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            this.mouseX = e.clientX - rect.left;
            this.mouseY = e.clientY - rect.top;
        });

        this.canvas.addEventListener('mouseleave', () => {
            this.mouseX = null;
            this.mouseY = null;
        });

        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            const rect = this.canvas.getBoundingClientRect();
            const touch = e.touches[0];
            this.mouseX = touch.clientX - rect.left;
            this.mouseY = touch.clientY - rect.top;
        });

        this.canvas.addEventListener('touchend', () => {
            this.mouseX = null;
            this.mouseY = null;
        });

        window.addEventListener('resize', () => this.resize());
    }

    addParticle() {
        const x = Math.random() * this.canvas.width;
        const y = Math.random() * this.canvas.height;
        this.particles.push(new Particle(x, y));
    }

    reset() {
        this.particles = [];
    }

    setMode(mode) {
        this.mode = mode;
    }

    animate() {
        // Clear canvas with fade effect
        this.ctx.fillStyle = 'rgba(10, 10, 10, 0.1)';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // Update and draw particles
        this.particles = this.particles.filter(particle => {
            particle.update(this.mouseX, this.mouseY, this.mode);
            particle.draw(this.ctx);
            return !particle.isDead();
        });

        // Update stats
        const statsElement = document.getElementById('particle-count');
        if (statsElement) {
            statsElement.textContent = `${this.particles.length} particles`;
        }

        requestAnimationFrame(() => this.animate());
    }
}

// Initialize the garden
const canvas = document.getElementById('garden');
const garden = new ChaosGarden(canvas);

// Bind controls
document.getElementById('reset').addEventListener('click', () => garden.reset());
document.getElementById('attract').addEventListener('click', () => garden.setMode('attract'));
document.getElementById('repel').addEventListener('click', () => garden.setMode('repel'));