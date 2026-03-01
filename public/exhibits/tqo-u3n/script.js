const svgNS = "http://www.w3.org/2000/svg";
const mainSvg = document.getElementById('main-svg');
const hint = document.querySelector('.hint');

let mouseX = window.innerWidth / 2;
let mouseY = window.innerHeight / 2;
let isAudioContextStarted = false;
let audioCtx;
const rootFreq = 220; // A3

// Audio Configuration
// A simple pentatonic scale
const pentatonicScale = [1.0, 1.125, 1.25, 1.5, 1.66]; // Ratios
const baseFreqs = [220, 440, 880]; 

function initAudio() {
    if (isAudioContextStarted) return;
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        isAudioContextStarted = true;
        hint.classList.add('fade-out');
    } catch(e) {
        console.warn("Web Audio API not supported");
    }
}

function playNote(freqMultiplier, duration = 0.5, volume = 0.1) {
    if (!isAudioContextStarted || !audioCtx) return;
    
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    // Simple synth sound
    osc.type = 'sine';
    // Randomly pick a base octave
    const base = baseFreqs[Math.floor(Math.random() * baseFreqs.length)];
    const freq = base * freqMultiplier;

    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    
    gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
    gainNode.gain.linearRampToValueAtTime(volume, audioCtx.currentTime + 0.05);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
}

// Mouse Tracking
document.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
});

// Click to Plant
document.addEventListener('mousedown', (e) => {
    initAudio();
    plantSeed(e.clientX, e.clientY);
});

// Initial Plant - auto start
setTimeout(() => {
    plantSeed(window.innerWidth / 2, window.innerHeight);
}, 500);


function plantSeed(x, y) {
    // Initial growth direction generally upwards but with variation
    // Angle: -PI/2 is straight up
    const startAngle = -Math.PI / 2 + (Math.random() - 0.5) * 0.5;
    growBranch(x, y, startAngle, 60, 10); // Start the recursive growth
    
    // Play a low root note
    playNote(1.0, 2.0, 0.2); 
}

function growBranch(x, y, angle, length, depth) {
    if (depth <= 0) {
        createFlower(x, y);
        return;
    }

    // Calculate Mouse Influence (Photo-tropism)
    // We want the branch to bend towards the mouse
    const dx = mouseX - x;
    const dy = mouseY - y;
    const dist = Math.sqrt(dx*dx + dy*dy);
    let targetAngle = Math.atan2(dy, dx);
    
    // Normalize angles to find shortest rotation
    let angleDiff = targetAngle - angle;
    while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
    while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;

    // The pull is stronger if the mouse is closer
    // But we dampen it so it's not erratic
    const influence = Math.min(0.2, 100 / (dist + 10)); 
    
    // New angle combines momentum (current angle), mouse pull, and randomness
    const finalAngle = angle + (angleDiff * influence) + (Math.random() - 0.5) * 0.3; 

    const x2 = x + Math.cos(finalAngle) * length;
    const y2 = y + Math.sin(finalAngle) * length;

    // Draw the branch segment as a Quadratic Bezier curve for smoothness
    const path = document.createElementNS(svgNS, 'path');
    
    // Control point adds some curve
    const cx = (x + x2) / 2 + (Math.random() - 0.5) * length * 0.3;
    const cy = (y + y2) / 2 + (Math.random() - 0.5) * length * 0.3;

    const d = `M${x},${y} Q${cx},${cy} ${x2},${y2}`;
    
    path.setAttribute('d', d);
    path.setAttribute('class', 'branch');
    path.style.strokeWidth = Math.max(1, depth * 0.8); // Thinner as it grows out
    
    // Color variation: darker at bottom, lighter at tips
    // hsl(30, 40%, 30%) -> hsl(90, 60%, 70%)
    const hue = 30 + (10 - depth) * 6; 
    const lightness = 30 + (10 - depth) * 4;
    path.style.stroke = `hsl(${hue}, 50%, ${lightness}%)`;

    mainSvg.appendChild(path);

    // Maybe add a leaf
    // Higher chance at tips (low depth)
    if (Math.random() > 0.5 && depth < 8) {
        // Leaf grows out from the *start* of this segment or the control point
        // Let's grow it from x2,y2 for visual continuity with next segment
        createLeaf(x2, y2, finalAngle + (Math.random() > 0.5 ? 1 : -1));
    }

    // Recursive calls
    // Growth speed
    const growthDelay = 50 + Math.random() * 100;
    
    setTimeout(() => {
        // Main continuation
        // Length shrinks slightly
        growBranch(x2, y2, finalAngle, length * 0.9, depth - 1);

        // Branching: Split into two?
        if (Math.random() > 0.6 && depth > 2) {
            const splitAngle = finalAngle + (Math.random() > 0.5 ? 0.8 : -0.8);
            growBranch(x2, y2, splitAngle, length * 0.7, depth - 2);
        }
    }, growthDelay);
}

function createLeaf(x, y, angle) {
    const leaf = document.createElementNS(svgNS, 'path');
    const size = 8 + Math.random() * 8;
    
    // A simple leaf shape drawn around 0,0
    // We use a path that looks like a leaf
    const d = `M0,0 Q${size},${-size/2} ${size*1.5},0 Q${size},${size/2} 0,0`;
    
    leaf.setAttribute('d', d);
    leaf.setAttribute('class', 'leaf');
    
    // Position and Rotate
    // We use a transform string for placement
    const rotation = angle * 180 / Math.PI;
    leaf.style.transform = `translate(${x}px, ${y}px) rotate(${rotation}deg)`;
    
    // Random green variance
    leaf.style.fill = `hsl(${90 + Math.random()*40}, 50%, 60%)`;

    // Interaction
    leaf.addEventListener('mouseover', () => {
        playNote(pentatonicScale[Math.floor(Math.random() * pentatonicScale.length)], 0.1);
        leaf.style.fill = `hsl(${40 + Math.random()*20}, 80%, 60%)`; // Autumn color
    });

    mainSvg.appendChild(leaf);
}

function createFlower(x, y) {
    const circle = document.createElementNS(svgNS, 'circle');
    circle.setAttribute('cx', 0);
    circle.setAttribute('cy', 0);
    const r = 4 + Math.random() * 6;
    circle.setAttribute('r', r);
    circle.setAttribute('class', 'flower');
    
    // Position using translate so we can scale from center 0,0
    circle.style.transform = `translate(${x}px, ${y}px) scale(0)`;
    
    const hue = Math.random() * 360;
    circle.style.fill = `hsl(${hue}, 80%, 70%)`;

    mainSvg.appendChild(circle);

    // Trigger bloom
    requestAnimationFrame(() => {
        // Need a slight delay to allow the initial state to render
        setTimeout(() => {
             circle.classList.add('bloomed');
             // For the bloomed class to work with our inline style, we need to be careful.
             // The inline style has `scale(0)`. The class has `scale(1)`.
             // Inline styles usually win. 
             // We should change the inline style to scale(1) via JS to animate it, 
             // or rely on CSS `!important` or just remove the inline scale.
             // Let's just update the inline transform.
             circle.style.transform = `translate(${x}px, ${y}px) scale(1)`;
             
             playNote(pentatonicScale[Math.floor(Math.random() * pentatonicScale.length)] * 2, 0.5); 
        }, 50);
    });
}
