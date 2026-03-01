import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';

// Setup
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf5f7fa);
scene.fog = new THREE.Fog(0xf5f7fa, 10, 60);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 30;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// Particles
const geometry = new THREE.BufferGeometry();
const count = 8000;
const positions = new Float32Array(count * 3);
const colors = new Float32Array(count * 3);
const originalPositions = new Float32Array(count * 3);
const phases = new Float32Array(count);

const colorPalette = [
    new THREE.Color(0x74b9ff), // Light Blue
    new THREE.Color(0x55efc4), // Mint
    new THREE.Color(0xa29bfe), // Lavender
    new THREE.Color(0xff7675)  // Pink
];

for (let i = 0; i < count; i++) {
    const spread = 40;
    const x = (Math.random() - 0.5) * spread;
    const y = (Math.random() - 0.5) * spread;
    const z = (Math.random() - 0.5) * spread;
    
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    originalPositions[i * 3] = x;
    originalPositions[i * 3 + 1] = y;
    originalPositions[i * 3 + 2] = z;

    phases[i] = Math.random() * Math.PI * 2;

    const color = colorPalette[Math.floor(Math.random() * colorPalette.length)];
    // Add some variation
    color.offsetHSL(0, 0, (Math.random() - 0.5) * 0.1);
    
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
}

geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

const material = new THREE.PointsMaterial({
    size: 0.15,
    vertexColors: true,
    transparent: true,
    opacity: 0.8,
    blending: THREE.MultiplyBlending // Interesting effect on light bg
});

// Switch to NormalBlending if Multiply is too dark/weird
material.blending = THREE.NormalBlending;

const particles = new THREE.Points(geometry, material);
scene.add(particles);

// Interaction
const mouse = new THREE.Vector2();
const target = new THREE.Vector2();
const windowHalfX = window.innerWidth / 2;
const windowHalfY = window.innerHeight / 2;

document.addEventListener('mousemove', (event) => {
    mouse.x = (event.clientX - windowHalfX) * 0.05;
    mouse.y = (event.clientY - windowHalfY) * 0.05;
});

// Audio
let audioCtx;
let isAudioInit = false;
let oscillators = [];

function initAudio() {
    if (isAudioInit) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    
    // Create a chord
    const freqs = [261.63, 329.63, 392.00, 523.25]; // C Major 7 ish
    const masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(0.02, audioCtx.currentTime);
    masterGain.connect(audioCtx.destination);

    freqs.forEach((f, i) => {
        const osc = audioCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, audioCtx.currentTime);
        
        const gain = audioCtx.createGain();
        gain.gain.setValueAtTime(0.5, audioCtx.currentTime);
        
        // Slight pan for each
        const panner = audioCtx.createStereoPanner();
        panner.pan.value = (i / freqs.length) * 2 - 1;

        osc.connect(gain);
        gain.connect(panner);
        panner.connect(masterGain);
        
        osc.start();
        oscillators.push({ osc, gain, baseFreq: f });
    });
    
    isAudioInit = true;
    const overlay = document.getElementById('overlay');
    if (overlay) overlay.textContent = 'Audio enabled';
}

document.addEventListener('click', initAudio);

// Animation
let time = 0;

function animate() {
    requestAnimationFrame(animate);

    time += 0.003;

    target.x = mouse.x * 0.1;
    target.y = mouse.y * 0.1;

    // Gentle camera movement
    camera.position.x += (target.x - camera.position.x) * 0.02;
    camera.position.y += (-target.y - camera.position.y) * 0.02;
    camera.lookAt(scene.position);

    // Particle movement
    const positions = particles.geometry.attributes.position.array;
    
    for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        
        const ox = originalPositions[i3];
        const oy = originalPositions[i3 + 1];
        const oz = originalPositions[i3 + 2];
        const phase = phases[i];

        // Complex wave motion
        // We create a field where particles orbit their original position
        const radius = 2 + Math.sin(time * 2 + phase) * 1;
        
        positions[i3] = ox + Math.cos(time + oy * 0.1) * radius;
        positions[i3 + 1] = oy + Math.sin(time + ox * 0.1) * radius;
        positions[i3 + 2] = oz + Math.sin(time + oz * 0.1) * radius;
    }
    
    particles.geometry.attributes.position.needsUpdate = true;
    
    // Slowly rotate the whole cloud
    particles.rotation.y = time * 0.1;
    particles.rotation.z = time * 0.05;

    // Modulate audio based on mouse/time if active
    if (isAudioInit) {
        oscillators.forEach((o, i) => {
            // Subtle frequency drift
            o.osc.frequency.setTargetAtTime(
                o.baseFreq + Math.sin(time * 2 + i) * 2, 
                audioCtx.currentTime, 
                0.1
            );
        });
    }

    renderer.render(scene, camera);
}

animate();

// Resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});
