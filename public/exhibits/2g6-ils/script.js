import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// Setup basic scene
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf0f5f9); // Light, airy background
scene.fog = new THREE.Fog(0xf0f5f9, 10, 50);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 15;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
document.body.appendChild(renderer.domElement);

// Controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;

// Lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 2.5);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 3);
dirLight.position.set(5, 10, 7);
scene.add(dirLight);

const pointLight = new THREE.PointLight(0xaaccff, 2, 20);
pointLight.position.set(-5, -5, 5);
scene.add(pointLight);

// Audio Context
let audioContext;
let oscillator;
let gainNode;
let isAudioInitialized = false;

function initAudio() {
    if (isAudioInitialized) return;
    
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioContext = new AudioContext();
        oscillator = audioContext.createOscillator();
        gainNode = audioContext.createGain();
        
        oscillator.type = 'sine';
        oscillator.frequency.value = 220; // A3
        
        // Connect nodes
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        // Start playing but muted
        gainNode.gain.setValueAtTime(0, audioContext.currentTime);
        oscillator.start();
        
        isAudioInitialized = true;
    } catch (e) {
        console.warn('Web Audio API not supported or blocked', e);
    }
}

// Geometries and Materials
const geometries = [];
const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.1,
    roughness: 0.05,
    transmission: 0.9,  
    thickness: 1.0,
    ior: 1.5,
    side: THREE.DoubleSide,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1
});

// Create nesting structures
function createStructure(radius, complexity) {
    let geometry;
    if (complexity % 3 === 0) {
        geometry = new THREE.IcosahedronGeometry(radius, 0);
    } else if (complexity % 3 === 1) {
        geometry = new THREE.TorusKnotGeometry(radius * 0.6, radius * 0.2, 100, 16);
    } else {
        geometry = new THREE.OctahedronGeometry(radius, 0);
    }
    
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
    geometries.push({
        mesh: mesh,
        rotationSpeed: (Math.random() - 0.5) * 0.02,
        axis: new THREE.Vector3(Math.random(), Math.random(), Math.random()).normalize()
    });
}

for (let i = 0; i < 5; i++) {
    createStructure(2 + i * 1.5, i);
}

// Interaction
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

function onMouseMove(event) {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    // Subtle parallax
    camera.position.x += (mouse.x * 0.5 - camera.position.x) * 0.05;
    camera.position.y += (mouse.y * 0.5 - camera.position.y) * 0.05;
    camera.lookAt(scene.position);
    
    // Audio modulation based on mouse position
    if (isAudioInitialized && audioContext.state === 'running') {
        const freq = 220 + (mouse.x + 1) * 110; // 220Hz to 440Hz
        oscillator.frequency.setTargetAtTime(freq, audioContext.currentTime, 0.1);
        
        const volume = Math.max(0, 0.1 - Math.abs(mouse.y) * 0.05);
        gainNode.gain.setTargetAtTime(volume, audioContext.currentTime, 0.1);
    }
}

function onClick() {
    if (!isAudioInitialized) {
        initAudio();
        if (audioContext) audioContext.resume();
    }
    
    // Trigger ripple effect logic (simple scale pulse for now)
    geometries.forEach(obj => {
        obj.mesh.scale.set(1.2, 1.2, 1.2);
    });
}

window.addEventListener('mousemove', onMouseMove);
window.addEventListener('click', onClick);
window.addEventListener('resize', onWindowResize, false);

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// Animation Loop
function animate() {
    requestAnimationFrame(animate);

    geometries.forEach((obj, index) => {
        obj.mesh.rotateOnAxis(obj.axis, obj.rotationSpeed);
        // Pulse back to normal scale
        obj.mesh.scale.lerp(new THREE.Vector3(1, 1, 1), 0.05);
    });

    controls.update();
    renderer.render(scene, camera);
}

animate();
