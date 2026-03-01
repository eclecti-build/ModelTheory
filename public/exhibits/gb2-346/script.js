const SVG_NS = "http://www.w3.org/2000/svg";
const container = document.getElementById("canvas-container");
const instructions = document.getElementById("instructions");
let audioCtx;
let masterGain;
let verb;
let delay;
let isAudioStarted = false;

// Scale: C major pentatonic
const notes = [
    261.63, 293.66, 329.63, 392.00, 440.00,
    523.25, 587.33, 659.25, 783.99, 880.00
];

const colors = [
    "#ffb7b2",
    "#ffdac1",
    "#e2f0cb",
    "#b5ead7",
    "#c7ceea"
];

function initAudio() {
    if (isAudioStarted) return;
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.3; // Lower master gain
        masterGain.connect(audioCtx.destination);

        // Simple reverb using convolution
        const bufferSize = audioCtx.sampleRate * 2; // 2 seconds
        const buffer = audioCtx.createBuffer(2, bufferSize, audioCtx.sampleRate);
        for (let channel = 0; channel < 2; channel++) {
            const nowBuff = buffer.getChannelData(channel);
            for (let i = 0; i < bufferSize; i++) {
                nowBuff[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 3);
            }
        }
        verb = audioCtx.createConvolver();
        verb.buffer = buffer;
        verb.connect(masterGain);

        // Delay
        delay = audioCtx.createDelay(0.5);
        delay.delayTime.value = 0.25;
        const delayFeedback = audioCtx.createGain();
        delayFeedback.gain.value = 0.4;
        delay.connect(delayFeedback);
        delayFeedback.connect(delay);
        delay.connect(masterGain);

        isAudioStarted = true;
        if (instructions) instructions.classList.add("hidden");
    } catch (e) {
        console.error("Audio init failed", e);
    }
}

function playNote(freq) {
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);

    // Envelope
    gain.gain.setValueAtTime(0, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(0.5, audioCtx.currentTime + 0.05); // Attack
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.8); // Decay

    osc.connect(gain);
    gain.connect(masterGain);
    gain.connect(verb);
    gain.connect(delay);

    osc.start();
    osc.stop(audioCtx.currentTime + 1);

    // Random detune for organic feel
    osc.detune.value = (Math.random() - 0.5) * 10;
}


// Hexagon Grid Logic
function createHexagon(x, y, r, i, j) {
    const hex = document.createElementNS(SVG_NS, "polygon");
    const points = [];
    for (let k = 0; k < 6; k++) {
        const angle = (Math.PI / 3) * k + (Math.PI / 6); // Pointy top
        const px = x + r * Math.cos(angle);
        const py = y + r * Math.sin(angle);
        points.push(`${px},${py}`);
    }
    hex.setAttribute("points", points.join(" "));
    hex.setAttribute("class", "hex");
    
    // Store original color for reset
    hex.dataset.baseFill = getComputedStyle(document.body).getPropertyValue("--hex-base").trim();

    hex.addEventListener("mouseenter", () => {
        // Visuals
        const color = colors[Math.floor(Math.random() * colors.length)];
        hex.style.fill = color;
        
        // Audio
        if (isAudioStarted) {
             const note = notes[Math.floor(Math.random() * notes.length)];
             playNote(note);
        }

        setTimeout(() => {
            hex.style.fill = ""; 
        }, 600 + Math.random() * 400);
    });

    // Touch support
    hex.addEventListener("touchstart", (e) => {
        e.preventDefault(); // Prevent scroll
        if (!isAudioStarted) initAudio();
        
        const color = colors[Math.floor(Math.random() * colors.length)];
        hex.style.fill = color;
        const note = notes[Math.floor(Math.random() * notes.length)];
        playNote(note);
         setTimeout(() => {
            hex.style.fill = "";
        }, 600);
    }, {passive: false});

    return hex;
}

function buildGrid() {
    container.innerHTML = "";
    const w = window.innerWidth;
    const h = window.innerHeight;
    
    const r = 30; // Radius
    const hDist = r * Math.sqrt(3); // Horizontal distance between centers
    const vDist = r * 1.5; // Vertical distance between centers

    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", "100%");
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("preserveAspectRatio", "xMidYMid slice");

    const cols = Math.ceil(w / hDist) + 1;
    const rows = Math.ceil(h / vDist) + 1;

    for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
            let x = i * hDist;
            const y = j * vDist;
            
            // Offset every other row
            if (j % 2 === 1) {
                x += hDist / 2;
            }
            
            const hex = createHexagon(x, y, r - 2, i, j); // r-2 for spacing
            svg.appendChild(hex);
        }
    }
    container.appendChild(svg);
}

// Start audio on first interaction
document.body.addEventListener("click", () => {
    if (!isAudioStarted) initAudio();
});

document.body.addEventListener("touchstart", () => {
     if (!isAudioStarted) initAudio();
}, {passive: false});


window.addEventListener("resize", () => {
    // Debounce resize
    clearTimeout(window.resizeTimer);
    window.resizeTimer = setTimeout(buildGrid, 200);
});

// Initial build
buildGrid();
