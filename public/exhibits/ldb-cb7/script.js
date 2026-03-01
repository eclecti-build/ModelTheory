const container = document.getElementById('container');
const scene = document.querySelector('.scene');
const prismGroup = document.querySelector('.prism-group');
const instruction = document.getElementById('instruction');

const shapes = [];

function createCube(size, speed) {
    const shape = document.createElement('div');
    shape.className = 'shape';
    shape.style.width = size + 'px';
    shape.style.height = size + 'px';
    shape.style.left = `calc(50% - ${size/2}px)`;
    shape.style.top = `calc(50% - ${size/2}px)`;
    
    // Random rotation axis
    shape.dataset.rx = (Math.random() - 0.5) * 2;
    shape.dataset.ry = (Math.random() - 0.5) * 2;
    shape.dataset.rz = (Math.random() - 0.5) * 2;
    shape.dataset.speed = speed;
    
    // 6 faces
    for (let i = 0; i < 6; i++) {
        const face = document.createElement('div');
        face.className = 'face';
        
        let transform = '';
        const half = size / 2;
        
        // Face orientations
        switch(i) {
            case 0: transform = `rotateY(0deg) translateZ(${half}px)`; break;
            case 1: transform = `rotateY(180deg) translateZ(${half}px)`; break;
            case 2: transform = `rotateY(90deg) translateZ(${half}px)`; break;
            case 3: transform = `rotateY(-90deg) translateZ(${half}px)`; break;
            case 4: transform = `rotateX(90deg) translateZ(${half}px)`; break;
            case 5: transform = `rotateX(-90deg) translateZ(${half}px)`; break;
        }
        face.style.transform = transform;
        shape.appendChild(face);
    }
    
    prismGroup.appendChild(shape);
    shapes.push(shape);
}

// Create 3 concentric cubes
createCube(100, 0.8);
createCube(160, 0.5);
createCube(220, 0.3);

// Animation Loop
let frame = 0;
let mouseX = 0.5;
let mouseY = 0.5;
let targetRotX = 0;
let targetRotY = 0;
let currentRotX = 0;
let currentRotY = 0;

function animate() {
    frame++;
    
    // Smooth scene rotation
    if (isPlaying) {
        // Map mouse position to rotation angles
        targetRotY = (mouseX - 0.5) * 180; // -90 to 90
        targetRotX = -(mouseY - 0.5) * 180; // -90 to 90
        
        // Lerp
        currentRotX += (targetRotX - currentRotX) * 0.05;
        currentRotY += (targetRotY - currentRotY) * 0.05;
        
        scene.style.transform = `rotateX(${currentRotX}deg) rotateY(${currentRotY}deg)`;
    } else {
        // Idle rotation
        currentRotY += 0.2;
        scene.style.transform = `rotateX(${currentRotX}deg) rotateY(${currentRotY}deg)`;
    }

    // Rotate individual cubes
    shapes.forEach((shape) => {
        const speed = parseFloat(shape.dataset.speed);
        const rx = parseFloat(shape.dataset.rx);
        const ry = parseFloat(shape.dataset.ry);
        const rz = parseFloat(shape.dataset.rz);
        
        const angle = frame * speed;
        shape.style.transform = `rotate3d(${rx}, ${ry}, ${rz}, ${angle}deg)`;
    });
    
    requestAnimationFrame(animate);
}

animate();

// Audio Context
let audioCtx;
let osc1, osc2, filter, gainNode;
let isPlaying = false;

function initAudio() {
    if (isPlaying) return;
    
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    
    osc1 = audioCtx.createOscillator();
    osc2 = audioCtx.createOscillator();
    filter = audioCtx.createBiquadFilter();
    gainNode = audioCtx.createGain();
    
    osc1.type = 'sine';
    osc2.type = 'triangle';
    
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    
    // Connect graph
    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    // Initial values
    osc1.frequency.value = 220;
    osc2.frequency.value = 222;
    gainNode.gain.value = 0.15;
    
    osc1.start();
    osc2.start();
    
    isPlaying = true;
    instruction.style.opacity = 0;
    
    // Stop the CSS animation on scene so JS can take over smoothly
    scene.style.animation = 'none';
}

document.addEventListener('click', initAudio);

document.addEventListener('mousemove', (e) => {
    mouseX = e.clientX / window.innerWidth;
    mouseY = e.clientY / window.innerHeight;
    
    if (isPlaying && audioCtx) {
        // Audio modulation
        const freq = 100 + (mouseX * 400); // 100-500Hz
        const filterFreq = 200 + (mouseY * 1000); // 200-1200Hz
        
        osc1.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.1);
        osc2.frequency.setTargetAtTime(freq * 1.01, audioCtx.currentTime, 0.1); // Detune
        filter.frequency.setTargetAtTime(filterFreq, audioCtx.currentTime, 0.1);
    }
});
