const CONFIG = {
    baseNote: 48, // C3
    scale: [0, 2, 4, 7, 9], // Major Pentatonic
    octaves: 3,
    attack: 0.05,
    release: 1.2,
    maxGain: 0.15
};

let audioCtx;
let isAudioEnabled = false;
let masterGain;
let delayNode;
let feedbackNode;

function initAudio() {
    if (isAudioEnabled) return;
    
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    isAudioEnabled = true;
    
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

    // Master Gain
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.8;
    masterGain.connect(audioCtx.destination);

    // Delay Effect (The "Echo")
    delayNode = audioCtx.createDelay();
    delayNode.delayTime.value = 0.35;
    
    feedbackNode = audioCtx.createGain();
    feedbackNode.gain.value = 0.4;
    
    // Feedback Loop
    delayNode.connect(feedbackNode);
    feedbackNode.connect(delayNode);
    
    // Connect Delay to Master
    delayNode.connect(masterGain);

    const instructions = document.querySelector('.instructions');
    if (instructions) {
        instructions.style.opacity = '0';
        setTimeout(() => instructions.remove(), 1000);
    }
}

function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
}

function getNote(colIndex, totalCols) {
    const scaleLength = CONFIG.scale.length;
    const totalNotes = scaleLength * CONFIG.octaves;
    
    const noteIndex = Math.floor((colIndex / totalCols) * totalNotes);
    const octaveOffset = Math.floor(noteIndex / scaleLength);
    const interval = CONFIG.scale[noteIndex % scaleLength];
    
    const midi = CONFIG.baseNote + (octaveOffset * 12) + interval;
    return midiToFreq(midi);
}

function playTone(freq, velocity) {
    if (!isAudioEnabled || !audioCtx) return;

    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    
    // Envelope
    gainNode.gain.setValueAtTime(0, t);
    gainNode.gain.linearRampToValueAtTime(velocity * CONFIG.maxGain, t + CONFIG.attack);
    gainNode.gain.exponentialRampToValueAtTime(0.001, t + CONFIG.attack + CONFIG.release);
    
    osc.connect(gainNode);
    
    // Connect to Master and Delay
    gainNode.connect(masterGain);
    gainNode.connect(delayNode);
    
    osc.start(t);
    osc.stop(t + CONFIG.attack + CONFIG.release + 0.1);
}

let gridDims = { cols: 1, rows: 1 };

function createGrid() {
    const container = document.getElementById('grid-container');
    if (!container) return;
    
    container.innerHTML = '';
    
    const cellSize = 60; 
    const gap = 15;
    
    const cols = Math.max(1, Math.floor(window.innerWidth / (cellSize + gap)));
    const rows = Math.max(1, Math.floor(window.innerHeight / (cellSize + gap)));
    
    gridDims = { cols, rows };

    container.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    container.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const cell = document.createElement('div');
            cell.className = 'cell';
            
            const hue = 200 + (c / cols) * 60 + Math.random() * 20; 
            const lightness = 80 + (r / rows) * 10;
            
            cell.style.backgroundColor = `hsla(${hue}, 70%, ${lightness}%, 0.4)`;
            cell.dataset.c = c;
            cell.dataset.r = r;
            
            container.appendChild(cell);
        }
    }
}

function handleInteraction(e) {
    e.preventDefault(); 
    
    if (!isAudioEnabled) initAudio();
    
    let target = e.target;
    
    if (e.touches) {
        const touch = e.touches[0];
        target = document.elementFromPoint(touch.clientX, touch.clientY);
    }
    
    if (target && target.classList.contains('cell') && !target.classList.contains('active')) {
        target.classList.add('active');
        setTimeout(() => target.classList.remove('active'), 500);
        
        const c = parseInt(target.dataset.c);
        const r = parseInt(target.dataset.r);
        
        if (!isNaN(c) && !isNaN(r)) {
            const freq = getNote(c, gridDims.cols);
            const velocity = 1 - (r / gridDims.rows); 
            playTone(freq, Math.max(0.1, velocity));
        }
    }
}

window.addEventListener('resize', createGrid);

document.addEventListener('DOMContentLoaded', () => {
    createGrid();
    
    document.addEventListener('mousemove', handleInteraction);
    document.addEventListener('touchmove', handleInteraction, { passive: false });
    document.addEventListener('click', initAudio);
    document.addEventListener('touchstart', initAudio, { passive: false });
});
