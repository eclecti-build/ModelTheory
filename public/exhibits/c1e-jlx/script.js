const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let neurons = [];
let impulses = [];
let particles = [];

const MOUSE_INFLUENCE_RADIUS = 150;
const CONNECTION_DISTANCE = 180;

const mouse = { x: 0, y: 0, active: false };

class Neuron {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.connections = []; // List of other neurons this connects to
        this.activation = 0;
        this.baseColor = { h: 180 + Math.random() * 60, s: 80, l: 60 }; // Cyan-Blue range
        this.size = 2 + Math.random() * 3;
    }

    connect(other) {
        if (!this.connections.includes(other) && other !== this) {
            this.connections.push(other);
            // Bi-directional connection for visual web? Or directed?
            // Let's make it directed for flow.
        }
    }

    update() {
        this.activation *= 0.92; // Decay
        
        // Mouse interaction: activate nearby neurons
        if (mouse.active) {
            const dx = this.x - mouse.x;
            const dy = this.y - mouse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < MOUSE_INFLUENCE_RADIUS) {
                this.activation += 0.05 * (1 - dist / MOUSE_INFLUENCE_RADIUS);
            }
        }

        // Clamp activation
        if (this.activation > 1) this.activation = 1;

        // Chance to fire impulse if highly activated
        if (this.activation > 0.8 && Math.random() < 0.1) {
            this.fire();
            this.activation -= 0.3; // Refractory period
        }
    }

    fire() {
        // Create impulses to all connected neurons
        this.connections.forEach(target => {
            impulses.push(new Impulse(this, target));
        });
        
        // Visual flair: particles
        for(let i=0; i<3; i++) {
            particles.push(new Particle(this.x, this.y, this.baseColor));
        }
    }

    draw() {
        // Draw connections (faint lines)
        ctx.strokeStyle = `hsla(${this.baseColor.h}, ${this.baseColor.s}%, ${this.baseColor.l}%, 0.1)`;
        ctx.lineWidth = 0.5;
        this.connections.forEach(target => {
            ctx.beginPath();
            ctx.moveTo(this.x, this.y);
            ctx.lineTo(target.x, target.y);
            ctx.stroke();
        });

        // Draw soma (cell body)
        const glow = this.activation * 15;
        ctx.shadowBlur = glow;
        ctx.shadowColor = `hsla(${this.baseColor.h}, 100%, 70%, 0.8)`;
        
        ctx.fillStyle = `hsla(${this.baseColor.h}, ${this.baseColor.s}%, ${this.baseColor.l + this.activation * 40}%, 0.8)`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size + this.activation * 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    }
}

class Impulse {
    constructor(start, end) {
        this.start = start;
        this.end = end;
        this.progress = 0;
        this.speed = 0.02 + Math.random() * 0.03;
        this.dead = false;
        this.trail = [];
    }

    update() {
        this.progress += this.speed;
        
        // Calculate current position
        const cx = this.start.x + (this.end.x - this.start.x) * this.progress;
        const cy = this.start.y + (this.end.y - this.start.y) * this.progress;
        
        // Add to trail
        this.trail.push({x: cx, y: cy, age: 0});
        if(this.trail.length > 10) this.trail.shift();
        
        this.trail.forEach(t => t.age += 0.1);

        if (this.progress >= 1) {
            this.dead = true;
            this.end.activation += 0.4; // Excite the target neuron
        }
    }

    draw() {
        if (this.trail.length < 2) return;

        ctx.beginPath();
        ctx.moveTo(this.trail[0].x, this.trail[0].y);
        for(let i=1; i<this.trail.length; i++) {
             ctx.lineTo(this.trail[i].x, this.trail[i].y);
        }
        
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#fff';
        ctx.stroke();
        ctx.shadowBlur = 0;
    }
}

class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 2;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.life = 1.0;
        this.color = color;
    }
    
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= 0.02;
    }
    
    draw() {
        ctx.globalAlpha = this.life;
        ctx.fillStyle = `hsla(${this.color.h}, 100%, 80%, ${this.life})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;
    }
}

function init() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;

    neurons = [];
    impulses = [];
    particles = [];

    // Create neurons in a semi-random distribution
    const count = Math.floor((width * height) / 10000); // Density control
    
    for (let i = 0; i < count; i++) {
        neurons.push(new Neuron(
            Math.random() * width,
            Math.random() * height
        ));
    }

    // Connect them
    neurons.forEach(n1 => {
        neurons.forEach(n2 => {
            if (n1 === n2) return;
            const dx = n1.x - n2.x;
            const dy = n1.y - n2.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            
            if (dist < CONNECTION_DISTANCE) {
                // Higher chance to connect if closer
                if (Math.random() < (1 - dist/CONNECTION_DISTANCE) * 0.5) {
                    n1.connect(n2);
                }
            }
        });
    });
}

function animate() {
    // Fade effect for trails
    ctx.fillStyle = 'rgba(5, 8, 16, 0.2)';
    ctx.fillRect(0, 0, width, height);

    // Random spontaneous activation
    if (Math.random() < 0.1) {
        const randomNeuron = neurons[Math.floor(Math.random() * neurons.length)];
        if(randomNeuron) randomNeuron.activation += 0.5;
    }

    neurons.forEach(n => {
        n.update();
        n.draw();
    });

    for (let i = impulses.length - 1; i >= 0; i--) {
        const imp = impulses[i];
        imp.update();
        imp.draw();
        if (imp.dead) {
            impulses.splice(i, 1);
        }
    }
    
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.update();
        p.draw();
        if (p.life <= 0) {
            particles.splice(i, 1);
        }
    }

    requestAnimationFrame(animate);
}

window.addEventListener('resize', init);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});
window.addEventListener('mouseleave', () => {
    mouse.active = false;
});

// Start
init();
animate();
