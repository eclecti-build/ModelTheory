const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let neurons = [];
let mouse = { x: null, y: null, active: false };

const config = {
    neuronCount: 150,
    connectionDistance: 120,
    mouseInfluenceRadius: 200,
    baseColor: '#445566',
    activeColor: '#ffaa00',
    activationDecay: 0.95,
    activationTransfer: 0.05,
    speed: 0.5
};

class Neuron {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.vx = (Math.random() - 0.5) * config.speed;
        this.vy = (Math.random() - 0.5) * config.speed;
        this.activation = 0;
        this.radius = Math.random() * 2 + 1;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;

        // Bounce off edges
        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;

        // Mouse interaction
        if (mouse.active) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < config.mouseInfluenceRadius) {
                this.activation += (1 - dist / config.mouseInfluenceRadius) * 0.1;
            }
        }

        // Decay activation
        this.activation *= config.activationDecay;
        if (this.activation > 1) this.activation = 1; // Cap activation
    }

    draw() {
        const r = Math.floor(68 + (255 - 68) * this.activation);
        const g = Math.floor(85 + (170 - 85) * this.activation);
        const b = Math.floor(102 + (0 - 102) * this.activation);
        
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius + this.activation * 3, 0, Math.PI * 2);
        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.fill();
    }
}

function init() {
    resize();
    createNeurons();
    animate();
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function createNeurons() {
    neurons = [];
    // Adjust count based on screen size
    const count = Math.min(config.neuronCount, (width * height) / 8000); 
    for (let i = 0; i < count; i++) {
        neurons.push(new Neuron());
    }
}

function animate() {
    ctx.clearRect(0, 0, width, height);
    
    // Update and draw neurons
    neurons.forEach(neuron => neuron.update());

    // Draw connections
    for (let i = 0; i < neurons.length; i++) {
        const a = neurons[i];
        for (let j = i + 1; j < neurons.length; j++) {
            const b = neurons[j];
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist < config.connectionDistance) {
                // Check if connection should be active
                const combinedActivation = (a.activation + b.activation) / 2;
                
                // Transfer activation between connected neurons
                if (a.activation > b.activation) {
                    b.activation += (a.activation - b.activation) * config.activationTransfer;
                } else {
                    a.activation += (b.activation - a.activation) * config.activationTransfer;
                }

                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                
                const alpha = (1 - dist / config.connectionDistance) * (0.1 + combinedActivation * 0.9);
                
                // Color interpolation based on activation
                const r = Math.floor(68 + (255 - 68) * combinedActivation);
                const g = Math.floor(85 + (170 - 85) * combinedActivation);
                const blue = Math.floor(102 + (0 - 102) * combinedActivation);

                ctx.strokeStyle = `rgba(${r}, ${g}, ${blue}, ${alpha})`;
                ctx.lineWidth = 1 + combinedActivation * 2;
                ctx.stroke();
            }
        }
        a.draw(); // Draw on top of lines
    }

    requestAnimationFrame(animate);
}

window.addEventListener('resize', () => {
    resize();
    createNeurons(); // Recreate to fit new size
});

window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});

window.addEventListener('mouseout', () => {
    mouse.active = false;
});

window.addEventListener('touchmove', e => {
    e.preventDefault(); // Prevent scrolling
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
    mouse.active = true;
}, { passive: false });

window.addEventListener('touchend', () => {
    mouse.active = false;
});

init();
