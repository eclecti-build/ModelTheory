// Audio setup
let audioCtx;
let masterGain;
let convolver;

function initAudio() {
    if (audioCtx) return;
    
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.3;
    masterGain.connect(audioCtx.destination);

    // Create a simple reverb using a generated impulse response
    convolver = audioCtx.createConvolver();
    const rate = audioCtx.sampleRate;
    const length = rate * 2.5; // 2.5 seconds reverb
    const decay = 2.0;
    const impulse = audioCtx.createBuffer(2, length, rate);
    const impulseL = impulse.getChannelData(0);
    const impulseR = impulse.getChannelData(1);

    for (let i = 0; i < length; i++) {
        const n = length - i;
        impulseL[i] = (Math.random() * 2 - 1) * Math.pow(n / length, decay);
        impulseR[i] = (Math.random() * 2 - 1) * Math.pow(n / length, decay);
    }
    
    convolver.buffer = impulse;
    convolver.connect(masterGain);
}

function playSound(x, y) {
    if (!audioCtx) initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    // Pitch based on Y position (higher at top)
    // Map 0-height to 880Hz-110Hz
    const freq = 880 - (y / window.innerHeight) * 770;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.5, audioCtx.currentTime + 1.5);

    // Filter based on X position (brighter on right)
    // Actually, let's use a filter for timbre
    // simple sine wave for purity
    osc.type = 'sine';

    // Envelope
    gain.gain.setValueAtTime(0, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(0.5, audioCtx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.5);

    osc.connect(gain);
    gain.connect(convolver); // Send to reverb
    gain.connect(masterGain); // And direct

    osc.start();
    osc.stop(audioCtx.currentTime + 2.0);
}


// Canvas setup
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const instructions = document.getElementById('instructions');

let width, height;
let ripples = [];

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
resize();

class Ripple {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.r = 0;
        this.maxR = Math.max(width, height) * 0.4;
        this.speed = 2 + Math.random() * 3;
        this.opacity = 1;
        this.color = `hsla(${Math.random() * 360}, 50%, 70%,`;
    }

    update() {
        this.r += this.speed;
        this.opacity = 1 - (this.r / this.maxR);
        return this.opacity > 0;
    }

    draw(ctx) {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
        ctx.strokeStyle = this.color + this.opacity + ')';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Echo circle
        if (this.r > 20) {
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.r - 20, 0, Math.PI * 2);
            ctx.strokeStyle = this.color + (this.opacity * 0.5) + ')';
            ctx.lineWidth = 1;
            ctx.stroke();
        }
    }
}

function animate() {
    // Ghosting effect
    ctx.fillStyle = 'rgba(10, 10, 10, 0.1)';
    ctx.fillRect(0, 0, width, height);

    for (let i = ripples.length - 1; i >= 0; i--) {
        const ripple = ripples[i];
        if (ripple.update()) {
            ripple.draw(ctx);
        } else {
            ripples.splice(i, 1);
        }
    }

    requestAnimationFrame(animate);
}

// Interaction
function handleInteraction(x, y) {
    if (instructions.style.opacity !== '0') {
        instructions.style.opacity = '0';
    }
    
    ripples.push(new Ripple(x, y));
    playSound(x, y);
}

window.addEventListener('mousedown', (e) => {
    handleInteraction(e.clientX, e.clientY);
});

window.addEventListener('touchstart', (e) => {
    e.preventDefault(); // Prevent mouse emulation
    for (let i = 0; i < e.touches.length; i++) {
        handleInteraction(e.touches[i].clientX, e.touches[i].clientY);
    }
}, { passive: false });


animate();
