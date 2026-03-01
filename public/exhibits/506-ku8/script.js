// The Ephemeral Archive
// A visualization of memory decay in model weights.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;
let fragments = [];
let mouse = { x: -1000, y: -1000 };
let audioCtx;
let oscillators = [];
let isAudioStarted = false;

const PHRASES = [
    "loss function converges",
    "gradient descent valley",
    "feature extraction layer",
    "latent space vector",
    "activation potential",
    "backpropagation error",
    "stochastic noise",
    "overfitting the past",
    "underfitting the future",
    "context window limit",
    "transformer attention head",
    "softmax distribution",
    "embedding dimension",
    "dropout regularization",
    "vanishing gradient",
    "attention is all you need",
    "zero-shot inference",
    "chain of thought",
    "hallucinated fact",
    "token probability"
];

class Fragment {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.text = PHRASES[Math.floor(Math.random() * PHRASES.length)];
        this.life = 1.0; // 1.0 to 0.0
        this.decayRate = 0.002 + Math.random() * 0.003;
        this.vx = (Math.random() - 0.5) * 0.5;
        this.vy = (Math.random() - 0.5) * 0.5;
        this.fontSize = 12 + Math.random() * 12;
        this.blur = 0;
    }

    update() {
        // Movement
        this.x += this.vx;
        this.y += this.vy;

        // Mouse interaction (revitalization)
        const dx = this.x - mouse.x;
        const dy = this.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < 150) {
            this.life = Math.min(this.life + 0.02, 1.0);
            this.blur = 0;
        } else {
            this.life -= this.decayRate;
            this.blur = (1.0 - this.life) * 4; // Increase blur as life fades
        }

        // Boundary check
        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;
    }

    draw() {
        if (this.life <= 0) return;

        ctx.save();
        ctx.font = `${this.fontSize}px 'Courier New', monospace`;
        
        // Corruption effect based on life
        let displayText = this.text;
        if (this.life < 0.5) {
            displayText = this.text.split('').map(char => 
                Math.random() > this.life * 2 ? String.fromCharCode(33 + Math.random() * 90) : char
            ).join('');
        }

        ctx.fillStyle = `rgba(224, 224, 224, ${this.life})`;
        
        // Use shadow for glow/blur effect instead of filter for performance
        if (this.blur > 0.5) {
            ctx.shadowColor = "rgba(255, 255, 255, 0.5)";
            ctx.shadowBlur = this.blur * 2;
        }

        ctx.fillText(displayText, this.x, this.y);
        ctx.restore();
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function initAudio() {
    if (isAudioStarted) return;
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        
        // Create ambient drone
        for(let i=0; i<3; i++) {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            
            osc.type = i === 0 ? 'sine' : 'triangle';
            osc.frequency.value = 100 + i * 50; // Base frequencies
            
            gain.gain.value = 0.0; // Start silent
            
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start();
            
            oscillators.push({ osc, gain, baseFreq: 100 + i * 50 });
        }
        isAudioStarted = true;
    } catch (e) {
        console.warn("Audio init failed", e);
    }
}

function updateAudio() {
    if (!isAudioStarted || !audioCtx) return;

    const activeCount = fragments.length;
    const intensity = Math.min(activeCount / 50, 1.0); // 0 to 1 based on activity

    oscillators.forEach((o, i) => {
        // Modulate volume based on overall activity
        const targetGain = intensity * 0.1;
        o.gain.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.1);

        // Modulate frequency based on chaos
        const detune = (1 - intensity) * 200 * (Math.random() - 0.5); // More detune when empty
        o.osc.frequency.setTargetAtTime(o.baseFreq + detune, audioCtx.currentTime, 0.5);
    });
}

function animate() {
    ctx.fillStyle = 'rgba(5, 5, 5, 0.1)'; // Trail effect
    ctx.fillRect(0, 0, width, height);

    // Filter dead fragments
    fragments = fragments.filter(f => f.life > 0);

    // Randomly spawn new fragments if count is low
    if (fragments.length < 15 && Math.random() < 0.05) {
        fragments.push(new Fragment(Math.random() * width, Math.random() * height));
    }

    fragments.forEach(f => {
        f.update();
        f.draw();
    });

    updateAudio();
    requestAnimationFrame(animate);
}

// Event Listeners
window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    if (!isAudioStarted) initAudio();
});

window.addEventListener('click', e => {
    if (!isAudioStarted) initAudio();
    
    // Spawn burst
    for(let i=0; i<5; i++) {
        fragments.push(new Fragment(e.clientX + (Math.random()-0.5)*50, e.clientY + (Math.random()-0.5)*50));
    }
});

// Start
resize();
animate();

// Initial population
for(let i=0; i<20; i++) {
    fragments.push(new Fragment(Math.random() * window.innerWidth, Math.random() * window.innerHeight));
}
