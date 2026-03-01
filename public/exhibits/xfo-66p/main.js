// Xenomorphic Soup
// An artificial life simulation exploring emergent aesthetics.

const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const ctx = canvas.getContext('2d');

let width, height;
let agents = [];
let particles = []; // For death effects
const MAX_AGENTS = 150;
const MIN_AGENTS = 20;

const popDisplay = document.getElementById('population');
const overlay = document.getElementById('start-overlay');
let running = false;

// Audio Context
let audioCtx;
let masterGain;
let convolver;

function initAudio() {
    if (audioCtx) return;
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.1;
        
        // Create a simple impulse response for reverb
        const duration = 2;
        const rate = audioCtx.sampleRate;
        const length = rate * duration;
        const impulse = audioCtx.createBuffer(2, length, rate);
        const left = impulse.getChannelData(0);
        const right = impulse.getChannelData(1);
        for (let i = 0; i < length; i++) {
            const decay = Math.pow(1 - i / length, 2);
            left[i] = (Math.random() * 2 - 1) * decay;
            right[i] = (Math.random() * 2 - 1) * decay;
        }
        convolver = audioCtx.createConvolver();
        convolver.buffer = impulse;
        convolver.connect(masterGain);
        masterGain.connect(audioCtx.destination);
    } catch (e) {
        console.warn('Audio not supported', e);
    }
}

function playTone(freq, type = 'sine', duration = 0.1) {
    if (!audioCtx) return;
    try {
        const osc = audioCtx.createOscillator();
        const env = audioCtx.createGain();
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        osc.type = type;
        env.gain.setValueAtTime(0.05, audioCtx.currentTime);
        env.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
        osc.connect(env);
        env.connect(convolver);
        osc.start();
        osc.stop(audioCtx.currentTime + duration);
    } catch(e) {}
}

class DNA {
    constructor(parentDNA) {
        if (parentDNA) {
            this.sides = parentDNA.sides;
            this.radius = parentDNA.radius + (Math.random() - 0.5) * 5;
            this.speed = parentDNA.speed + (Math.random() - 0.5) * 0.2;
            this.hue = (parentDNA.hue + (Math.random() - 0.5) * 20 + 360) % 360;
            this.turnRate = parentDNA.turnRate + (Math.random() - 0.5) * 0.01;
        } else {
            this.sides = Math.floor(Math.random() * 5) + 3;
            this.radius = Math.random() * 10 + 5;
            this.speed = Math.random() * 2 + 0.5;
            this.hue = Math.random() * 360;
            this.turnRate = (Math.random() - 0.5) * 0.1;
        }
        // Clamp values
        this.radius = Math.max(2, Math.min(30, this.radius));
        this.speed = Math.max(0.1, Math.min(4, this.speed));
    }
}

class Agent {
    constructor(x, y, dna) {
        this.x = x;
        this.y = y;
        this.dna = dna || new DNA();
        this.vx = Math.random() - 0.5;
        this.vy = Math.random() - 0.5;
        this.angle = Math.random() * Math.PI * 2;
        this.energy = 100;
        this.age = 0;
        this.dead = false;
        
        // Shape offsets for organic movement
        this.offsets = new Array(this.dna.sides).fill(0).map(() => Math.random() * Math.PI * 2);
    }

    update() {
        this.age++;
        this.energy -= 0.1 + (this.dna.speed * 0.05) + (this.dna.radius * 0.01);
        
        if (this.energy <= 0) {
            this.dead = true;
            return;
        }

        // Movement
        this.angle += this.dna.turnRate + (Math.random() - 0.5) * 0.05;
        this.vx = Math.cos(this.angle) * this.dna.speed;
        this.vy = Math.sin(this.angle) * this.dna.speed;
        
        this.x += this.vx;
        this.y += this.vy;

        // Wrap around
        if (this.x < -this.dna.radius) this.x = width + this.dna.radius;
        if (this.x > width + this.dna.radius) this.x = -this.dna.radius;
        if (this.y < -this.dna.radius) this.y = height + this.dna.radius;
        if (this.y > height + this.dna.radius) this.y = -this.dna.radius;

        // Reproduce check
        if (this.energy > 150 && Math.random() < 0.01) {
            this.reproduce();
        }
    }

    draw() {
        ctx.strokeStyle = `hsla(${this.dna.hue}, 70%, 60%, ${Math.min(1, this.energy / 100)})`;
        ctx.fillStyle = `hsla(${this.dna.hue}, 70%, 60%, 0.1)`;
        ctx.lineWidth = 1.5;
        
        ctx.beginPath();
        for (let i = 0; i <= this.dna.sides; i++) {
            const theta = (i / this.dna.sides) * Math.PI * 2;
            const r = this.dna.radius + Math.sin(this.age * 0.1 + this.offsets[i % this.dna.sides]) * (this.dna.radius * 0.3);
            const px = this.x + Math.cos(theta + this.angle) * r;
            const py = this.y + Math.sin(theta + this.angle) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
    }

    reproduce() {
        this.energy *= 0.6; // Cost of reproduction
        const childDNA = new DNA(this.dna);
        // Chance for mutation
        if (Math.random() < 0.1) childDNA.hue = (childDNA.hue + 180) % 360; 
        
        agents.push(new Agent(this.x, this.y, childDNA));
        playTone(200 + this.dna.hue, 'triangle', 0.1);
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

function update() {
    // Fade background
    ctx.fillStyle = 'rgba(8, 8, 10, 0.2)';
    ctx.fillRect(0, 0, width, height);
    
    // Update agents
    for (let i = agents.length - 1; i >= 0; i--) {
        const a = agents[i];
        a.update();
        if (a.dead) {
            playTone(100 + a.dna.hue * 0.5, 'sawtooth', 0.05);
            agents.splice(i, 1);
        } else {
            a.draw();
        }
    }

    // Interactions (simple O(N^2))
    for (let i = 0; i < agents.length; i++) {
        for (let j = i + 1; j < agents.length; j++) {
            const a = agents[i];
            const b = agents[j];
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            
            if (dist < (a.dna.radius + b.dna.radius)) {
                // Collision: energy exchange
                const totalEnergy = a.energy + b.energy;
                a.energy = totalEnergy * 0.5;
                b.energy = totalEnergy * 0.5;
                
                // Repel
                const angle = Math.atan2(dy, dx);
                const force = 0.5;
                a.x += Math.cos(angle) * force;
                a.y += Math.sin(angle) * force;
                b.x -= Math.cos(angle) * force;
                b.y -= Math.sin(angle) * force;
            }
        }
    }

    // Population control
    if (agents.length < MIN_AGENTS && Math.random() < 0.05) {
        agents.push(new Agent(Math.random() * width, Math.random() * height));
    }
    
    // Feed everyone a tiny bit if population is low
    if (agents.length < 50) {
        agents.forEach(a => a.energy += 0.2);
    }

    if (popDisplay) popDisplay.innerText = agents.length;

    requestAnimationFrame(update);
}

// Start
window.addEventListener('resize', resize);
window.addEventListener('click', () => {
    initAudio();
    if (overlay) overlay.style.opacity = 0;
    
    // Burst
    for(let i=0; i<5; i++) agents.push(new Agent(width/2, height/2));
});

resize();
// Seed
for(let i=0; i<MIN_AGENTS; i++) agents.push(new Agent(Math.random() * window.innerWidth, Math.random() * window.innerHeight));

update();
