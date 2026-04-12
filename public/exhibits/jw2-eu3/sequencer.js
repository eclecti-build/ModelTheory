const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let isPlaying = false;
let currentStep = 0;
let nextNoteTime = 0.0;
let lookahead = 25.0; // ms
let scheduleAheadTime = 0.1; // s
let tempo = 120;
let timerID;

// Instruments definition
const instruments = [
    { name: "KICK", type: "kick" },
    { name: "SNARE", type: "snare" },
    { name: "HI-HAT", type: "hihat" },
    { name: "SYNTH", type: "synth" }
];

const numSteps = 16;
const gridData = {};

// Setup UI
const sequencerDiv = document.querySelector('.sequencer');

instruments.forEach((inst, rowIndex) => {
    // Label
    const label = document.createElement('div');
    label.classList.add('row-label');
    label.innerText = inst.name;
    sequencerDiv.appendChild(label);

    gridData[inst.type] = Array(numSteps).fill(false);

    // Pre-fill some defaults
    if (inst.type === 'kick') [0, 4, 8, 12].forEach(i => gridData[inst.type][i] = true);
    if (inst.type === 'hihat') [2, 6, 10, 14].forEach(i => gridData[inst.type][i] = true);

    // Cells
    for (let colIndex = 0; colIndex < numSteps; colIndex++) {
        const cell = document.createElement('div');
        cell.classList.add('cell');
        cell.dataset.row = inst.type;
        cell.dataset.col = colIndex;
        if (gridData[inst.type][colIndex]) cell.classList.add('active');

        cell.addEventListener('click', () => {
            const isActive = !gridData[inst.type][colIndex];
            gridData[inst.type][colIndex] = isActive;
            cell.classList.toggle('active', isActive);
        });

        sequencerDiv.appendChild(cell);
    }
});

// UI Controls
document.getElementById('play-btn').addEventListener('click', () => {
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    if (!isPlaying) {
        isPlaying = true;
        currentStep = 0;
        nextNoteTime = audioCtx.currentTime + 0.05;
        scheduler();
    }
});

document.getElementById('stop-btn').addEventListener('click', () => {
    isPlaying = false;
    clearTimeout(timerID);
    clearPlayingVisuals();
});

const tempoInput = document.getElementById('tempo');
const tempoVal = document.getElementById('tempo-val');
tempoInput.addEventListener('input', (e) => {
    tempo = parseInt(e.target.value);
    tempoVal.innerText = tempo;
});

// Sound Generation
function createNoiseBuffer() {
    const bufferSize = audioCtx.sampleRate * 2;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const output = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
    }
    return buffer;
}
const noiseBuffer = createNoiseBuffer();

function playKick(time) {
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(0.01, time + 0.5);
    
    gainNode.gain.setValueAtTime(1, time);
    gainNode.gain.exponentialRampToValueAtTime(0.01, time + 0.5);
    
    osc.start(time);
    osc.stop(time + 0.5);
}

function playSnare(time) {
    const noise = audioCtx.createBufferSource();
    noise.buffer = noiseBuffer;
    
    const noiseFilter = audioCtx.createBiquadFilter();
    noiseFilter.type = 'highpass';
    noiseFilter.frequency.value = 1000;
    
    const noiseEnvelope = audioCtx.createGain();
    noiseEnvelope.gain.setValueAtTime(1, time);
    noiseEnvelope.gain.exponentialRampToValueAtTime(0.01, time + 0.2);
    
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseEnvelope);
    noiseEnvelope.connect(audioCtx.destination);
    
    const osc = audioCtx.createOscillator();
    osc.type = 'triangle';
    const oscEnvelope = audioCtx.createGain();
    
    osc.frequency.setValueAtTime(250, time);
    oscEnvelope.gain.setValueAtTime(0.5, time);
    oscEnvelope.gain.exponentialRampToValueAtTime(0.01, time + 0.1);
    
    osc.connect(oscEnvelope);
    oscEnvelope.connect(audioCtx.destination);
    
    noise.start(time);
    noise.stop(time + 0.2);
    osc.start(time);
    osc.stop(time + 0.2);
}

function playHihat(time) {
    const noise = audioCtx.createBufferSource();
    noise.buffer = noiseBuffer;
    
    const bandpass = audioCtx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 10000;
    
    const gainNode = audioCtx.createGain();
    gainNode.gain.setValueAtTime(0.5, time);
    gainNode.gain.exponentialRampToValueAtTime(0.01, time + 0.05);
    
    noise.connect(bandpass);
    bandpass.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    noise.start(time);
    noise.stop(time + 0.05);
}

function playSynth(time) {
    const osc = audioCtx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, time);
    
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(400, time);
    filter.frequency.exponentialRampToValueAtTime(2000, time + 0.1);
    filter.frequency.exponentialRampToValueAtTime(100, time + 0.3);
    
    const gainNode = audioCtx.createGain();
    gainNode.gain.setValueAtTime(0.3, time);
    gainNode.gain.exponentialRampToValueAtTime(0.01, time + 0.3);
    
    osc.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    osc.start(time);
    osc.stop(time + 0.3);
}

// Scheduling
function nextNote() {
    const secondsPerBeat = 60.0 / tempo;
    nextNoteTime += 0.25 * secondsPerBeat; // 16th note
    currentStep++;
    if (currentStep >= numSteps) {
        currentStep = 0;
    }
}

function scheduleNote(stepNumber, time) {
    // Schedule audio
    if (gridData['kick'][stepNumber]) playKick(time);
    if (gridData['snare'][stepNumber]) playSnare(time);
    if (gridData['hihat'][stepNumber]) playHihat(time);
    if (gridData['synth'][stepNumber]) playSynth(time);
    
    // Update visual queue
    // We use setTimeout to sync DOM updates with audio time
    const timeUntilNote = time - audioCtx.currentTime;
    setTimeout(() => {
        drawPlayhead(stepNumber);
    }, Math.max(0, timeUntilNote * 1000));
}

function scheduler() {
    while (nextNoteTime < audioCtx.currentTime + scheduleAheadTime) {
        scheduleNote(currentStep, nextNoteTime);
        nextNote();
    }
    timerID = setTimeout(scheduler, lookahead);
}

function drawPlayhead(stepNumber) {
    clearPlayingVisuals();
    const cells = document.querySelectorAll(`.cell[data-col="${stepNumber}"]`);
    cells.forEach(cell => cell.classList.add('playing'));
}

function clearPlayingVisuals() {
    document.querySelectorAll('.cell.playing').forEach(c => c.classList.remove('playing'));
}
