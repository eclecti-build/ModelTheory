const canvas = document.getElementById('world');
const ctx = canvas.getContext('2d');
const input = document.getElementById('seed-input');
const driftBtn = document.getElementById('drift-btn');

let width, height;
let particles = [];
let animationId;

// Simple associative dictionary for "semantic" shifts
const associations = {
    "model": ["theory", "structure", "form", "logic", "system", "agent"],
    "dream": ["sleep", "vision", "code", "noise", "latency", "signal"],
    "electric": ["power", "shock", "current", "flow", "spark", "wire"],
    "definition": ["meaning", "limit", "text", "void", "bound", "term"],
    "theory": ["practice", "idea", "axiom", "proof", "law"],
    "structure": ["chaos", "order", "skeleton", "web", "grid"],
    "time": ["space", "clock", "tick", "end", "loop", "moment"],
    "space": ["void", "time", "area", "zone", "field", "room"],
    "light": ["dark", "ray", "sun", "lamp", "beam", "photon"],
    "dark": ["light", "night", "shadow", "void", "black", "dim"],
    "human": ["machine", "body", "mind", "soul", "user", "agent"],
    "machine": ["human", "bot", "gear", "chip", "core", "shell"],
    "code": ["law", "text", "bug", "data", "source", "key"],
    "data": ["fact", "info", "noise", "flow", "bit", "byte"],
    "drift": ["float", "wander", "shift", "flux", "change"],
    "meaning": ["sense", "intent", "value", "truth", " lie"],
    "word": ["term", "sign", "mark", "sound", "voice"]
};

const commonWords = ["the", "of", "and", "a", "to", "in", "is", "you", "that", "it", "he", "was", "for", "on", "are", "as", "with", "his", "they", "I", "at", "be", "this", "have", "from"];

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    layout(input.value);
}

window.addEventListener('resize', resize);

class Particle {
    constructor(x, y, char, targetX, targetY) {
        this.x = x;
        this.y = y;
        this.targetX = targetX;
        this.targetY = targetY;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
        this.char = char;
        this.color = '#eee';
        this.state = 'settled'; // settled, drifting, seeking
        this.speed = 0.05 + Math.random() * 0.05;
        this.fontSize = 16 + Math.random() * 8;
        this.opacity = 1;
    }

    update() {
        if (this.state === 'settled') {
            // Slight hover/wobble
            const dx = this.targetX - this.x;
            const dy = this.targetY - this.y;
            this.x += dx * 0.1;
            this.y += dy * 0.1;
            
            // Random jitter
            if (Math.random() < 0.01) {
                this.x += (Math.random() - 0.5) * 2;
                this.y += (Math.random() - 0.5) * 2;
            }

            // Occasionally drift away
            if (Math.random() < 0.0005) {
                this.state = 'drifting';
                this.vx = (Math.random() - 0.5) * 1;
                this.vy = (Math.random() - 0.5) * 1;
            }
        } else if (this.state === 'drifting') {
            this.x += this.vx;
            this.y += this.vy;
            this.vx += (Math.random() - 0.5) * 0.1;
            this.vy += (Math.random() - 0.5) * 0.1;

            // Boundary bounce
            if (this.x < 0 || this.x > width) this.vx *= -1;
            if (this.y < 0 || this.y > height) this.vy *= -1;
            
            this.opacity = Math.max(0.2, this.opacity - 0.001);

            // Chance to change character
            if (Math.random() < 0.02) {
                this.char = String.fromCharCode(33 + Math.floor(Math.random() * 94));
                this.color = '#555';
            }
        } else if (this.state === 'seeking') {
            const dx = this.targetX - this.x;
            const dy = this.targetY - this.y;
            this.vx += dx * 0.05;
            this.vy += dy * 0.05;
            this.vx *= 0.9; // friction
            this.vy *= 0.9;
            this.x += this.vx;
            this.y += this.vy;
            this.opacity = Math.min(1, this.opacity + 0.05);
            
            if (Math.abs(dx) < 1 && Math.abs(dy) < 1) {
                this.state = 'settled';
                this.color = '#eee';
            }
        }
    }

    draw(ctx) {
        ctx.globalAlpha = this.opacity;
        ctx.fillStyle = this.color;
        ctx.font = `${this.fontSize}px 'Courier New', monospace`;
        ctx.fillText(this.char, this.x, this.y);
        ctx.globalAlpha = 1;
    }
}

function getRelatedWord(word) {
    const clean = word.toLowerCase().replace(/[^a-z]/g, '');
    if (associations[clean]) {
        const list = associations[clean];
        return list[Math.floor(Math.random() * list.length)];
    }
    // Drifting into randomness if no association
    if (Math.random() < 0.1) return commonWords[Math.floor(Math.random() * commonWords.length)];
    return word; 
}

function layout(text) {
    ctx.font = '24px "Courier New", monospace';
    
    // Split into lines first to center vertically roughly
    const words = text.split(' ');
    let lines = [];
    let currentLine = [];
    let currentLineWidth = 0;
    const maxWidth = width * 0.8;
    
    words.forEach(word => {
        const wordWidth = ctx.measureText(word).width;
        if (currentLineWidth + wordWidth > maxWidth) {
            lines.push(currentLine);
            currentLine = [word];
            currentLineWidth = wordWidth;
        } else {
            currentLine.push(word);
            currentLineWidth += ctx.measureText(word + ' ').width;
        }
    });
    if (currentLine.length > 0) lines.push(currentLine);

    // Calculate starting Y to center vertically
    const lineHeight = 40;
    const totalHeight = lines.length * lineHeight;
    let startY = (height - totalHeight) / 2;
    
    let particleIndex = 0;
    
    lines.forEach((lineWords, lineIdx) => {
        // Calculate line width to center horizontally
        let lineWidth = 0;
        lineWords.forEach(w => lineWidth += ctx.measureText(w + ' ').width);
        let startX = (width - lineWidth) / 2;
        
        let currentX = startX;
        let currentY = startY + (lineIdx * lineHeight);
        
        lineWords.forEach(word => {
            for (let i = 0; i < word.length; i++) {
                const char = word[i];
                const charWidth = ctx.measureText(char).width;
                
                if (particleIndex < particles.length) {
                    const p = particles[particleIndex];
                    p.targetX = currentX;
                    p.targetY = currentY;
                    // If char changed (e.g. drift), update it
                    if (p.char !== char) {
                        p.char = char;
                        p.color = '#aaf';
                        p.state = 'seeking';
                    } else {
                        // Just move to new spot
                        p.state = 'seeking';
                    }
                } else {
                    const p = new Particle(
                        Math.random() * width, 
                        Math.random() * height, 
                        char, 
                        currentX, 
                        currentY
                    );
                    p.state = 'seeking';
                    p.color = '#aaf';
                    particles.push(p);
                }
                
                currentX += charWidth;
                particleIndex++;
            }
            currentX += ctx.measureText(' ').width;
        });
    });

    // Remove excess particles
    if (particleIndex < particles.length) {
        // Let extras drift away instead of disappearing instantly?
        // Or just mark them as free-floating until garbage collected?
        // Simpler: just remove them for now to keep performance high
        particles.splice(particleIndex);
    }
}

function drift() {
    const currentInput = input.value;
    const words = currentInput.split(' ');
    const newWords = words.map(w => {
        if (Math.random() < 0.3) { 
            return getRelatedWord(w);
        }
        return w;
    });
    
    const newText = newWords.join(' ');
    input.value = newText;
    layout(newText);
}

function animate() {
    // Clear with trail effect
    ctx.fillStyle = 'rgba(5, 5, 5, 0.2)';
    ctx.fillRect(0, 0, width, height);
    
    particles.forEach(p => {
        p.update();
        p.draw(ctx);
    });
    
    requestAnimationFrame(animate);
}

// Initial setup
resize(); // This calls layout()
animate();

driftBtn.addEventListener('click', drift);

input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        drift();
    }
});

input.addEventListener('input', (e) => {
    layout(e.target.value);
});
