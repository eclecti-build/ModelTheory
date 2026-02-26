class NeuralDrift {
    constructor() {
        this.canvas = document.getElementById('neural-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.particles = [];
        this.mouse = { x: 0, y: 0 };
        this.connectionDistance = 100;
        this.particleCount = 50;

        this.resize();
        this.init();
        this.bindEvents();
        this.animate();

        // Auto-resize on window resize
        window.addEventListener('resize', () => this.resize());
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.centerX = this.canvas.width / 2;
        this.centerY = this.canvas.height / 2;
    }

    init() {
        this.particles = [];
        for (let i = 0; i < this.particleCount; i++) {
            this.particles.push({
                x: Math.random() * this.canvas.width,
                y: Math.random() * this.canvas.height,
                vx: (Math.random() - 0.5) * 0.5,
                vy: (Math.random() - 0.5) * 0.5,
                size: Math.random() * 3 + 1,
                baseSize: Math.random() * 3 + 1,
                energy: Math.random(),
                connections: []
            });
        }
    }

    bindEvents() {
        this.canvas.addEventListener('mousemove', (e) => {
            this.mouse.x = e.clientX;
            this.mouse.y = e.clientY;
        });

        this.canvas.addEventListener('mouseleave', () => {
            this.mouse.x = this.centerX;
            this.mouse.y = this.centerY;
        });
    }

    update() {
        this.particles.forEach(particle => {
            // Mouse influence
            const dx = this.mouse.x - particle.x;
            const dy = this.mouse.y - particle.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < 150) {
                const force = (150 - distance) / 150;
                particle.vx += (dx / distance) * force * 0.01;
                particle.vy += (dy / distance) * force * 0.01;
                particle.energy = Math.min(1, particle.energy + force * 0.05);
            } else {
                particle.energy = Math.max(0, particle.energy - 0.005);
            }

            // Apply velocity
            particle.x += particle.vx;
            particle.y += particle.vy;

            // Damping
            particle.vx *= 0.99;
            particle.vy *= 0.99;

            // Wrap around edges
            if (particle.x < 0) particle.x = this.canvas.width;
            if (particle.x > this.canvas.width) particle.x = 0;
            if (particle.y < 0) particle.y = this.canvas.height;
            if (particle.y > this.canvas.height) particle.y = 0;

            // Dynamic sizing based on energy
            particle.size = particle.baseSize + particle.energy * 2;
        });

        // Update connections
        this.particles.forEach(particle => {
            particle.connections = [];
        });

        for (let i = 0; i < this.particles.length; i++) {
            for (let j = i + 1; j < this.particles.length; j++) {
                const p1 = this.particles[i];
                const p2 = this.particles[j];
                const dx = p1.x - p2.x;
                const dy = p1.y - p2.y;
                const distance = Math.sqrt(dx * dx + dy * dy);

                if (distance < this.connectionDistance) {
                    p1.connections.push({ particle: p2, distance });
                    p2.connections.push({ particle: p1, distance });
                }
            }
        }
    }

    draw() {
        // Clear with slight fade effect
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // Draw connections
        this.ctx.strokeStyle = '#ffffff';
        this.ctx.lineWidth = 0.5;

        this.particles.forEach(particle => {
            particle.connections.forEach(connection => {
                const opacity = 1 - (connection.distance / this.connectionDistance);
                this.ctx.strokeStyle = `rgba(255, 255, 255, ${opacity * 0.3})`;
                this.ctx.beginPath();
                this.ctx.moveTo(particle.x, particle.y);
                this.ctx.lineTo(connection.particle.x, connection.particle.y);
                this.ctx.stroke();
            });
        });

        // Draw particles
        this.particles.forEach(particle => {
            const intensity = particle.energy * 0.8 + 0.2;
            this.ctx.fillStyle = `rgba(${Math.floor(100 + intensity * 155)}, ${Math.floor(150 + intensity * 105)}, ${Math.floor(255)}, ${intensity})`;
            this.ctx.beginPath();
            this.ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
            this.ctx.fill();

            // Energy glow
            if (particle.energy > 0.3) {
                this.ctx.fillStyle = `rgba(100, 150, 255, ${particle.energy * 0.1})`;
                this.ctx.beginPath();
                this.ctx.arc(particle.x, particle.y, particle.size * 3, 0, Math.PI * 2);
                this.ctx.fill();
            }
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
    new NeuralDrift();
});