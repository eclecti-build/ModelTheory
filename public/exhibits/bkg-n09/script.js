const canvas = document.getElementById('garden');
const ctx = canvas.getContext('2d');
const integrityValEl = document.getElementById('integrity-val');
const integrityFillEl = document.getElementById('integrity-fill');

let width, height;
let plants = [];
let particles = [];
let audioCtx;
let masterGain;

// Audio Setup
function initAudio() {
    if (audioCtx) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.1;
    masterGain.connect(audioCtx.destination);
}

function playTone(freq, type = 'sine', duration = 0.1, vol = 0.1) {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(vol, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
}

function playGlitch() {
    if (!audioCtx) return;
    const bufferSize = audioCtx.sampleRate * 0.1;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    const gain = audioCtx.createGain();
    gain.gain.value = 0.05;
    noise.connect(gain);
    gain.connect(masterGain);
    noise.start();
}

// L-System Rules
// Axiom: X
// X -> F-[[X]+X]+F[+FX]-X
// F -> FF
const rules = {
    'X': 'F-[[X]+X]+F[+FX]-X',
    'F': 'FF'
};

class Plant {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.axiom = 'X';
        this.sentence = this.axiom;
        this.generation = 0;
        this.maxGenerations = 4;
        this.segments = [];
        this.growing = true;
        this.growthIndex = 0;
        this.angle = Math.PI / 7; // ~25 degrees
        this.len = 4;
        this.colorHue = Math.random() * 360;
        this.baseIntegrity = 1.0;
        
        this.generate();
        this.parse();
    }

    generate() {
        while(this.generation < this.maxGenerations) {
            let nextSentence = '';
            for (let i = 0; i < this.sentence.length; i++) {
                let char = this.sentence.charAt(i);
                nextSentence += rules[char] || char;
            }
            this.sentence = nextSentence;
            this.generation++;
        }
    }

    parse() {
        let currentPos = { x: this.x, y: this.y, angle: -Math.PI / 2 };
        const stack = [];
        let depth = 0;

        for (let i = 0; i < this.sentence.length; i++) {
            const char = this.sentence.charAt(i);
            
            if (char === 'F') {
                const nextX = currentPos.x + Math.cos(currentPos.angle) * this.len;
                const nextY = currentPos.y + Math.sin(currentPos.angle) * this.len;
                
                // Corruption probability increases with depth
                const isCorrupted = Math.random() < (0.05 + (depth * 0.02));
                
                this.segments.push({
                    x1: currentPos.x,
                    y1: currentPos.y,
                    x2: nextX,
                    y2: nextY,
                    active: false,
                    corrupted: isCorrupted,
                    depth: depth,
                    pruned: false
                });
                
                currentPos.x = nextX;
                currentPos.y = nextY;
            } else if (char === '+') {
                currentPos.angle += this.angle + (Math.random() - 0.5) * 0.1;
            } else if (char === '-') {
                currentPos.angle -= this.angle + (Math.random() - 0.5) * 0.1;
            } else if (char === '[') {
                stack.push({ ...currentPos });
                depth++;
            } else if (char === ']') {
                if (stack.length > 0) {
                    currentPos = stack.pop();
                    depth--;
                }
            }
        }
    }

    update() {
        if (this.growing) {
            // Reveal speed
            const speed = 20;
            for(let i=0; i<speed; i++) {
                if(this.growthIndex < this.segments.length) {
                    this.segments[this.growthIndex].active = true;
                    // Audio feedback for growth
                    if (this.growthIndex % 50 === 0) {
                        playTone(300 + (this.segments[this.growthIndex].depth * 100), 'sine', 0.05, 0.02);
                    }
                    this.growthIndex++;
                } else {
                    this.growing = false;
                    break;
                }
            }
        }
    }

    draw() {
        for (let i = 0; i < this.growthIndex; i++) {
            const seg = this.segments[i];
            if (!seg.active || seg.pruned) continue;

            ctx.lineWidth = 1;
            
            if (seg.corrupted) {
                // Glitch visual
                ctx.strokeStyle = `rgba(255, 0, ${Math.random()*255}, 0.8)`;
                if (Math.random() < 0.1) {
                    ctx.fillStyle = '#fff';
                    ctx.fillRect(seg.x1, seg.y1, 2, 2);
                }
                // Jitter
                ctx.beginPath();
                ctx.moveTo(seg.x1 + (Math.random()-0.5)*2, seg.y1 + (Math.random()-0.5)*2);
                ctx.lineTo(seg.x2 + (Math.random()-0.5)*2, seg.y2 + (Math.random()-0.5)*2);
                ctx.stroke();
            } else {
                // Organic visual
                ctx.strokeStyle = `hsla(${this.colorHue}, 80%, 60%, 0.8)`;
                ctx.beginPath();
                ctx.moveTo(seg.x1, seg.y1);
                ctx.lineTo(seg.x2, seg.y2);
                ctx.stroke();
            }
        }
    }

    prune(mx, my) {
        for (let i = 0; i < this.growthIndex; i++) {
            const seg = this.segments[i];
            if (!seg.active || seg.pruned) continue;
            
            // Simple distance check
            const dx = mx - seg.x1;
            const dy = my - seg.y1;
            const dist = dx*dx + dy*dy; // squared distance
            
            if (dist < 400) { // 20px radius
                seg.pruned = true;
                if (Math.random() < 0.2) {
                    playGlitch();
                    createParticles(seg.x1, seg.y1, seg.corrupted ? '#ff00ff' : '#00ff00');
                }
                // Also prune children? Too complex to track graph.
                // Just marking this segment as pruned creates "floating" branches which looks cool/glitchy.
            }
        }
    }
}

class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.life = 1.0;
        this.color = color;
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= 0.02;
    }
    draw() {
        ctx.fillStyle = this.color;
        ctx.globalAlpha = this.life;
        ctx.fillRect(this.x, this.y, 2, 2);
        ctx.globalAlpha = 1.0;
    }
}

function createParticles(x, y, color) {
    for(let i=0; i<3; i++) {
        particles.push(new Particle(x, y, color));
    }
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}

function loop() {
    // Fade trail
    ctx.fillStyle = 'rgba(5, 5, 5, 0.3)';
    ctx.fillRect(0, 0, width, height);
    
    // Stats
    let totalSegs = 0;
    let corruptedSegs = 0;
    let prunedSegs = 0;

    // Plants
    for (let i = plants.length - 1; i >= 0; i--) {
        const p = plants[i];
        p.update();
        p.draw();
        
        // Count stats
        for (const seg of p.segments) {
            if (seg.active) {
                totalSegs++;
                if (seg.corrupted) corruptedSegs++;
                if (seg.pruned) prunedSegs++;
            }
        }
        
        // Remove dead plants (optimization)
        if (!p.growing && p.segments.every(s => s.pruned)) {
            plants.splice(i, 1);
        }
    }
    
    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.update();
        p.draw();
        if (p.life <= 0) particles.splice(i, 1);
    }
    
    // Update UI
    if (totalSegs > 0) {
        const activeSegs = totalSegs - prunedSegs;
        if (activeSegs > 0) {
            const integrity = Math.max(0, 100 - ((corruptedSegs / activeSegs) * 100));
            integrityValEl.innerText = integrity.toFixed(0) + '%';
            integrityFillEl.style.width = integrity + '%';
            
            if (integrity < 50) {
                integrityFillEl.style.backgroundColor = '#ff0055';
                integrityValEl.style.color = '#ff0055';
            } else {
                integrityFillEl.style.backgroundColor = '#33ff33';
                integrityValEl.style.color = '#33ff33';
            }
        }
    }

    requestAnimationFrame(loop);
}

window.addEventListener('resize', resize);
window.addEventListener('mousedown', (e) => {
    initAudio();
    plants.push(new Plant(e.clientX, e.clientY));
    playTone(440, 'triangle', 0.2, 0.2);
});

window.addEventListener('mousemove', (e) => {
    if (!audioCtx) return; // Don't prune until audio initialized (first click)
    for (const p of plants) {
        p.prune(e.clientX, e.clientY);
    }
});

// Auto-plant one in the center to start
resize();
setTimeout(() => {
    plants.push(new Plant(width/2, height/2));
}, 500);

loop();
