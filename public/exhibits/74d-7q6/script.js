// Neural Noise Garden
// A generative audio-visual experience

const canvas = document.getElementById('garden');
const ctx = canvas.getContext('2d');
let plants = [];
let audioCtx;
let masterGain;
let compressor;
let width, height;

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
resize();

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.5;
        
        compressor = audioCtx.createDynamicsCompressor();
        compressor.threshold.value = -24;
        compressor.knee.value = 30;
        compressor.ratio.value = 12;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.25;

        masterGain.connect(compressor);
        compressor.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

class Branch {
    constructor(x, y, angle, depth, plant) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.depth = depth;
        this.plant = plant;
        this.length = 0;
        this.maxLength = (Math.random() * 40 + 20) * Math.pow(0.85, depth);
        this.width = (Math.random() * 3 + 2) * Math.pow(0.7, depth);
        this.growthSpeed = 1 + Math.random() * 1.5;
        this.finished = false;
        this.children = [];
    }

    update() {
        if (this.length < this.maxLength) {
            this.length += this.growthSpeed;
            // Update audio frequency slightly as we grow
            this.plant.modulateSound(this.growthSpeed * 0.1);
        } else if (!this.finished) {
            this.finished = true;
            this.length = this.maxLength; // Ensure we stop exactly at max
            
            if (this.depth < 6 && Math.random() > 0.2) { // Max depth 6
                const numChildren = Math.floor(Math.random() * 2) + 1;
                const spread = Math.PI / 3;
                
                for (let i = 0; i < numChildren; i++) {
                    const deviation = (Math.random() - 0.5) * spread;
                    const endX = this.x + Math.cos(this.angle) * this.length;
                    const endY = this.y + Math.sin(this.angle) * this.length;
                    this.children.push(new Branch(endX, endY, this.angle + deviation, this.depth + 1, this.plant));
                }
            }
        }

        for (const child of this.children) {
            child.update();
        }
    }

    draw(ctx) {
        ctx.lineWidth = this.width;
        
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        const endX = this.x + Math.cos(this.angle) * this.length;
        const endY = this.y + Math.sin(this.angle) * this.length;
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // Draw node at joint
        if (this.finished && this.children.length > 0) {
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(endX, endY, this.width * 0.5, 0, Math.PI * 2);
            ctx.fill();
        }

        for (const child of this.children) {
            child.draw(ctx);
        }
    }
}

class Plant {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.hue = Math.random() * 60 + 100; // Green/Teal/Blue spectrum
        this.root = new Branch(x, y, -Math.PI / 2, 0, this);
        this.age = 0;
        this.maxAge = 600 + Math.random() * 200;
        this.alive = true;
        
        this.oscillator = null;
        this.gainNode = null;
        this.baseFreq = 0;

        this.startSound();
    }

    startSound() {
        if (!audioCtx) return;

        this.oscillator = audioCtx.createOscillator();
        this.gainNode = audioCtx.createGain();
        const panner = audioCtx.createStereoPanner();

        // Base frequency related to X position (low on left, high on right)
        // Using a pentatonic scale-ish approach or just harmonic series
        const fundamental = 110; // A2
        const harmonic = Math.floor(1 + (this.x / width) * 8);
        this.baseFreq = fundamental * harmonic + (Math.random() * 10 - 5);
        
        this.oscillator.type = 'sine';
        this.oscillator.frequency.value = this.baseFreq;

        const pan = (this.x / width) * 2 - 1;
        panner.pan.value = pan;

        this.gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
        this.gainNode.gain.linearRampToValueAtTime(0.1, audioCtx.currentTime + 1.0);

        this.oscillator.connect(panner);
        panner.connect(this.gainNode);
        this.gainNode.connect(masterGain);
        this.oscillator.start();
    }

    modulateSound(amount) {
        if (this.oscillator && this.alive) {
            // FM synthesis effect: slight wobble based on growth
            const time = audioCtx.currentTime;
            this.oscillator.frequency.cancelScheduledValues(time);
            this.oscillator.frequency.setTargetAtTime(this.baseFreq + amount * 50, time, 0.1);
            // Return to base freq
            this.oscillator.frequency.setTargetAtTime(this.baseFreq, time + 0.2, 0.5);
        }
    }

    stopSound() {
        if (this.gainNode) {
            const time = audioCtx.currentTime;
            this.gainNode.gain.cancelScheduledValues(time);
            this.gainNode.gain.setTargetAtTime(0, time, 1.0);
            setTimeout(() => {
                if (this.oscillator) {
                    this.oscillator.stop();
                    this.oscillator.disconnect();
                }
            }, 1500);
        }
    }

    update() {
        this.age++;
        if (this.age > this.maxAge) {
            this.alive = false;
            this.stopSound();
        }
        
        if (this.alive) {
            this.root.update();
        }
    }

    draw(ctx) {
        let alpha = 1;
        if (this.age > this.maxAge - 100) {
            alpha = (this.maxAge - this.age) / 100;
        } else if (this.age < 50) {
            alpha = this.age / 50;
        }

        ctx.save();
        ctx.globalAlpha = alpha;
        
        // Pulse color
        const pulse = Math.sin(this.age * 0.05) * 10;
        const color = `hsl(${this.hue}, ${70 + pulse}%, ${50 + pulse}%)`;
        ctx.strokeStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 15;
        
        this.root.draw(ctx);
        ctx.restore();
    }
}

// Interaction
canvas.addEventListener('mousedown', (e) => {
    initAudio();
    plants.push(new Plant(e.clientX, e.clientY));
});

// Touch support
canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    initAudio();
    for (let i = 0; i < e.touches.length; i++) {
        plants.push(new Plant(e.touches[i].clientX, e.touches[i].clientY));
    }
}, { passive: false });

document.getElementById('clear-btn').addEventListener('click', () => {
    plants.forEach(p => p.stopSound());
    plants = [];
});

function animate() {
    // Fade trail
    ctx.fillStyle = 'rgba(5, 5, 5, 0.15)';
    ctx.fillRect(0, 0, width, height);

    for (let i = plants.length - 1; i >= 0; i--) {
        const p = plants[i];
        p.update();
        p.draw(ctx);
        if (!p.alive && p.age > p.maxAge + 100) {
            plants.splice(i, 1);
        }
    }
    requestAnimationFrame(animate);
}

animate();
