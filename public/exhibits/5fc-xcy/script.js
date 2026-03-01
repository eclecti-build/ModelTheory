// Web Audio setup
let audioCtx;
let masterGain;
let started = false;

function initAudio() {
    if (started) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(0.5, audioCtx.currentTime);
    masterGain.connect(audioCtx.destination);
    started = true;
    
    // Hide instruction
    document.getElementById('instruction').classList.add('faded');
    
    // Start ambient hum
    playAmbience();
}

function playAmbience() {
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 55; // Low A
    const gain = audioCtx.createGain();
    gain.gain.value = 0.05;
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start();
}

// Sound generation
function playNote(x, y) {
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    
    const now = audioCtx.currentTime;
    
    // Pentatonic scale frequencies (C major pentatonic: C, D, E, G, A)
    // C4 = 261.63
    const baseFreqs = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25];
    const octave = Math.floor((x / window.innerWidth) * 3); // 0, 1, 2
    const noteIndex = Math.floor((y / window.innerHeight) * baseFreqs.length);
    // Invert Y mapping so top is higher pitch? Actually standard music visualization often maps Y to pitch.
    // Let's map X to pitch and Y to volume/filter.
    
    const scaleIndex = Math.floor((x / window.innerWidth) * (baseFreqs.length * 2));
    const freq = baseFreqs[scaleIndex % baseFreqs.length] * Math.pow(2, Math.floor(scaleIndex / baseFreqs.length));
    
    // Oscillator 1 (Sine)
    const osc1 = audioCtx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    
    // Oscillator 2 (Triangle, detuned slightly)
    const osc2 = audioCtx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 1.01, now); // Detune
    
    // Envelope
    const gainNode = audioCtx.createGain();
    const velocity = 0.1 + (1 - (y / window.innerHeight)) * 0.2; 
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(velocity, now + 0.05); // Attack
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 3.0); // Decay
    
    // Filter
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(800 + (1 - (y / window.innerHeight)) * 2000, now);
    
    // Connect graph
    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(masterGain);
    
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 3.1);
    osc2.stop(now + 3.1);
}

// SVG Plant Generation
function createPlant(x, y) {
    const garden = document.getElementById('garden');
    
    // Limit number of plants for performance
    if (garden.children.length > 50) {
        garden.removeChild(garden.firstElementChild);
    }
    
    const svgNS = "http://www.w3.org/2000/svg";
    
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", "plant swaying");
    // Random delay for sway animation so they don't sync
    svg.style.setProperty('--delay', Math.random() * 5);
    
    // Size of the SVG canvas for this plant
    const width = 400; // Wider canvas
    const height = 500; // Taller canvas
    svg.setAttribute("width", width);
    svg.setAttribute("height", height);
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    
    // Position absolute on screen. Center horizontally on click.
    svg.style.left = (x - width/2) + "px";
    svg.style.top = (y - height) + "px"; // Plant grows upwards from click
    
    // Generate structure
    const group = document.createElementNS(svgNS, "g");
    svg.appendChild(group);
    
    // Random initial angle slight variation
    const startAngle = -90 + (Math.random() * 10 - 5);
    growBranch(group, width/2, height, startAngle, 80, 0);
    
    garden.appendChild(svg);
    
    // Play sound
    playNote(x, y);
    
    function growBranch(parentGroup, startX, startY, angle, length, depth) {
        if (depth > 5) return; // Recursion limit
        if (length < 10) return;

        const rad = angle * (Math.PI / 180);
        const endX = startX + Math.cos(rad) * length;
        const endY = startY + Math.sin(rad) * length;
        
        const path = document.createElementNS(svgNS, "path");
        // Quadratic bezier curve for organic feel
        const midX = (startX + endX) / 2;
        const midY = (startY + endY) / 2;
        const offset = (Math.random() - 0.5) * length * 0.2;
        const cx = midX + offset; // Simple jitter
        const cy = midY + offset;
        path.setAttribute("d", `M ${startX} ${startY} Q ${cx} ${cy} ${endX} ${endY}`);
        
        path.setAttribute("class", "stem");
        
        // Color variation based on depth
        const hue = 80 + Math.random() * 40; // Greens to yellow-greens
        const lightness = 30 + depth * 8;
        path.setAttribute("stroke", `hsl(${hue}, 40%, ${lightness}%)`);
        path.setAttribute("stroke-width", Math.max(0.5, (6 - depth) * 0.8));
        path.setAttribute("fill", "none");
        
        // Animate stroke
        const lengthApprox = length * 1.5; 
        path.style.strokeDasharray = lengthApprox;
        path.style.strokeDashoffset = lengthApprox;
        path.style.transition = `stroke-dashoffset ${0.5 + depth*0.1}s ease-out ${depth*0.1}s`;
        
        // Trigger reflow to apply transition
        // Use requestAnimationFrame for cleaner timing
        requestAnimationFrame(() => {
            path.style.strokeDashoffset = 0;
        });
        
        parentGroup.appendChild(path);
        
        // Branch out
        // Fewer branches at top to avoid clutter
        const numBranches = (depth > 3) ? 2 : (2 + Math.floor(Math.random() * 2));
        
        for (let i = 0; i < numBranches; i++) {
            // Spread angles
            const spread = 40 + Math.random() * 40;
            const deviation = (Math.random() - 0.5) * spread;
            const newAngle = angle + deviation;
            
            // Shorter branches as we go up
            const newLength = length * (0.7 + Math.random() * 0.1);
            
            growBranch(parentGroup, endX, endY, newAngle, newLength, depth + 1);
        }
    }
}


// Interaction
document.addEventListener('mousedown', (e) => {
    initAudio();
    createPlant(e.clientX, e.clientY);
});

document.addEventListener('touchstart', (e) => {
    initAudio();
    // Support multitouch planting
    for (let i = 0; i < e.touches.length; i++) {
        createPlant(e.touches[i].clientX, e.touches[i].clientY);
    }
});

// Light source tracking optimization
let rafId = null;

document.addEventListener('mousemove', (e) => {
    if (rafId) return;
    
    const x = e.clientX;
    const y = e.clientY;
    
    rafId = requestAnimationFrame(() => {
        // Calculate shadow offset based on light position (mouse) relative to center
        const centerX = window.innerWidth / 2;
        const centerY = window.innerHeight / 2;
        
        const dx = (x - centerX) / centerX; // -1 to 1
        const dy = (y - centerY) / centerY; // -1 to 1
        
        // Move shadow opposite to light
        const shadowX = dx * -15;
        const shadowY = dy * -10 + 10; 
        const blur = 2 + Math.abs(dx) * 4;
        
        const root = document.documentElement;
        root.style.setProperty('--shadow-x', `${shadowX}px`);
        root.style.setProperty('--shadow-y', `${shadowY}px`);
        root.style.setProperty('--shadow-blur', `${blur}px`);
        root.style.setProperty('--shadow-color', `rgba(189, 185, 175, ${0.3 + Math.abs(dy)*0.2})`);
        
        rafId = null;
    });
});
