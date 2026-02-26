class Starfield {
    constructor() {
        this.canvas = document.getElementById('starfield');
        this.ctx = this.canvas.getContext('2d');
        this.cursor = document.getElementById('cursor');
        this.starCountDisplay = document.getElementById('starCount');

        this.stars = [];
        this.maxStars = 800;
        this.mouse = { x: 0, y: 0, pressed: false };
        this.velocity = { x: 0, y: 0 };
        this.camera = { x: 0, y: 0 };

        this.resize();
        this.init();
        this.bindEvents();
        this.animate();
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        this.centerX = this.canvas.width / 2;
        this.centerY = this.canvas.height / 2;
    }

    init() {
        // Generate initial stars
        for (let i = 0; i < this.maxStars; i++) {
            this.createStar();
        }
    }

    createStar() {
        const star = {
            x: (Math.random() - 0.5) * 4000 + this.camera.x,
            y: (Math.random() - 0.5) * 4000 + this.camera.y,
            z: Math.random() * 1000 + 1,
            baseZ: Math.random() * 1000 + 1,
            brightness: Math.random() * 0.8 + 0.2,
            twinkle: Math.random() * Math.PI * 2,
            twinkleSpeed: Math.random() * 0.02 + 0.01,
            color: this.getStarColor()
        };
        this.stars.push(star);
    }

    getStarColor() {
        const colors = [
            '#ffffff', // white
            '#ffe4b5', // warm white
            '#87ceeb', // light blue
            '#ffa500', // orange
            '#ff6347', // red-orange
            '#9370db', // purple
            '#00ffff', // cyan
            '#ffd700'  // gold
        ];
        return colors[Math.floor(Math.random() * colors.length)];
    }

    bindEvents() {
        // Mouse events
        this.canvas.addEventListener('mousedown', (e) => {
            this.mouse.pressed = true;
            this.mouse.x = e.clientX;
            this.mouse.y = e.clientY;
            this.velocity.x = 0;
            this.velocity.y = 0;
        });

        this.canvas.addEventListener('mousemove', (e) => {
            if (this.mouse.pressed) {
                const dx = e.clientX - this.mouse.x;
                const dy = e.clientY - this.mouse.y;

                this.velocity.x = dx * 0.1;
                this.velocity.y = dy * 0.1;

                this.camera.x -= dx * 2;
                this.camera.y -= dy * 2;

                this.mouse.x = e.clientX;
                this.mouse.y = e.clientY;
            }

            // Update cursor position
            this.cursor.style.left = e.clientX - 4 + 'px';
            this.cursor.style.top = e.clientY - 4 + 'px';
        });

        this.canvas.addEventListener('mouseup', () => {
            this.mouse.pressed = false;
        });

        // Touch events for mobile
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            this.mouse.pressed = true;
            this.mouse.x = touch.clientX;
            this.mouse.y = touch.clientY;
            this.velocity.x = 0;
            this.velocity.y = 0;
        });

        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            if (this.mouse.pressed) {
                const touch = e.touches[0];
                const dx = touch.clientX - this.mouse.x;
                const dy = touch.clientY - this.mouse.y;

                this.velocity.x = dx * 0.1;
                this.velocity.y = dy * 0.1;

                this.camera.x -= dx * 2;
                this.camera.y -= dy * 2;

                this.mouse.x = touch.clientX;
                this.mouse.y = touch.clientY;

                this.cursor.style.left = touch.clientX - 4 + 'px';
                this.cursor.style.top = touch.clientY - 4 + 'px';
            }
        });

        this.canvas.addEventListener('touchend', () => {
            this.mouse.pressed = false;
        });

        // Window resize
        window.addEventListener('resize', () => {
            this.resize();
        });
    }

    update() {
        // Apply momentum
        if (!this.mouse.pressed) {
            this.velocity.x *= 0.95;
            this.velocity.y *= 0.95;
            this.camera.x += this.velocity.x;
            this.camera.y += this.velocity.y;
        }

        // Update stars
        this.stars.forEach(star => {
            // Twinkle effect
            star.twinkle += star.twinkleSpeed;
            star.z = star.baseZ + Math.sin(star.twinkle) * 50;

            // Recycle stars that are too far
            const screenX = (star.x - this.camera.x) / star.z * 200 + this.centerX;
            const screenY = (star.y - this.camera.y) / star.z * 200 + this.centerY;

            if (screenX < -100 || screenX > this.canvas.width + 100 ||
                screenY < -100 || screenY > this.canvas.height + 100) {
                // Respawn star in a random direction
                const angle = Math.random() * Math.PI * 2;
                const distance = 2000;
                star.x = this.camera.x + Math.cos(angle) * distance;
                star.y = this.camera.y + Math.sin(angle) * distance;
                star.baseZ = Math.random() * 1000 + 1;
                star.z = star.baseZ;
                star.color = this.getStarColor();
            }
        });

        // Maintain star count
        while (this.stars.length < this.maxStars) {
            this.createStar();
        }

        // Update display
        this.starCountDisplay.textContent = this.stars.length;
    }

    draw() {
        // Clear canvas
        this.ctx.fillStyle = '#000011';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // Sort stars by depth for proper layering
        this.stars.sort((a, b) => b.z - a.z);

        // Draw stars
        this.stars.forEach(star => {
            const screenX = (star.x - this.camera.x) / star.z * 200 + this.centerX;
            const screenY = (star.y - this.camera.y) / star.z * 200 + this.centerY;

            const size = Math.max(0.5, (1000 - star.z) / 100);
            const alpha = Math.max(0.1, (1000 - star.z) / 1000) * star.brightness;

            this.ctx.save();
            this.ctx.globalAlpha = alpha;
            this.ctx.fillStyle = star.color;
            this.ctx.beginPath();
            this.ctx.arc(screenX, screenY, size, 0, Math.PI * 2);
            this.ctx.fill();

            // Add glow effect for bright stars
            if (size > 1.5) {
                this.ctx.shadowBlur = size * 2;
                this.ctx.shadowColor = star.color;
                this.ctx.fill();
                this.ctx.shadowBlur = 0;
            }

            this.ctx.restore();
        });
    }

    animate() {
        this.update();
        this.draw();
        requestAnimationFrame(() => this.animate());
    }
}

// Initialize when page loads
window.addEventListener('load', () => {
    new Starfield();
});