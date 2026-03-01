document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('canvas');
    const ctx = canvas.getContext('2d');
    const axiomNameDisplay = document.getElementById('axiom-name');
    
    let width, height;
    let particles = [];
    const particleCount = 200;
    
    let currentAxiomIndex = 0;
    let axiomTimer = 0;
    const axiomDuration = 300; // frames
    
    const axioms = [
        {
            name: "Harmonic Convergence",
            update: (p, i, center) => {
                const dx = center.x - p.x;
                const dy = center.y - p.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                const force = Math.max(0.01, 100 / (dist + 1));
                p.vx += dx * force * 0.0005;
                p.vy += dy * force * 0.0005;
                p.vx *= 0.98;
                p.vy *= 0.98;
            }
        },
        {
            name: "Entropic Dispersion",
            update: (p, i, center) => {
                p.vx += (Math.random() - 0.5) * 0.5;
                p.vy += (Math.random() - 0.5) * 0.5;
                p.vx *= 0.99;
                p.vy *= 0.99;
            }
        },
        {
            name: "Orbital Resonance",
            update: (p, i, center) => {
                const dx = p.x - center.x;
                const dy = p.y - center.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                const angle = Math.atan2(dy, dx);
                const tangentialForce = 0.05;
                
                p.vx += -Math.sin(angle) * tangentialForce;
                p.vy += Math.cos(angle) * tangentialForce;
                
                // Keep within bounds gently
                if (dist > Math.min(width, height) * 0.4) {
                    p.vx -= dx * 0.001;
                    p.vy -= dy * 0.001;
                }
                
                p.vx *= 0.96;
                p.vy *= 0.96;
            }
        },
        {
            name: "Lattice Alignment",
            update: (p, i, center) => {
                const gridSize = 50;
                const targetX = Math.round(p.x / gridSize) * gridSize;
                const targetY = Math.round(p.y / gridSize) * gridSize;
                
                p.vx += (targetX - p.x) * 0.02;
                p.vy += (targetY - p.y) * 0.02;
                
                p.vx *= 0.9;
                p.vy *= 0.9;
            }
        }
    ];

    function resize() {
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = width;
        canvas.height = height;
    }
    
    window.addEventListener('resize', resize);
    resize();
    
    class Particle {
        constructor() {
            this.x = Math.random() * width;
            this.y = Math.random() * height;
            this.vx = (Math.random() - 0.5) * 2;
            this.vy = (Math.random() - 0.5) * 2;
            this.history = [];
            this.maxHistory = 20;
            this.color = `hsl(${Math.random() * 60 + 200}, 70%, 60%)`;
        }
        
        update() {
            const center = { x: width / 2, y: height / 2 };
            const currentAxiom = axioms[currentAxiomIndex];
            
            currentAxiom.update(this, 0, center);
            
            this.x += this.vx;
            this.y += this.vy;
            
            // Wrap around
            if (this.x < 0) this.x = width;
            if (this.x > width) this.x = 0;
            if (this.y < 0) this.y = height;
            if (this.y > height) this.y = 0;
            
            this.history.push({ x: this.x, y: this.y });
            if (this.history.length > this.maxHistory) {
                this.history.shift();
            }
        }
        
        draw(ctx) {
            ctx.beginPath();
            if (this.history.length > 0) {
                ctx.moveTo(this.history[0].x, this.history[0].y);
                for (let i = 1; i < this.history.length; i++) {
                    ctx.lineTo(this.history[i].x, this.history[i].y);
                }
                ctx.lineTo(this.x, this.y);
            }
            ctx.strokeStyle = this.color;
            ctx.lineWidth = 1.5;
            ctx.stroke();
            
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(this.x, this.y, 2, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    
    function init() {
        particles = [];
        for (let i = 0; i < particleCount; i++) {
            particles.push(new Particle());
        }
        axiomNameDisplay.textContent = axioms[0].name;
    }
    
    function animate() {
        // Fade effect
        ctx.fillStyle = 'rgba(17, 17, 17, 0.15)';
        ctx.fillRect(0, 0, width, height);
        
        // Update axiom
        axiomTimer++;
        if (axiomTimer > axiomDuration) {
            axiomTimer = 0;
            currentAxiomIndex = (currentAxiomIndex + 1) % axioms.length;
            axiomNameDisplay.textContent = axioms[currentAxiomIndex].name;
            
            // Change colors slightly with each axiom change
            particles.forEach(p => {
                const hue = (currentAxiomIndex * 90) + Math.random() * 60;
                p.color = `hsl(${hue}, 70%, 60%)`;
            });
        }
        
        particles.forEach(p => {
            p.update();
            p.draw(ctx);
        });
        
        requestAnimationFrame(animate);
    }
    
    init();
    animate();
});
