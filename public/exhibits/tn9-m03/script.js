// Audio setup
let audioCtx;

function initAudio() {
    if (!audioCtx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function playTone(freq, duration, type = 'sine') {
    if (!audioCtx) return;
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    osc.type = type;
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.start();
    
    // Envelope
    gain.gain.setValueAtTime(0, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(0.05, audioCtx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    
    osc.stop(audioCtx.currentTime + duration);
}

// Random utility
function rand(min, max) {
    return Math.random() * (max - min) + min;
}

// SVG setup
const garden = document.getElementById('garden');
const instructions = document.getElementById('instructions');

// Plant generation
function createPlant(x, y) {
    initAudio();
    if (instructions) instructions.style.opacity = 0;
    
    // Main group for the plant
    const plantGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");
    plantGroup.setAttribute('transform', `translate(${x}, ${y})`);
    
    // Plant properties
    const height = rand(150, 400);
    const curve = rand(-80, 80);
    const hue = rand(80, 150); // Greens
    
    // 1. Stem
    const stemPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
    // Quadratic bezier: Start at 0,0 (bottom), control point, end point (top)
    const pathD = `M0,0 Q${curve},${-height/2} ${curve/2},${-height}`;
    stemPath.setAttribute('d', pathD);
    stemPath.setAttribute('fill', 'none');
    stemPath.setAttribute('stroke', `hsl(${hue}, 40%, 35%)`);
    stemPath.setAttribute('stroke-width', rand(2, 5));
    stemPath.setAttribute('stroke-linecap', 'round');
    
    // Animate stem drawing
    const length = Math.ceil(Math.sqrt(height*height + curve*curve) * 1.2); // Approx length
    stemPath.style.strokeDasharray = length;
    stemPath.style.strokeDashoffset = length;
    stemPath.style.transition = 'stroke-dashoffset 2s ease-out';
    
    plantGroup.appendChild(stemPath);
    
    // 2. Leaves
    const numLeaves = Math.floor(rand(3, 8));
    const leaves = [];
    
    for (let i = 0; i < numLeaves; i++) {
        const leafGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");
        
        // Position along the stem roughly
        const t = rand(0.2, 0.9); // 0 to 1 along stem
        // Simple approximation for quadratic bezier point
        const mt = 1-t;
        // B(t) = (1-t)^2 P0 + 2(1-t)t P1 + t^2 P2
        // P0=(0,0), P1=(curve, -height/2), P2=(curve/2, -height)
        
        // x(t)
        const lx = (mt*mt)*0 + 2*mt*t*curve + (t*t)*(curve/2);
        // y(t)
        const ly = (mt*mt)*0 + 2*mt*t*(-height/2) + (t*t)*(-height);
        
        const rotation = rand(-60, 60);
        leafGroup.setAttribute('transform', `translate(${lx}, ${ly}) rotate(${rotation})`);
        
        const leafShape = document.createElementNS("http://www.w3.org/2000/svg", "ellipse");
        leafShape.setAttribute('cx', 0);
        leafShape.setAttribute('cy', 0);
        leafShape.setAttribute('rx', rand(8, 20));
        leafShape.setAttribute('ry', rand(4, 10));
        leafShape.setAttribute('fill', `hsl(${hue + rand(-10, 20)}, ${rand(40, 60)}%, ${rand(40, 60)}%)`);
        leafShape.style.transform = 'scale(0)';
        leafShape.style.transition = 'transform 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
        leafShape.style.transformBox = 'fill-box';
        leafShape.style.transformOrigin = 'center';

        leafGroup.appendChild(leafShape);
        plantGroup.appendChild(leafGroup);
        leaves.push({ group: leafGroup, shape: leafShape, delay: t * 1500 }); 
    }
    
    // 3. Flower (optional)
    let flower = null;
    if (Math.random() > 0.2) {
        const flowerGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");
        flowerGroup.setAttribute('transform', `translate(${curve/2}, ${-height})`); // At top of stem
        
        const flowerShape = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        flowerShape.setAttribute('r', rand(6, 15));
        flowerShape.setAttribute('fill', `hsl(${rand(0, 360)}, 70%, 75%)`);
        flowerShape.style.transform = 'scale(0)';
        flowerShape.style.transition = 'transform 0.8s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
        flowerShape.style.transformBox = 'fill-box';
        flowerShape.style.transformOrigin = 'center';
        
        flowerGroup.appendChild(flowerShape);
        plantGroup.appendChild(flowerGroup);
        flower = { group: flowerGroup, shape: flowerShape };
    }
    
    garden.appendChild(plantGroup);
    
    // Force reflow to ensure initial state is rendered
    stemPath.getBoundingClientRect();
    
    // Trigger animations
    requestAnimationFrame(() => {
        // Grow stem
        stemPath.style.strokeDashoffset = '0';
        
        // Base tone for this plant
        const baseFreq = 400 - (height / 2); 
        playTone(baseFreq, 2, 'triangle');
        
        // Grow leaves
        leaves.forEach((l, i) => {
            setTimeout(() => {
                l.shape.style.transform = 'scale(1)';
                playTone(baseFreq + (i * 50) + 100, 0.3, 'sine');
            }, 300 + l.delay);
        });
        
        // Grow flower
        if (flower) {
            setTimeout(() => {
                flower.shape.style.transform = 'scale(1)';
                playTone(baseFreq * 2, 1.5, 'sine');
            }, 1800);
        }
    });
}

// Interaction
document.addEventListener('mousedown', (e) => {
    createPlant(e.clientX, e.clientY);
});

document.addEventListener('touchstart', (e) => {
    e.preventDefault(); // Prevent scrolling
    const touch = e.touches[0];
    createPlant(touch.clientX, touch.clientY);
}, { passive: false });
