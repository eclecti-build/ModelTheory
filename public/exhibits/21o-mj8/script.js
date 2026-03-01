// Check for Web Audio API support
const AudioContext = window.AudioContext || window.webkitAudioContext;
let audioCtx;
let masterGain;
let noiseNode;
let filterNode;

let width, height;
let mouseX = 0;
let mouseY = 0;
let isPlaying = false;

// SVG elements
const svg = document.getElementById('wind-svg');
const linesGroup = document.getElementById('wind-lines');
const turbulence = document.querySelector('feTurbulence');

// Parameters
let windSpeed = 0.005;
let time = 0;
let lines = []; // Store line data

// Initialize
function init() {
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('click', toggleAudio);
    requestAnimationFrame(animate);
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    // Recreate lines
    linesGroup.innerHTML = '';
    createLines();
}

function createLines() {
    lines = [];
    const numLines = 60;
    const spacing = height / numLines;
    
    for (let i = 0; i < numLines; i++) {
        const lineElem = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        const baseY = i * spacing + spacing / 2;
        
        // Random properties
        const amplitude = 5 + Math.random() * 15;
        const frequency = 0.01 + Math.random() * 0.02;
        const speed = 0.02 + Math.random() * 0.05;
        const phase = Math.random() * Math.PI * 2;
        
        const lineData = {
            elem: lineElem,
            baseY: baseY,
            amplitude: amplitude,
            frequency: frequency,
            speed: speed,
            phase: phase,
            points: []
        };
        
        // Initial color
        const opacity = 0.2 + Math.random() * 0.5;
        lineElem.setAttribute('stroke', `rgba(100, 149, 237, ${opacity})`); // Cornflower blue ish
        lineElem.setAttribute('stroke-width', 1 + Math.random() * 2);
        lineElem.setAttribute('fill', 'none');
        
        linesGroup.appendChild(lineElem);
        lines.push(lineData);
    }
}

function onMouseMove(e) {
    mouseX = e.clientX;
    mouseY = e.clientY;
    
    // Normalize mouse position
    const nx = mouseX / width;
    
    // Wind speed increases towards the right
    windSpeed = 0.002 + nx * 0.02;
    
    if (audioCtx && isPlaying) {
        updateAudio(nx);
    }
}

function toggleAudio() {
    if (!audioCtx) {
        audioCtx = new AudioContext();
        setupAudio();
        isPlaying = true;
    } else {
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
            isPlaying = true;
        } else if (audioCtx.state === 'running') {
            audioCtx.suspend();
            isPlaying = false;
        }
    }
}

let lastOut = 0;

function setupAudio() {
    // Pink noise generator approximation
    const bufferSize = 2 * audioCtx.sampleRate;
    const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        let white = Math.random() * 2 - 1;
        output[i] = (lastOut + (0.02 * white)) / 1.02;
        lastOut = output[i];
        output[i] *= 3.5; 
    }
    
    noiseNode = audioCtx.createBufferSource();
    noiseNode.buffer = noiseBuffer;
    noiseNode.loop = true;
    
    filterNode = audioCtx.createBiquadFilter();
    filterNode.type = 'bandpass';
    filterNode.frequency.value = 400;
    filterNode.Q.value = 1.5; 
    
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.05;
    
    noiseNode.connect(filterNode);
    filterNode.connect(masterGain);
    masterGain.connect(audioCtx.destination);
    
    noiseNode.start();
}

function updateAudio(intensity) {
    // Map intensity (0-1) to filter frequency and gain
    const minFreq = 200;
    const maxFreq = 800;
    const freq = minFreq + (maxFreq - minFreq) * intensity; 
    
    filterNode.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.2);
    
    const vol = 0.02 + intensity * 0.1;
    masterGain.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.2);
    
    // Update filter Q based on mouse Y maybe?
    // filterNode.Q.value = ...
}

function animate() {
    time += windSpeed; // Global time increment
    
    // Update turbulence filter
    // Slight shift in baseFrequency creates a shimmering heat-haze effect
    const turbFreq = 0.01 + Math.sin(time * 0.5) * 0.001;
    turbulence.setAttribute('baseFrequency', `${turbFreq} 0.005`);
    
    // Update lines
    const segments = 20; // Number of segments per line
    const segmentWidth = width / segments;
    
    lines.forEach(line => {
        let d = `M 0 ${line.baseY}`;
        
        // Calculate points
        for (let i = 0; i <= segments; i++) {
            const x = i * segmentWidth;
            
            // Wave calculation
            // Combine global time, line speed, and spatial frequency
            const wave = Math.sin((x * line.frequency) + (time * line.speed * 50) + line.phase);
            const y = line.baseY + wave * line.amplitude;
            
            // Control point for smooth curve?
            // Simple L (Line) for now, SVG smoothing is better with C or S commands but simple lines with high segment count works for this style
            // Let's use Q (Quadratic Bezier) or just L with many points.
            // With 20 segments, L is visible. Let's try C? No, too complex math for now.
            // Let's just do many small L segments.
            d += ` L ${x} ${y}`;
        }
        
        line.elem.setAttribute('d', d);
    });
    
    requestAnimationFrame(animate);
}

init();
