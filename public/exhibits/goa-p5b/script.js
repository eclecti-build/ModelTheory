const ripples = [];
const svg = document.getElementById('canvas');
const instructions = document.getElementById('instructions');
let hueOffset = 0;
let audioCtx;

// Pentatonic Scale (C Major Pentatonic)
const scale = [
    261.63, // C4
    293.66, // D4
    329.63, // E4
    392.00, // G4
    440.00, // A4
    523.25, // C5
    587.33, // D5
    659.25, // E5
    783.99, // G5
    880.00  // A5
];

function initAudio() {
    if (!audioCtx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    instructions.style.opacity = '0';
}

function getNote(x) {
    const pct = x / window.innerWidth;
    const index = Math.floor(pct * scale.length);
    return scale[Math.min(index, scale.length - 1)];
}

function playSound(x, y) {
    if (!audioCtx) return;

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    // Frequency from pentatonic scale based on X
    const freq = getNote(x);
    
    // Slight random detune for organic feel
    const detune = (Math.random() - 0.5) * 10;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    osc.detune.setValueAtTime(detune, audioCtx.currentTime);

    // Stereo panning based on X
    const panner = audioCtx.createStereoPanner();
    const pan = (x / window.innerWidth) * 2 - 1; // -1 to 1
    panner.pan.setValueAtTime(pan, audioCtx.currentTime);

    // Envelope
    const now = audioCtx.currentTime;
    const attack = 0.02;
    const decay = 1.5;
    
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(0.2, now + attack);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + attack + decay);

    osc.connect(gainNode);
    gainNode.connect(panner);
    panner.connect(audioCtx.destination);

    osc.start(now);
    osc.stop(now + attack + decay);
}

function createRipple(x, y) {
    const ripple = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    
    // Warm, light colors
    // Cycling Hue with fixed Saturation/Lightness
    const hue = (hueOffset % 360);
    const color = `hsla(${hue}, 80%, 60%, 0.5)`;
    hueOffset += 25; // Jump to complementary/triadic colors roughly

    ripple.setAttribute("cx", x);
    ripple.setAttribute("cy", y);
    ripple.setAttribute("r", "0");
    ripple.setAttribute("fill", color);
    ripple.classList.add("ripple");
    
    svg.appendChild(ripple);
    
    // Max radius depends on screen size
    const maxR = Math.max(window.innerWidth, window.innerHeight);

    ripples.push({
        el: ripple,
        x: x,
        y: y,
        r: 0,
        maxR: maxR,
        opacity: 0.8,
        born: performance.now()
    });

    playSound(x, y);
}

function animate(now) {
    for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        
        // Non-linear expansion
        r.r += 3 + (r.r * 0.015); 
        
        // Fade out based on size
        if (r.r > r.maxR * 0.3) {
            r.opacity -= 0.008;
        }

        if (r.opacity <= 0) {
            if (r.el.parentNode) r.el.parentNode.removeChild(r.el);
            ripples.splice(i, 1);
        } else {
            r.el.setAttribute("r", r.r);
            r.el.style.opacity = r.opacity;
        }
    }
    requestAnimationFrame(animate);
}

function handlePointer(e) {
    e.preventDefault(); // Stop mouse emulation on touch
    initAudio();
    createRipple(e.clientX, e.clientY);
}

// Use pointer events for unified handling
document.addEventListener('pointerdown', handlePointer);

// Start loop
requestAnimationFrame(animate);
