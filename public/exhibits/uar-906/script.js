import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// Setup
const scene = new THREE.Scene();
const bgColor = new THREE.Color(0xf5f7fa);
scene.background = bgColor;
scene.fog = new THREE.Fog(0xf5f7fa, 10, 60);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 25;
camera.position.y = 5;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.enableZoom = true;
controls.minDistance = 5;
controls.maxDistance = 50;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.5;

// Lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
scene.add(ambientLight);

const pointLight1 = new THREE.PointLight(0xffaaee, 800);
pointLight1.position.set(15, 15, 15);
scene.add(pointLight1);

const pointLight2 = new THREE.PointLight(0xaaddff, 800);
pointLight2.position.set(-15, -15, -15);
scene.add(pointLight2);

// Particles (Instanced Mesh)
const particleCount = 2000;
const geometry = new THREE.IcosahedronGeometry(0.3, 0);
const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.1,
    roughness: 0.1,
    transmission: 0.4, // Glass-like
    thickness: 0.5,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
    side: THREE.DoubleSide
});

const mesh = new THREE.InstancedMesh(geometry, material, particleCount);
scene.add(mesh);

const dummy = new THREE.Object3D();
const positions = new Float32Array(particleCount * 3);
const velocities = new Float32Array(particleCount * 3);
const originalPositions = new Float32Array(particleCount * 3);
const scales = new Float32Array(particleCount);

// Initialize particles
for (let i = 0; i < particleCount; i++) {
    const x = (Math.random() - 0.5) * 40;
    const y = (Math.random() - 0.5) * 20;
    const z = (Math.random() - 0.5) * 40;

    dummy.position.set(x, y, z);
    dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    const scale = 0.5 + Math.random() * 1.5;
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();

    mesh.setMatrixAt(i, dummy.matrix);

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    originalPositions[i * 3] = x;
    originalPositions[i * 3 + 1] = y;
    originalPositions[i * 3 + 2] = z;

    velocities[i * 3] = 0;
    velocities[i * 3 + 1] = 0;
    velocities[i * 3 + 2] = 0;
    
    scales[i] = scale;
    
    // Assign subtle pastel color variations
    const color = new THREE.Color();
    // HSL: Hue random, Saturation low (pastel), Lightness high
    color.setHSL(Math.random(), 0.6, 0.85);
    mesh.setColorAt(i, color);
}

// Interaction State
const mouse = new THREE.Vector2(9999, 9999); // Start off-screen
const raycaster = new THREE.Raycaster();
const target = new THREE.Vector3();
let time = 0;

// Audio
let audioContext;
let masterGain;
let oscillators = [];
let isAudioInitialized = false;

function initAudio() {
    if (isAudioInitialized) return;
    
    // Update info text
    const info = document.getElementById('info');
    if (info) info.innerHTML = "Audio enabled • Drag to rotate";

    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioContext = new AudioContext();
    masterGain = audioContext.createGain();
    masterGain.gain.setValueAtTime(0.15, audioContext.currentTime);
    masterGain.connect(audioContext.destination);

    // Create a major 7th chord + 9th for dreamy feel
    // C4, E4, G4, B4, D5
    const freqs = [261.63, 329.63, 392.00, 493.88, 587.33]; 
    
    freqs.forEach((freq, i) => {
        const osc = audioContext.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, audioContext.currentTime);
        
        const gain = audioContext.createGain();
        gain.gain.setValueAtTime(0, audioContext.currentTime);
        
        // Add a stereo panner for spaciousness
        const panner = audioContext.createStereoPanner();
        panner.pan.value = (i / (freqs.length - 1)) * 2 - 1; // Pan from left to right
        
        osc.connect(gain);
        gain.connect(panner);
        panner.connect(masterGain);
        
        osc.start();
        
        oscillators.push({ osc, gain, baseFreq: freq });
    });
    
    isAudioInitialized = true;
    
    if (audioContext.state === 'suspended') {
        audioContext.resume();
    }
}

// Event Listeners
window.addEventListener('resize', onWindowResize, false);
window.addEventListener('mousemove', onMouseMove, false);
window.addEventListener('click', () => {
    initAudio();
    // Stop auto rotation on interaction
    controls.autoRotate = false;
}, false);
window.addEventListener('touchstart', () => {
    initAudio();
    controls.autoRotate = false;
}, false);

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function onMouseMove(event) {
    // Normalize mouse coordinates
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
}

// Animation Loop
function animate() {
    requestAnimationFrame(animate);

    time += 0.005;

    // Raycasting for interaction point in 3D space
    raycaster.setFromCamera(mouse, camera);
    const intersectPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const planeIntersect = new THREE.Vector3();
    
    // Check if we hit the imaginary Z=0 plane
    if (raycaster.ray.intersectPlane(intersectPlane, planeIntersect)) {
        target.copy(planeIntersect);
    }

    let totalDisplacement = 0;

    for (let i = 0; i < particleCount; i++) {
        const idx = i * 3;
        const px = positions[idx];
        const py = positions[idx + 1];
        const pz = positions[idx + 2];

        // 1. Flow field / noise movement (sine waves)
        const noiseX = Math.sin(py * 0.15 + time) * 0.01;
        const noiseY = Math.cos(px * 0.15 + time) * 0.01;
        const noiseZ = Math.sin((px + py) * 0.1 + time * 0.5) * 0.01;

        // 2. Return to origin force (spring)
        const ox = originalPositions[idx];
        const oy = originalPositions[idx + 1];
        const oz = originalPositions[idx + 2];
        
        const dx = ox - px;
        const dy = oy - py;
        const dz = oz - pz;

        const springK = 0.005;
        const fx = dx * springK;
        const fy = dy * springK;
        const fz = dz * springK;

        // 3. Mouse interaction (Repulsion)
        let ix = 0, iy = 0, iz = 0;
        
        // We only calculate interaction if target is valid (raycaster hit)
        // Check if target is reasonably close to origin to avoid weird edge cases
        if (target.lengthSq() < 10000) {
            const distSq = (px - target.x)**2 + (py - target.y)**2 + (pz - target.z)**2;
            const radiusSq = 100; // Radius 10
            
            if (distSq < radiusSq) {
                const dist = Math.sqrt(distSq);
                const force = (10 - dist) * 0.008;
                // Push away
                ix = (px - target.x) * force;
                iy = (py - target.y) * force;
                iz = (pz - target.z) * force;
            }
        }

        // Update velocity
        velocities[idx] += (fx + noiseX + ix);
        velocities[idx + 1] += (fy + noiseY + iy);
        velocities[idx + 2] += (fz + noiseZ + iz);
        
        // Damping
        velocities[idx] *= 0.92;
        velocities[idx + 1] *= 0.92;
        velocities[idx + 2] *= 0.92;

        // Update position
        positions[idx] += velocities[idx];
        positions[idx + 1] += velocities[idx + 1];
        positions[idx + 2] += velocities[idx + 2];
        
        // Track displacement for audio visualization
        totalDisplacement += Math.abs(velocities[idx]) + Math.abs(velocities[idx+1]) + Math.abs(velocities[idx+2]);

        // Update matrix
        dummy.position.set(positions[idx], positions[idx + 1], positions[idx + 2]);
        
        // Rotate meshes
        dummy.rotation.x += 0.005;
        dummy.rotation.y += 0.005;
        dummy.scale.setScalar(scales[i]);
        
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
    }
    
    mesh.instanceMatrix.needsUpdate = true;
    controls.update();

    // Audio update
    if (isAudioInitialized && audioContext) {
        // Average velocity of particles
        const avgVel = totalDisplacement / particleCount;
        
        // Base volume on particle movement activity
        const targetGain = Math.min(0.05 + avgVel * 20, 0.4); 
        
        oscillators.forEach((o, index) => {
            const currentGain = o.gain.gain.value;
            // Smoothly interpolate volume
            o.gain.gain.setTargetAtTime(targetGain, audioContext.currentTime, 0.2);
            
            // Subtle vibrato/detune based on mouse position
            // Mouse x (-1 to 1) affects frequency detune
            const mouseFactor = (mouse.x > -2 && mouse.x < 2) ? mouse.x : 0;
            const detuneAmount = mouseFactor * 20; 
            
            // Add some LFO-like movement to detune
            const lfo = Math.sin(time * 2 + index) * 10;
            
            o.osc.detune.setTargetAtTime(detuneAmount + lfo, audioContext.currentTime, 0.1);
        });
    }

    renderer.render(scene, camera);
}

animate();
