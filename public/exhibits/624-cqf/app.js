// Config
const CONFIG = {
    particleCount: 150,
    fontSize: 24,
    interactionRadius: 100,
    snapRadius: 60,
    maxSpeed: 3,
    maxForce: 0.1,
    words: ['SYSTEM', 'CHAOS', 'ORDER', 'NOISE', 'SIGNAL', 'DRIFT', 'ECHO', 'VOID'],
    colors: ['#111111', '#ff3300', '#0033ff']
};

class Particle {
    constructor(x, y, char) {
        this.pos = { x, y };
        this.vel = { x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2 };
        this.acc = { x: 0, y: 0 };
        this.char = char;
        this.target = null;
        this.isLocked = false;
        this.color = CONFIG.colors[0];
    }

    applyForce(force) {
        this.acc.x += force.x;
        this.acc.y += force.y;
    }

    update() {
        this.vel.x += this.acc.x;
        this.vel.y += this.acc.y;

        // Limit speed
        const speed = Math.hypot(this.vel.x, this.vel.y);
        if (speed > CONFIG.maxSpeed) {
            this.vel.x = (this.vel.x / speed) * CONFIG.maxSpeed;
            this.vel.y = (this.vel.y / speed) * CONFIG.maxSpeed;
        }

        this.pos.x += this.vel.x;
        this.pos.y += this.vel.y;
        this.acc.x = 0;
        this.acc.y = 0;

        // Wrap around
        if (this.pos.x < 0) this.pos.x = window.innerWidth;
        if (this.pos.x > window.innerWidth) this.pos.x = 0;
        if (this.pos.y < 0) this.pos.y = window.innerHeight;
        if (this.pos.y > window.innerHeight) this.pos.y = 0;
    }

    draw(ctx) {
        ctx.fillStyle = this.isLocked ? CONFIG.colors[1] : this.color;
        ctx.font = `bold ${CONFIG.fontSize}px Helvetica, Arial`;
        ctx.fillText(this.char, this.pos.x, this.pos.y);
    }
}

class System {
    constructor() {
        this.canvas = document.getElementById('stage');
        this.ctx = this.canvas.getContext('2d');
        this.particles = [];
        this.wordTargets = [];
        this.mouse = { x: -1000, y: -1000 };
        
        this.init();
        this.resize();
        this.bindEvents();
        this.animate();
        
        // Change target word periodically
        setInterval(() => this.setTargetWord(), 3000);
    }

    init() {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        for (let i = 0; i < CONFIG.particleCount; i++) {
            const char = chars[Math.floor(Math.random() * chars.length)];
            this.particles.push(new Particle(
                Math.random() * window.innerWidth,
                Math.random() * window.innerHeight,
                char
            ));
        }
    }

    bindEvents() {
        window.addEventListener('resize', () => this.resize());
        window.addEventListener('mousemove', e => {
            this.mouse.x = e.clientX;
            this.mouse.y = e.clientY;
        });
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    setTargetWord() {
        const word = CONFIG.words[Math.floor(Math.random() * CONFIG.words.length)];
        const startX = (window.innerWidth - (word.length * CONFIG.fontSize)) / 2;
        const startY = window.innerHeight / 2;
        
        this.wordTargets = [];
        for (let i = 0; i < word.length; i++) {
            this.wordTargets.push({
                x: startX + (i * CONFIG.fontSize * 1.2),
                y: startY,
                char: word[i]
            });
        }
        
        // Assign particles to targets
        // Reset locks
        this.particles.forEach(p => p.isLocked = false);
        
        // Find closest particle for each target char
        this.wordTargets.forEach(target => {
            let closest = null;
            let minDist = Infinity;
            
            this.particles.forEach(p => {
                if (!p.isLocked && p.char === target.char) {
                    const dist = Math.hypot(p.pos.x - target.x, p.pos.y - target.y);
                    if (dist < minDist) {
                        minDist = dist;
                        closest = p;
                    }
                }
            });
            
            if (closest) {
                closest.target = target;
                closest.isLocked = true;
            }
        });
    }

    behaviors() {
        this.particles.forEach(p => {
            if (p.isLocked && p.target) {
                // Seek target
                const dx = p.target.x - p.pos.x;
                const dy = p.target.y - p.pos.y;
                const dist = Math.hypot(dx, dy);
                
                if (dist > 1) {
                    const steer = {
                        x: (dx / dist) * CONFIG.maxSpeed - p.vel.x,
                        y: (dy / dist) * CONFIG.maxSpeed - p.vel.y
                    };
                    p.applyForce(steer);
                } else {
                    p.pos.x = p.target.x;
                    p.pos.y = p.target.y;
                    p.vel = {x:0, y:0};
                }
            } else {
                // Flocking / Wander
                // Very simple separation from mouse
                const dMouseX = this.mouse.x - p.pos.x;
                const dMouseY = this.mouse.y - p.pos.y;
                const distMouse = Math.hypot(dMouseX, dMouseY);
                
                if (distMouse < CONFIG.interactionRadius) {
                    const force = (CONFIG.interactionRadius - distMouse) / CONFIG.interactionRadius;
                    p.applyForce({
                        x: -dMouseX * force * 0.1,
                        y: -dMouseY * force * 0.1
                    });
                }
                
                // Random drift
                p.applyForce({
                    x: (Math.random() - 0.5) * 0.1,
                    y: (Math.random() - 0.5) * 0.1
                });
            }
        });
    }

    animate() {
        this.ctx.fillStyle = 'rgba(240, 240, 240, 0.3)'; // Trails
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.behaviors();
        
        this.particles.forEach(p => {
            p.update();
            p.draw(this.ctx);
        });
        
        requestAnimationFrame(() => this.animate());
    }
}

new System();
