// L-System Fractal Garden
// Created for Model Theory

const canvas = document.getElementById('garden');
const ctx = canvas.getContext('2d');

// UI Controls
const ui = {
    axiom: document.getElementById('axiom'),
    ruleX: document.getElementById('ruleX'),
    ruleF: document.getElementById('ruleF'),
    angle: document.getElementById('angle'),
    iterations: document.getElementById('iterations'),
    plantBtn: document.getElementById('plant-btn'),
    clearBtn: document.getElementById('clear-btn'),
    angleVal: document.getElementById('angle-val'),
    iterationsVal: document.getElementById('iterations-val')
};

// State
let plants = [];
let time = 0;
let wind = 0;

// Resize canvas
function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// L-System Logic
function generateLSystem(axiom, rules, iterations) {
    let current = axiom;
    for (let i = 0; i < iterations; i++) {
        let next = '';
        for (let char of current) {
            let found = false;
            for (let rule of rules) {
                if (char === rule.predecessor) {
                    next += rule.successor;
                    found = true;
                    break;
                }
            }
            if (!found) next += char;
        }
        current = next;
    }
    return current;
}

// Plant Class
class Plant {
    constructor(x, y, config) {
        this.x = x;
        this.y = y;
        this.config = config;
        this.instructions = generateLSystem(config.axiom, config.rules, config.iterations);
        
        // Visual properties
        this.color = `hsl(${Math.random() * 60 + 100}, 70%, 60%)`;
        this.baseLength = Math.min(window.innerHeight / 4, 150) / Math.pow(1.5, config.iterations);
        this.angleRad = config.angle * (Math.PI / 180);
        
        // Animation
        this.growth = 0;
        this.maxGrowth = 1;
        this.growthSpeed = 0.005 + Math.random() * 0.01;
        this.swayPhase = Math.random() * Math.PI * 2;
    }

    update() {
        if (this.growth < this.maxGrowth) {
            this.growth += this.growthSpeed;
        }
    }

    draw(ctx, time) {
        ctx.save();
        ctx.translate(this.x, this.y);
        
        const currentLen = this.baseLength * this.growth;
        const windEffect = Math.sin(time * 0.001 + this.swayPhase) * 0.02;

        ctx.strokeStyle = this.color;
        ctx.lineWidth = 1;
        ctx.lineCap = 'round';
        ctx.beginPath(); // Start a new path for the whole plant to optimize? No, stroke needs to happen for transforms.
        
        // To optimize, we can use a single path if we track coordinates, but simple interpreter uses transforms.
        // We'll stick to transforms but batch strokes if possible? No, sticking to simple for now.

        for (let char of this.instructions) {
            if (char === 'F') {
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(0, -currentLen);
                ctx.stroke();
                ctx.translate(0, -currentLen);
            } else if (char === '+') {
                ctx.rotate(this.angleRad + windEffect);
            } else if (char === '-') {
                ctx.rotate(-this.angleRad + windEffect);
            } else if (char === '[') {
                ctx.save();
            } else if (char === ']') {
                ctx.restore();
            }
        }
        ctx.restore();
    }
}

// Interaction
function createPlantFromUI(x, y) {
    const rules = [
        { predecessor: 'X', successor: ui.ruleX.value },
        { predecessor: 'F', successor: ui.ruleF.value } // Some standard L-systems use F->FF
    ];
    
    // Parse manual rule input if needed, but fixed inputs are easier for demo
    // We could add a parser for "F=FF, X=F[+X]..." but let's keep inputs separate

    const config = {
        axiom: ui.axiom.value,
        rules: rules,
        angle: parseInt(ui.angle.value),
        iterations: parseInt(ui.iterations.value)
    };

    return new Plant(x, y, config);
}

// Main Loop
function animate(t) {
    requestAnimationFrame(animate);
    
    // Clear with fade effect
    ctx.fillStyle = 'rgba(5, 5, 16, 0.2)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    plants.forEach(p => {
        p.update();
        p.draw(ctx, t);
    });
}

// Event Listeners
ui.plantBtn.addEventListener('click', () => {
    plants.push(createPlantFromUI(canvas.width / 2, canvas.height));
});

ui.clearBtn.addEventListener('click', () => {
    plants = [];
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
});

ui.angle.addEventListener('input', (e) => ui.angleVal.textContent = e.target.value);
ui.iterations.addEventListener('input', (e) => ui.iterationsVal.textContent = e.target.value);

canvas.addEventListener('click', (e) => {
    plants.push(createPlantFromUI(e.clientX, canvas.height));
});

// Initial Plant
plants.push(createPlantFromUI(canvas.width / 2, canvas.height));
animate(0);
