class Starfield {
    constructor() {
        this.canvas = document.getElementById('starfield');
        this.ctx = this.canvas.getContext('2d');
        this.stars = [];
        this.mouse = { x: 0, y: 0 };
        this.mouseInfluence = 0;
        this.maxStars = 200;
        this.mouseRadius = 150;

        this.resize();
        this.createStars();
        this.bindEvents();
        this.animate();

        // Auto-hide message after interaction
        setTimeout(() => {
            const message = document.getElementById('message');
            message.style.opacity = '0';
            setTimeout(() => message.style.display = 'none', 300);
        }, 3000);
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.centerX = this.canvas.width / 2;
        this.centerY = this.canvas.height / 2;
    }

    createStars() {
        this.stars = [];
        for (let i = 0; i < this.maxStars; i++) {
            this.stars.push({
                x: Math.random() * this.canvas.width,
                y: Math.random() * this.canvas.height,
                z: Math.random() * 1000,
                size: Math.random() * 2 + 0.5,
                baseSpeed: Math.random() * 0.5 + 0.1,
                angle: Math.random() * Math.PI * 2,
                drift: Math.random() * 0.02 - 0.01,
                twinkle: Math.random() * Math.PI * 2
            });
        }
    }

    bindEvents() {
        window.addEventListener('resize', () => this.resize());

        this.canvas.addEventListener('mousemove', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            this.mouse.x = e.clientX - rect.left;
            this.mouse.y = e.clientY - rect.top;
            this.mouseInfluence = 1;
        });

        this.canvas.addEventListener('mouseleave', () => {
            this.mouseInfluence = 0;
        });

        // Touch support
        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            const rect = this.canvas.getBoundingClientRect();
            const touch = e.touches[0];
            this.mouse.x = touch.clientX - rect.left;
            this.mouse.y = touch.clientY - rect.top;
            this.mouseInfluence = 1;
        });

        this.canvas.addEventListener('touchend', () => {
            this.mouseInfluence = 0;
        });
    }

    updateStars() {
        this.stars.forEach(star => {
            // Base drift motion
            star.angle += star.drift;
            star.x += Math.cos(star.angle) * star.baseSpeed;
            star.y += Math.sin(star.angle) * star.baseSpeed;

            // Mouse influence
            if (this.mouseInfluence > 0) {
                const dx = this.mouse.x - star.x;
                const dy = this.mouse.y - star.y;
                const distance = Math.sqrt(dx * dx + dy * dy);

                if (distance < this.mouseRadius) {
                    const force = (this.mouseRadius - distance) / this.mouseRadius;
                    star.x -= dx * force * 0.02;
                    star.y -= dy * force * 0.02;
                }
            }

            // Wrap around edges
            if (star.x < 0) star.x = this.canvas.width;
            if (star.x > this.canvas.width) star.x = 0;
            if (star.y < 0) star.y = this.canvas.height;
            if (star.y > this.canvas.height) star.y = 0;

            // Twinkle effect
            star.twinkle += 0.05;
        });
    }

    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Draw mouse influence area (subtle glow)
        if (this.mouseInfluence > 0) {
            const gradient = this.ctx.createRadialGradient(
                this.mouse.x, this.mouse.y, 0,
                this.mouse.x, this.mouse.y, this.mouseRadius
            );
            gradient.addColorStop(0, 'rgba(100, 150, 255, 0.1)');
            gradient.addColorStop(1, 'rgba(100, 150, 255, 0)');

            this.ctx.fillStyle = gradient;
            this.ctx.beginPath();
            this.ctx.arc(this.mouse.x, this.mouse.y, this.mouseRadius, 0, Math.PI * 2);
            this.ctx.fill();
        }

        // Draw stars
        this.stars.forEach(star => {
            const twinkleOpacity = 0.5 + Math.sin(star.twinkle) * 0.3;
            const size = star.size * (0.8 + Math.sin(star.twinkle) * 0.2);

            this.ctx.save();
            this.ctx.globalAlpha = twinkleOpacity;

            // Star glow
            const glowGradient = this.ctx.createRadialGradient(
                star.x, star.y, 0,
                star.x, star.y, size * 3
            );
            glowGradient.addColorStop(0, 'rgba(255, 255, 255, 0.8)');
            glowGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');

            this.ctx.fillStyle = glowGradient;
            this.ctx.beginPath();
            this.ctx.arc(star.x, star.y, size * 3, 0, Math.PI * 2);
            this.ctx.fill();

            // Star core
            this.ctx.fillStyle = '#ffffff';
            this.ctx.beginPath();
            this.ctx.arc(star.x, star.y, size, 0, Math.PI * 2);
            this.ctx.fill();

            this.ctx.restore();
        });
    }

    animate() {
        this.updateStars();
        this.draw();
        requestAnimationFrame(() => this.animate());
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    new Starfield();
});