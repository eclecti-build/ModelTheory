(function() {
    const canvas = document.getElementById('canvas');
    const ctx = canvas.getContext('2d');
    
    let width, height;
    let particles = [];
    let mouse = { x: -1000, y: -1000, down: false };
    let frame = 0;

    const config = {
        particleCount: 120,
        maxDistance: 150,
        mouseInfluence: 120,
        particleColor: 'rgba(232, 232, 237, 0.6)',
        lineColor: 'rgba(122, 122, 142, 0.12)',
        backgroundColor: '#050510',
        particleBaseRadius: 0.8,
        speedMultiplier: 0.4
    };

    class Particle {
        constructor() {
            this.init();
        }

        init() {
            this.x = Math.random() * width;
            this.y = Math.random() * height;
            this.vx = (Math.random() - 0.5) * config.speedMultiplier;
            this.vy = (Math.random() - 0.5) * config.speedMultiplier;
            this.radius = config.particleBaseRadius + Math.random() * 0.8;
            this.targetRadius = this.radius;
            this.opacity = 0.2 + Math.random() * 0.6;
            this.pulse = Math.random() * Math.PI * 2;
        }

        update() {
            this.x += this.vx;
            this.y += this.vy;

            // Screen wrap/bounce
            if (this.x < 0 || this.x > width) this.vx *= -1;
            if (this.y < 0 || this.y > height) this.vy *= -1;

            // Mouse interaction
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < config.mouseInfluence) {
                const force = (config.mouseInfluence - dist) / config.mouseInfluence;
                this.vx -= dx * force * 0.005;
                this.vy -= dy * force * 0.005;
                this.targetRadius = config.particleBaseRadius * 2.5;
            } else {
                this.targetRadius = this.radius;
                // Friction for mouse force
                this.vx *= 0.99;
                this.vy *= 0.99;
                // Maintain minimum speed
                if (Math.abs(this.vx) < 0.1) this.vx += (Math.random() - 0.5) * 0.05;
                if (Math.abs(this.vy) < 0.1) this.vy += (Math.random() - 0.5) * 0.05;
            }

            this.radius += (this.targetRadius - this.radius) * 0.1;
            this.pulse += 0.02;
        }

        draw() {
            const currentRadius = this.radius + Math.sin(this.pulse) * 0.4;
            ctx.beginPath();
            ctx.arc(this.x, this.y, currentRadius, 0, Math.PI * 2);
            ctx.fillStyle = config.particleColor;
            ctx.fill();
        }

        surge() {
            this.vx += (Math.random() - 0.5) * 8;
            this.vy += (Math.random() - 0.5) * 8;
        }
    }

    function resize() {
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = width;
        canvas.height = height;
        
        // Re-adjust particle positions if necessary
        particles.forEach(p => {
            if (p.x > width) p.x = width;
            if (p.y > height) p.y = height;
        });
    }

    function init() {
        resize();
        window.addEventListener('resize', resize);
        
        window.addEventListener('mousemove', e => {
            mouse.x = e.clientX;
            mouse.y = e.clientY;
        });
        
        window.addEventListener('mouseout', () => {
            mouse.x = -1000;
            mouse.y = -1000;
        });

        window.addEventListener('mousedown', () => {
            mouse.down = true;
            particles.forEach(p => p.surge());
        });

        window.addEventListener('mouseup', () => {
            mouse.down = false;
        });

        for (let i = 0; i < config.particleCount; i++) {
            particles.push(new Particle());
        }

        loop();
    }

    function loop() {
        frame++;
        ctx.fillStyle = config.backgroundColor;
        ctx.fillRect(0, 0, width, height);

        // Draw connections first
        ctx.beginPath();
        for (let i = 0; i < particles.length; i++) {
            for (let j = i + 1; j < particles.length; j++) {
                const p1 = particles[i];
                const p2 = particles[j];
                const dx = p1.x - p2.x;
                const dy = p1.y - p2.y;
                const distSq = dx * dx + dy * dy;

                if (distSq < config.maxDistance * config.maxDistance) {
                    const dist = Math.sqrt(distSq);
                    const opacity = 1 - (dist / config.maxDistance);
                    ctx.moveTo(p1.x, p1.y);
                    ctx.lineTo(p2.x, p2.y);
                    ctx.strokeStyle = `rgba(122, 122, 142, ${opacity * 0.15})`;
                }
            }
        }
        ctx.stroke();

        // Draw particles
        particles.forEach(p => {
            p.update();
            p.draw();
        });

        requestAnimationFrame(loop);
    }

    init();
})();
