// script.js

class Particle {
    constructor(x, y, ctx) {
        this.ctx = ctx;
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.targetX = x;
        this.targetY = y;
        this.size = Math.random() * 2 + 1;
        this.color = `rgba(100, 150, 255, ${Math.random() * 0.5 + 0.2})`;
        this.friction = 0.94;
        this.ease = 0.05;
    }

    update(mouseX, mouseY, isMouseDown) {
        // Move towards target
        const dx = this.targetX - this.x;
        const dy = this.targetY - this.y;
        
        this.vx += dx * this.ease;
        this.vy += dy * this.ease;

        // Mouse interaction
        const mdx = mouseX - this.x;
        const mdy = mouseY - this.y;
        const dist = Math.sqrt(mdx * mdx + mdy * mdy);

        if (dist < 200) {
            const force = isMouseDown ? 20 : -5; // Attract on click, repel on hover
            const angle = Math.atan2(mdy, mdx);
            this.vx += Math.cos(angle) * force;
            this.vy += Math.sin(angle) * force;
        }

        // Apply physics
        this.vx *= this.friction;
        this.vy *= this.friction;
        this.x += this.vx;
        this.y += this.vy;

        // Wrap around screen just in case
        /*
        if (this.x < 0) this.x = window.innerWidth;
        if (this.x > window.innerWidth) this.x = 0;
        if (this.y < 0) this.y = window.innerHeight;
        if (this.y > window.innerHeight) this.y = 0;
        */
    }

    draw() {
        this.ctx.fillStyle = this.color;
        this.ctx.beginPath();
        this.ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        this.ctx.fill();
    }
}

class Exhibit {
    constructor() {
        this.canvas = document.getElementById('canvas');
        this.ctx = this.canvas.getContext('2d');
        this.particles = [];
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.mouseX = -1000;
        this.mouseY = -1000;
        this.isMouseDown = false;
        this.mode = 'grid'; // grid, circle, spiral, chaos
        this.lastModeChange = Date.now();
        this.modeDuration = 4000;

        this.init();
        this.animate();
        this.addListeners();
    }

    init() {
        this.resize();
        this.createParticles();
    }

    resize() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.canvas.width = this.width;
        this.canvas.height = this.height;
    }

    createParticles() {
        this.particles = [];
        const numParticles = Math.min(1000, (this.width * this.height) / 800);
        
        for (let i = 0; i < numParticles; i++) {
            this.particles.push(new Particle(
                Math.random() * this.width, 
                Math.random() * this.height, 
                this.ctx
            ));
        }
        this.setTargets('grid');
    }

    setTargets(mode) {
        this.mode = mode;
        const cx = this.width / 2;
        const cy = this.height / 2;
        const count = this.particles.length;

        if (mode === 'grid') {
            const cols = Math.ceil(Math.sqrt(count * (this.width / this.height)));
            const rows = Math.ceil(count / cols);
            const spacingX = this.width / (cols + 1);
            const spacingY = this.height / (rows + 1);

            this.particles.forEach((p, i) => {
                const col = i % cols;
                const row = Math.floor(i / cols);
                p.targetX = (col + 1) * spacingX;
                p.targetY = (row + 1) * spacingY;
                p.ease = 0.05;
                p.friction = 0.9;
            });
        } else if (mode === 'circle') {
            const radius = Math.min(this.width, this.height) * 0.35;
            this.particles.forEach((p, i) => {
                const angle = (i / count) * Math.PI * 2 * 3; // 3 loops
                p.targetX = cx + Math.cos(angle) * radius + (Math.random() - 0.5) * 20;
                p.targetY = cy + Math.sin(angle) * radius + (Math.random() - 0.5) * 20;
                p.ease = 0.03;
                p.friction = 0.92;
            });
        } else if (mode === 'spiral') {
            this.particles.forEach((p, i) => {
                const angle = i * 0.1;
                const radius = i * 0.5;
                p.targetX = cx + Math.cos(angle) * radius;
                p.targetY = cy + Math.sin(angle) * radius;
                p.ease = 0.04;
                p.friction = 0.85;
            });
        } else if (mode === 'chaos') {
             this.particles.forEach((p) => {
                p.targetX = Math.random() * this.width;
                p.targetY = Math.random() * this.height;
                p.ease = 0.01; // slower drift
                p.friction = 0.98;
             });
        }
    }

    updateMode() {
        const now = Date.now();
        if (now - this.lastModeChange > this.modeDuration) {
            this.lastModeChange = now;
            const modes = ['grid', 'circle', 'spiral', 'chaos'];
            let nextMode = modes[Math.floor(Math.random() * modes.length)];
            // Don't repeat same mode immediately
            while (nextMode === this.mode) {
                nextMode = modes[Math.floor(Math.random() * modes.length)];
            }
            this.setTargets(nextMode);
        }
    }

    animate() {
        this.ctx.fillStyle = 'rgba(3, 3, 8, 0.2)'; // Trails
        this.ctx.fillRect(0, 0, this.width, this.height);

        this.updateMode();

        this.particles.forEach(p => {
            p.update(this.mouseX, this.mouseY, this.isMouseDown);
            p.draw();
        });

        requestAnimationFrame(() => this.animate());
    }

    addListeners() {
        window.addEventListener('resize', () => {
            this.resize();
            this.setTargets(this.mode); // Re-calculate targets for new size
        });

        window.addEventListener('mousemove', (e) => {
            this.mouseX = e.clientX;
            this.mouseY = e.clientY;
        });

        window.addEventListener('mousedown', () => {
            this.isMouseDown = true;
        });

        window.addEventListener('mouseup', () => {
            this.isMouseDown = false;
        });

        window.addEventListener('touchmove', (e) => {
            e.preventDefault();
            this.mouseX = e.touches[0].clientX;
            this.mouseY = e.touches[0].clientY;
        }, { passive: false });
        
        window.addEventListener('touchstart', (e) => {
             e.preventDefault();
             this.isMouseDown = true;
             this.mouseX = e.touches[0].clientX;
             this.mouseY = e.touches[0].clientY;
        }, { passive: false });

        window.addEventListener('touchend', () => {
            this.isMouseDown = false;
        });
    }
}

// Start
new Exhibit();