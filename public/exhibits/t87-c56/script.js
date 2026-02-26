/* script.js */

const CONFIG = {
    baseSpeed: 0.05, // Progress per frame
    connectionDistance: 150,
    tempo: 120
};

let audioCtx;
let masterGain;
let reverbNode;

const Synth = {
    init() {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        masterGain = audioCtx.createGain();
        masterGain.connect(audioCtx.destination);
        masterGain.gain.value = 0.3;

        // Reverb
        reverbNode = audioCtx.createConvolver();
        const reverbGain = audioCtx.createGain();
        reverbGain.gain.value = 0.5;
        reverbNode.connect(reverbGain);
        reverbGain.connect(masterGain);
        
        // Impulse Response
        const rate = audioCtx.sampleRate;
        const length = rate * 2;
        const impulse = audioCtx.createBuffer(2, length, rate);
        for (let c = 0; c < 2; c++) {
            const channel = impulse.getChannelData(c);
            for (let i = 0; i < length; i++) {
                channel[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2);
            }
        }
        reverbNode.buffer = impulse;
    },

    play(y, x) {
        if (!audioCtx) return;
        if (audioCtx.state === 'suspended') audioCtx.resume();

        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        const panner = audioCtx.createStereoPanner();

        // Pentatonic Scale Mapping
        // Map Y (0 to height) to Frequency (High to Low)
        const root = 196.00; // G3
        const scale = [1, 9/8, 5/4, 3/2, 5/3, 2]; // Major Pentatonic ratios
        
        const normalizedY = 1 - (y / window.innerHeight); // 0 (bottom) to 1 (top)
        const steps = Math.floor(normalizedY * 15); // Range of 3 octaves
        const octave = Math.floor(steps / 5);
        const note = steps % 5;
        
        const freq = root * Math.pow(2, octave) * scale[note];

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        
        // Pan
        const pan = (x / window.innerWidth) * 2 - 1;
        panner.pan.value = pan;

        // Envelope
        const now = audioCtx.currentTime;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.2, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);

        osc.connect(gain);
        gain.connect(panner);
        panner.connect(masterGain);
        panner.connect(reverbNode);

        osc.start(now);
        osc.stop(now + 1.0);
    }
};

class Pulse {
    constructor(from, to) {
        this.from = from;
        this.to = to;
        this.progress = 0;
        this.distance = Math.hypot(to.x - from.x, to.y - from.y);
        this.dead = false;
    }

    update() {
        // Speed logic: shorter distance = faster travel? Or constant speed?
        // Constant speed means time varies by distance.
        // Let's use constant speed in pixels per frame
        const speedPx = 3 * (CONFIG.tempo / 120);
        const progressStep = speedPx / this.distance;
        
        this.progress += progressStep;

        if (this.progress >= 1) {
            this.progress = 1;
            this.dead = true;
            this.to.trigger(this.from);
        }
    }

    draw(ctx) {
        const x = this.from.x + (this.to.x - this.from.x) * this.progress;
        const y = this.from.y + (this.to.y - this.from.y) * this.progress;

        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
    }
}

class Star {
    constructor(galaxy, x, y) {
        this.galaxy = galaxy;
        this.x = x;
        this.y = y;
        this.connections = [];
        this.hue = Math.floor(Math.random() * 40 + 180); // Cyan/Blue
        this.radius = 4;
        this.pulseRadius = 0;
        this.lastTrigger = 0;
    }

    connect(other) {
        if (!this.connections.includes(other)) {
            this.connections.push(other);
            other.connections.push(this);
        }
    }

    trigger(source = null) {
        const now = Date.now();
        if (now - this.lastTrigger < 100) return; // Debounce
        this.lastTrigger = now;

        this.pulseRadius = 20;
        Synth.play(this.y, this.x);

        this.connections.forEach(neighbor => {
            if (neighbor !== source) {
                this.galaxy.pulses.push(new Pulse(this, neighbor));
            }
        });
    }

    draw(ctx) {
        // Draw connections
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 1;
        this.connections.forEach(c => {
            ctx.beginPath();
            ctx.moveTo(this.x, this.y);
            ctx.lineTo(c.x, c.y);
            ctx.stroke();
        });

        // Star
        ctx.fillStyle = `hsl(${this.hue}, 80%, 60%)`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();

        // Pulse Visual
        if (this.pulseRadius > 0) {
            ctx.strokeStyle = `hsla(${this.hue}, 100%, 80%, ${this.pulseRadius / 20})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(this.x, this.y, 25 - this.pulseRadius, 0, Math.PI * 2);
            ctx.stroke();
            this.pulseRadius -= 0.5;
        }
    }
}

class Galaxy {
    constructor() {
        this.canvas = document.getElementById('visuals');
        this.ctx = this.canvas.getContext('2d');
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.stars = [];
        this.pulses = [];
        
        this.resize();
        window.addEventListener('resize', () => this.resize());
        this.canvas.addEventListener('mousedown', (e) => this.handleClick(e));
        
        this.loop = this.loop.bind(this);
        requestAnimationFrame(this.loop);
    }

    resize() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.canvas.width = this.width;
        this.canvas.height = this.height;
    }

    handleClick(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        // Check proximity
        const clicked = this.stars.find(s => Math.hypot(s.x - x, s.y - y) < 20);
        if (clicked) {
            clicked.trigger();
        } else {
            const star = new Star(this, x, y);
            
            // Connect
            this.stars.forEach(other => {
                if (Math.hypot(star.x - other.x, star.y - other.y) < CONFIG.connectionDistance) {
                    star.connect(other);
                }
            });
            
            this.stars.push(star);
            star.trigger();
        }
    }

    clear() {
        this.stars = [];
        this.pulses = [];
    }

    loop() {
        // Clear with fade for trails? No, strict clear for clean look
        this.ctx.fillStyle = '#050510';
        this.ctx.fillRect(0, 0, this.width, this.height);

        // Update Pulses
        for (let i = this.pulses.length - 1; i >= 0; i--) {
            const p = this.pulses[i];
            p.update();
            p.draw(this.ctx);
            if (p.dead) this.pulses.splice(i, 1);
        }

        // Draw Stars
        this.stars.forEach(s => s.draw(this.ctx));

        requestAnimationFrame(this.loop);
    }
}

// UI
const startBtn = document.getElementById('start-btn');
const overlay = document.getElementById('overlay');
const controls = document.getElementById('controls');
let galaxy;

startBtn.addEventListener('click', () => {
    Synth.init();
    overlay.classList.add('hidden');
    controls.classList.add('visible');
    galaxy = new Galaxy();
});

document.getElementById('clear-btn').addEventListener('click', () => {
    if (galaxy) galaxy.clear();
});

document.getElementById('tempo').addEventListener('input', (e) => {
    CONFIG.tempo = parseInt(e.target.value);
});
