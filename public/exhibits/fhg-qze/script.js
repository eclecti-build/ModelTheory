const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const info = document.getElementById('info');
let width, height;
let nodes = [];
let ripples = [];
let audioCtx;
let isAudioInitialized = false;

// Audio setup
function initAudio() {
    if (isAudioInitialized) return;
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        isAudioInitialized = true;
        // Fade out info
        if (info) info.classList.add('fade');
    } catch (e) {
        console.error('Web Audio API not supported', e);
    }
}

function playTone(frequency, type = 'sine', duration = 0.1, volume = 0.05) {
    if (!isAudioInitialized) return;
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);
    
    gainNode.gain.setValueAtTime(volume, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
}

class Ripple {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radius = 0;
        this.maxRadius = 300;
        this.speed = 5;
        this.alpha = 1;
        this.isDead = false;
    }

    update() {
        this.radius += this.speed;
        this.alpha -= 0.02;
        if (this.alpha <= 0) this.isDead = true;

        // Interact with nodes
        for (let node of nodes) {
            const d = Math.hypot(node.x - this.x, node.y - this.y);
            if (Math.abs(d - this.radius) < 10 && !node.isDead) {
                node.energy += 2; // Small boost from wave
                node.pulse = 1; // Visual feedback
            }
        }
    }

    draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(88, 166, 255, ${this.alpha})`;
        ctx.lineWidth = 2;
        ctx.stroke();
    }
}

class Node {
    constructor(x, y, genes, parent = null) {
        this.x = x;
        this.y = y;
        this.genes = genes; 
        // genes: { hue, branchAngle, growthRate, lifespan, branchChance }
        this.energy = 50;
        this.parent = parent;
        this.children = [];
        this.age = 0;
        this.isDead = false;
        this.size = 2;
        this.pulse = 0;
    }

    update() {
        if (this.isDead) return;

        this.age++;
        this.energy -= 0.1; // Slow decay
        if (this.pulse > 0) this.pulse -= 0.05;

        // Branch condition
        // Only branch if healthy and not too crowded locally
        if (this.energy > 60 && this.children.length < 3 && Math.random() < this.genes.branchChance) {
            this.branch();
        }

        // Death condition
        if (this.energy <= 0 || this.age > this.genes.lifespan) {
            this.isDead = true;
        }
    }

    branch() {
        const angleVar = (Math.random() - 0.5) * this.genes.branchAngle;
        const length = 10 + Math.random() * 20;
        
        let parentAngle = -Math.PI / 2;
        if (this.parent) {
            parentAngle = Math.atan2(this.y - this.parent.y, this.x - this.parent.x);
        }

        const newAngle = parentAngle + angleVar;
        const newX = this.x + Math.cos(newAngle) * length;
        const newY = this.y + Math.sin(newAngle) * length;

        // Bounds check
        if (newX < 0 || newX > width || newY < 0 || newY > height) return;

        // Mutation
        const newGenes = { ...this.genes };
        if (Math.random() < 0.2) {
            newGenes.hue = (newGenes.hue + (Math.random() - 0.5) * 30 + 360) % 360;
            newGenes.branchAngle += (Math.random() - 0.5) * 0.2;
            newGenes.lifespan += (Math.random() - 0.5) * 50;
        }

        const child = new Node(newX, newY, newGenes, this);
        this.children.push(child);
        nodes.push(child);
        this.energy -= 20; // Cost
        
        // Play sound (subtle)
        if (Math.random() < 0.1) {
            playTone(400 + (newGenes.hue), 'sine', 0.1, 0.02);
        }
    }

    draw() {
        if (this.parent) {
            ctx.beginPath();
            ctx.moveTo(this.parent.x, this.parent.y);
            ctx.lineTo(this.x, this.y);
            const alpha = this.isDead ? 0.1 : 0.6;
            ctx.strokeStyle = `hsla(${this.genes.hue}, 70%, 60%, ${alpha})`;
            ctx.lineWidth = this.isDead ? 0.5 : (this.energy / 50) * 2 + this.pulse * 5;
            ctx.stroke();
        }

        if (!this.isDead) {
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.size + this.pulse * 3, 0, Math.PI * 2);
            ctx.fillStyle = `hsla(${this.genes.hue}, 100%, 70%, ${0.8 + this.pulse})`;
            ctx.fill();
        }
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function spawnSeed(x, y) {
    const genes = {
        hue: Math.random() * 360,
        branchAngle: Math.PI / 3,
        growthRate: 1,
        lifespan: 300 + Math.random() * 200,
        branchChance: 0.05
    };
    nodes.push(new Node(x, y, genes));
    playTone(220, 'triangle', 0.3, 0.1);
}

function init() {
    resize();
    // Start with a seed
    spawnSeed(width / 2, height - 50);
}

function animate() {
    // Fade trail
    ctx.fillStyle = 'rgba(13, 17, 23, 0.3)'; // Slightly more opaque to clear trails faster
    ctx.fillRect(0, 0, width, height);

    // Update Ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].update();
        ripples[i].draw();
        if (ripples[i].isDead) ripples.splice(i, 1);
    }

    // Update & Draw Nodes
    for (let i = nodes.length - 1; i >= 0; i--) {
        nodes[i].update();
        nodes[i].draw();
    }

    // Cleanup dead nodes if too many
    // Keep removing from the beginning (oldest) to maintain performance
    if (nodes.length > 1500) {
        let removed = 0;
        for (let i = 0; i < nodes.length; i++) {
             if (nodes[i].isDead) {
                 nodes.splice(i, 1);
                 removed++;
                 i--;
                 if (removed > 20) break;
             }
        }
        // Hard cap
        if (nodes.length > 2000) {
            nodes.splice(0, nodes.length - 2000);
        }
    }

    requestAnimationFrame(animate);
}

canvas.addEventListener('click', (e) => {
    initAudio();
    const x = e.clientX;
    const y = e.clientY;
    
    ripples.push(new Ripple(x, y));
    playTone(150, 'sawtooth', 0.2, 0.05);

    // Chance to spawn new seed if clicked far from others
    let nearby = false;
    for (let node of nodes) {
        if (Math.hypot(node.x - x, node.y - y) < 50) {
            nearby = true;
            break;
        }
    }
    
    if (!nearby) {
        spawnSeed(x, y);
    }
});

window.addEventListener('resize', resize);

init();
animate();
