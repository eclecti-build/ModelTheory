// Thought Echo - Interactive particle system for thoughts
class ThoughtParticle {
    constructor(text, x, y, canvas) {
        this.text = text;
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.canvas = canvas;
        this.age = 0;
        this.maxAge = 600 + Math.random() * 600; // 10-20 seconds at 60fps
        this.opacity = 1;
        this.size = Math.max(8, Math.min(16, text.length * 2));
        this.color = this.getRandomColor();
    }

    getRandomColor() {
        const colors = [
            '#00ffff', '#ff00ff', '#ffff00', '#00ff00',
            '#ff0000', '#0080ff', '#ff8000', '#8000ff'
        ];
        return colors[Math.floor(Math.random() * colors.length)];
    }

    update() {
        this.age++;
        this.opacity = Math.max(0, 1 - (this.age / this.maxAge));

        // Brownian motion
        this.vx += (Math.random() - 0.5) * 0.1;
        this.vy += (Math.random() - 0.5) * 0.1;

        // Dampen velocity
        this.vx *= 0.99;
        this.vy *= 0.99;

        // Update position
        this.x += this.vx;
        this.y += this.vy;

        // Bounce off edges
        if (this.x <= this.size/2 || this.x >= this.canvas.width - this.size/2) {
            this.vx *= -0.8;
            this.x = Math.max(this.size/2, Math.min(this.canvas.width - this.size/2, this.x));
        }
        if (this.y <= this.size/2 || this.y >= this.canvas.height - this.size/2) {
            this.vy *= -0.8;
            this.y = Math.max(this.size/2, Math.min(this.canvas.height - this.size/2, this.y));
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.globalAlpha = this.opacity;
        ctx.fillStyle = this.color;
        ctx.font = `${this.size}px 'Courier New', monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.text, this.x, this.y);

        // Add glow effect
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 10;
        ctx.fillText(this.text, this.x, this.y);
        ctx.restore();
    }

    distanceTo(other) {
        const dx = this.x - other.x;
        const dy = this.y - other.y;
        return Math.sqrt(dx * dx + dy * dy);
    }
}

class ThoughtEcho {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.particles = [];
        this.connections = [];
        this.animationId = null;
        this.maxParticles = 50;

        this.resize();
        this.loadThoughts();
        this.setupEventListeners();
        this.animate();

        window.addEventListener('resize', () => this.resize());
    }

    resize() {
        const rect = this.canvas.getBoundingClientRect();
        this.canvas.width = rect.width * window.devicePixelRatio;
        this.canvas.height = rect.height * window.devicePixelRatio;
        this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
        this.canvas.style.width = rect.width + 'px';
        this.canvas.style.height = rect.height + 'px';
    }

    setupEventListeners() {
        // Canvas click to spawn random thought
        this.canvas.addEventListener('click', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            this.addThought('?', x, y);
        });
    }

    addThought(text, x, y) {
        if (this.particles.length >= this.maxParticles) {
            this.particles.shift(); // Remove oldest
        }

        const particle = new ThoughtParticle(text, x, y, this.canvas);
        this.particles.push(particle);
        this.saveThoughts();
        this.updateStats();
    }

    loadThoughts() {
        try {
            const saved = localStorage.getItem('thoughtEcho');
            if (saved) {
                const thoughts = JSON.parse(saved);
                thoughts.forEach(thought => {
                    const particle = new ThoughtParticle(
                        thought.text,
                        Math.random() * this.canvas.width,
                        Math.random() * this.canvas.height,
                        this.canvas
                    );
                    this.particles.push(particle);
                });
            }
        } catch (e) {
            console.log('Could not load saved thoughts');
        }
        this.updateStats();
    }

    saveThoughts() {
        try {
            const thoughts = this.particles.map(p => ({
                text: p.text,
                age: p.age
            }));
            localStorage.setItem('thoughtEcho', JSON.stringify(thoughts));
        } catch (e) {
            console.log('Could not save thoughts');
        }
    }

    updateStats() {
        const particleCount = document.getElementById('particleCount');
        const connectionCount = document.getElementById('connectionCount');

        if (particleCount) particleCount.textContent = `Particles: ${this.particles.length}`;
        if (connectionCount) connectionCount.textContent = `Connections: ${this.connections.length}`;
    }

    updateConnections() {
        this.connections = [];

        for (let i = 0; i < this.particles.length; i++) {
            for (let j = i + 1; j < this.particles.length; j++) {
                const p1 = this.particles[i];
                const p2 = this.particles[j];
                const distance = p1.distanceTo(p2);

                if (distance < 100) {
                    this.connections.push({
                        p1, p2,
                        strength: (100 - distance) / 100
                    });

                    // Apply attraction/repulsion
                    const force = (distance - 50) * 0.001;
                    const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);

                    p1.vx += Math.cos(angle) * force;
                    p1.vy += Math.sin(angle) * force;
                    p2.vx -= Math.cos(angle) * force;
                    p2.vy -= Math.sin(angle) * force;
                }
            }
        }
    }

    animate() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Update particles
        this.particles = this.particles.filter(particle => {
            particle.update();
            return particle.opacity > 0;
        });

        // Update connections
        this.updateConnections();

        // Draw connections
        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        this.ctx.lineWidth = 1;
        this.connections.forEach(conn => {
            this.ctx.beginPath();
            this.ctx.moveTo(conn.p1.x, conn.p1.y);
            this.ctx.lineTo(conn.p2.x, conn.p2.y);
            this.ctx.stroke();
        });

        // Draw particles
        this.particles.forEach(particle => {
            particle.draw(this.ctx);
        });

        this.updateStats();
        this.animationId = requestAnimationFrame(() => this.animate());
    }

    destroy() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('thoughtCanvas');
    const input = document.getElementById('thoughtInput');
    const submitBtn = document.getElementById('submitBtn');

    if (!canvas || !input || !submitBtn) return;

    const thoughtEcho = new ThoughtEcho(canvas);

    // Handle input submission
    const submitThought = () => {
        const text = input.value.trim();
        if (text) {
            const words = text.split(/\s+/);
            words.forEach((word, index) => {
                if (word.length > 0) {
                    setTimeout(() => {
                        const x = Math.random() * (canvas.width / window.devicePixelRatio);
                        const y = Math.random() * (canvas.height / window.devicePixelRatio);
                        thoughtEcho.addThought(word, x, y);
                    }, index * 100);
                }
            });
            input.value = '';
        }
    };

    submitBtn.addEventListener('click', submitThought);
    input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            submitThought();
        }
    });
});