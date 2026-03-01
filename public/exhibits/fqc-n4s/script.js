const svg = document.getElementById('canvas');
const instruction = document.getElementById('instruction');
let audioCtx;
const ripples = [];

// Palette: light, airy colors
const palette = [
    '#FF9AA2', '#FFB7B2', '#FFDAC1', '#E2F0CB', '#B5EAD7', '#C7CEEA'
];

function initAudio() {
    if (!audioCtx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function createOscillator(x, y) {
    if (!audioCtx) return;

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    // Map X to frequency (pentatonic scaleish)
    // C4, D4, E4, G4, A4, C5...
    const baseFreq = 261.63; // C4
    const width = window.innerWidth;
    const height = window.innerHeight;
    
    const ratio = x / width;
    const octave = Math.floor(ratio * 3); // 0, 1, 2
    const noteInOctave = Math.floor((ratio * 3 - octave) * 5); // 0-4
    
    const scale = [1, 9/8, 5/4, 3/2, 5/3]; // Major Pentatonic ratios
    const freq = baseFreq * Math.pow(2, octave) * scale[noteInOctave];

    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    osc.type = 'sine';

    // Map Y to panning (optional) or filter
    // Let's use stereo panner if available
    if (audioCtx.createStereoPanner) {
        const panner = audioCtx.createStereoPanner();
        const pan = (x / width) * 2 - 1; // -1 to 1
        panner.pan.setValueAtTime(pan, audioCtx.currentTime);
        osc.connect(panner);
        panner.connect(gainNode);
    } else {
        osc.connect(gainNode);
    }

    gainNode.connect(audioCtx.destination);
    
    // Envelope
    const now = audioCtx.currentTime;
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(0.3, now + 0.05);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 2);

    osc.start(now);
    osc.stop(now + 2.5);
}

function createRipple(x, y) {
    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    const color = palette[Math.floor(Math.random() * palette.length)];
    
    circle.setAttribute("cx", x);
    circle.setAttribute("cy", y);
    circle.setAttribute("r", "0");
    circle.setAttribute("stroke", color);
    circle.classList.add("ripple");
    
    svg.appendChild(circle);
    
    const ripple = {
        el: circle,
        r: 0,
        opacity: 1,
        maxR: Math.min(window.innerWidth, window.innerHeight) * 0.4,
        speed: 2 + Math.random() * 2
    };
    
    ripples.push(ripple);
}

function animate() {
    for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.r += r.speed;
        r.opacity -= 0.01;
        
        if (r.opacity <= 0) {
            svg.removeChild(r.el);
            ripples.splice(i, 1);
        } else {
            r.el.setAttribute("r", r.r);
            r.el.setAttribute("opacity", r.opacity);
            r.el.setAttribute("stroke-width", r.opacity * 4);
        }
    }
    requestAnimationFrame(animate);
}

function handleInteraction(e) {
    initAudio();
    
    // Hide instruction on first interaction
    if (instruction.style.opacity !== '0') {
        instruction.style.opacity = '0';
    }

    const x = e.clientX || e.touches[0].clientX;
    const y = e.clientY || e.touches[0].clientY;
    
    createRipple(x, y);
    createOscillator(x, y);
}

document.addEventListener('mousedown', handleInteraction);
document.addEventListener('touchstart', (e) => {
    e.preventDefault(); // Prevent mouse emulation
    handleInteraction(e);
}, { passive: false });

animate();
