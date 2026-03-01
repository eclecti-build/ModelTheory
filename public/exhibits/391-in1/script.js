import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// --- Configuration ---
const GRID_SIZE = 20;
const CUBE_SIZE = 0.8;
const GAP = 0.2;
const TOTAL_CUBES = GRID_SIZE * GRID_SIZE * GRID_SIZE;
const WIND_SCALE = 0.1;
const WIND_SPEED = 0.5;
const EROSION_CHANCE = 0.005; // Base chance per frame to erode an edge block

// --- State ---
let scene, camera, renderer, controls;
let mesh;
let particles = []; // { initialPos, currentPos, velocity, isAttached, integrity }
let isPaused = false;
let entropy = 0;
let integrity = 100;
let time = 0;

// --- DOM Elements ---
const integrityEl = document.getElementById('integrity-value');
const entropyEl = document.getElementById('entropy-value');
const resetBtn = document.getElementById('reset-btn');
const pauseBtn = document.getElementById('pause-btn');

// --- Initialization ---
function init() {
    // Scene setup
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.FogExp2(0x000000, 0.02);

    // Camera
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(30, 20, 30);
    camera.lookAt(0, 0, 0);

    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    document.getElementById('canvas-container').appendChild(renderer.domElement);

    // Controls
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.5;

    // Lights
    const ambientLight = new THREE.AmbientLight(0x404040, 2);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 2);
    dirLight.position.set(10, 20, 10);
    scene.add(dirLight);
    
    const pointLight = new THREE.PointLight(0x0088ff, 2, 50);
    pointLight.position.set(-10, 0, -10);
    scene.add(pointLight);

    const pointLight2 = new THREE.PointLight(0xff8800, 2, 50);
    pointLight2.position.set(10, 0, 10);
    scene.add(pointLight2);

    // Geometry
    createParticles();

    // Event Listeners
    window.addEventListener('resize', onWindowResize);
    resetBtn.addEventListener('click', resetSimulation);
    pauseBtn.addEventListener('click', togglePause);

    // Start Loop
    animate();
}

function createParticles() {
    if (mesh) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
    }

    const geometry = new THREE.BoxGeometry(CUBE_SIZE, CUBE_SIZE, CUBE_SIZE);
    const material = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        metalness: 0.5,
        roughness: 0.2
    });

    mesh = new THREE.InstancedMesh(geometry, material, TOTAL_CUBES);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);

    particles = [];
    const offset = (GRID_SIZE * (CUBE_SIZE + GAP)) / 2;

    let index = 0;
    const dummy = new THREE.Object3D();

    for (let x = 0; x < GRID_SIZE; x++) {
        for (let y = 0; y < GRID_SIZE; y++) {
            for (let z = 0; z < GRID_SIZE; z++) {
                const posX = x * (CUBE_SIZE + GAP) - offset;
                const posY = y * (CUBE_SIZE + GAP) - offset;
                const posZ = z * (CUBE_SIZE + GAP) - offset;

                const pos = new THREE.Vector3(posX, posY, posZ);
                
                // Determine if it's on the edge (more likely to erode)
                const isEdge = (x === 0 || x === GRID_SIZE - 1 || 
                               y === 0 || y === GRID_SIZE - 1 || 
                               z === 0 || z === GRID_SIZE - 1);

                particles.push({
                    initialPos: pos.clone(),
                    currentPos: pos.clone(),
                    velocity: new THREE.Vector3(0, 0, 0),
                    rotation: new THREE.Vector3(0, 0, 0),
                    rotVelocity: new THREE.Vector3(0, 0, 0),
                    isAttached: true,
                    isEdge: isEdge,
                    erosionThreshold: Math.random() // Unique threshold for each block
                });

                dummy.position.copy(pos);
                dummy.updateMatrix();
                mesh.setMatrixAt(index, dummy.matrix);
                
                // Set initial color based on position gradient
                const color = new THREE.Color();
                color.setHSL(0.6 + (y / GRID_SIZE) * 0.2, 0.8, 0.5);
                mesh.setColorAt(index, color);
                
                index++;
            }
        }
    }
    
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    
    // Reset stats
    entropy = 0;
    integrity = 100;
    time = 0;
    updateUI();
}

// --- Simulation Logic ---

// Simple 3D noise function (Simplex-like)
function noise(x, y, z) {
    const p = [151,160,137,91,90,15,
    131,13,201,95,96,53,194,233,7,225,140,36,103,30,69,142,8,99,37,240,21,10,23,
    190, 6,148,247,120,234,75,0,26,197,62,94,252,219,203,117,35,11,32,57,177,33,
    88,237,149,56,87,174,20,125,136,171,168, 68,175,74,165,71,134,139,48,27,166,
    77,146,158,231,83,111,229,122,60,211,133,230,220,105,92,41,55,46,245,40,244,
    102,143,54, 65,25,63,161, 1,216,80,73,209,76,132,187,208, 89,18,169,200,196,
    135,130,116,188,159,86,164,100,109,198,173,186, 3,64,52,217,226,250,124,123,
    5,202,38,147,118,126,255,82,85,212,207,206,59,227,47,16,58,17,182,189,28,42,
    223,183,170,213,119,248,152, 2,44,154,163, 70,221,153,101,155,167, 43,172,9,
    129,22,39,253, 19,98,108,110,79,113,224,232,178,185,112,104,218,246,97,228,
    251,34,242,193,238,210,144,12,191,179,162,241, 81,51,145,235,249,14,239,107,
    49,192,214, 31,181,199,106,157,184, 84,204,176,115,121,50,45,127, 4,150,254,
    138,236,205,93,222,114,67,29,24,72,243,141,128,195,78,66,215,61,156,180];
    
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const Z = Math.floor(z) & 255;
    
    x -= Math.floor(x);
    y -= Math.floor(y);
    z -= Math.floor(z);
    
    const u = fade(x);
    const v = fade(y);
    const w = fade(z);
    
    const A = p[X]+Y, AA = p[A]+Z, AB = p[A+1]+Z;
    const B = p[X+1]+Y, BA = p[B]+Z, BB = p[B+1]+Z;

    return lerp(w, lerp(v, lerp(u, grad(p[AA], x, y, z),
                                     grad(p[BA], x-1, y, z)),
                               lerp(u, grad(p[AB], x, y-1, z),
                                     grad(p[BB], x-1, y-1, z))),
                       lerp(v, lerp(u, grad(p[AA+1], x, y, z-1),
                                     grad(p[BA+1], x-1, y, z-1)),
                               lerp(u, grad(p[AB+1], x, y-1, z-1),
                                     grad(p[BB+1], x-1, y-1, z-1))));
}

function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
function lerp(t, a, b) { return a + t * (b - a); }
function grad(hash, x, y, z) {
    const h = hash & 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

function updateParticles() {
    time += 0.01;
    let detachedCount = 0;
    const dummy = new THREE.Object3D();
    const center = new THREE.Vector3(0,0,0);
    
    // Wind field changes over time
    const windTime = time * WIND_SPEED;

    particles.forEach((p, i) => {
        if (p.isAttached) {
            // Check for erosion
            // Probability increases if:
            // 1. Particle is on edge
            // 2. Noise field is high at this position
            // 3. Time has passed
            
            const n = noise(
                p.currentPos.x * WIND_SCALE + windTime,
                p.currentPos.y * WIND_SCALE + windTime,
                p.currentPos.z * WIND_SCALE
            );
            
            // Edges erode faster, internal blocks need more "force" (noise)
            const vulnerability = p.isEdge ? 1.0 : 0.2;
            const erosionPressure = (n + 1) / 2 * vulnerability * (time * 0.1); 

            if (erosionPressure > p.erosionThreshold + 0.5) {
                p.isAttached = false;
                
                // Initial kick
                p.velocity.set(
                    (Math.random() - 0.5) * 0.5,
                    (Math.random() - 0.5) * 0.5,
                    (Math.random() - 0.5) * 0.5
                );
                
                // Add some rotation
                p.rotVelocity.set(
                    Math.random() * 0.1,
                    Math.random() * 0.1,
                    Math.random() * 0.1
                );
            }
        } else {
            detachedCount++;
            
            // Apply wind force
            const nX = noise(p.currentPos.x * 0.1, p.currentPos.y * 0.1, time);
            const nY = noise(p.currentPos.y * 0.1, p.currentPos.z * 0.1, time + 100);
            const nZ = noise(p.currentPos.z * 0.1, p.currentPos.x * 0.1, time + 200);
            
            const windForce = new THREE.Vector3(nX, nY, nZ).multiplyScalar(0.02);
            p.velocity.add(windForce);
            
            // Move
            p.currentPos.add(p.velocity);
            
            // Rotate
            p.rotation.x += p.rotVelocity.x;
            p.rotation.y += p.rotVelocity.y;
            p.rotation.z += p.rotVelocity.z;
            
            // If too far, maybe reset or stop processing (optimization)
            if (p.currentPos.length() > 100) {
                 // Reset far away particles to keep performance? 
                 // Nah, let them drift.
            }
        }

        // Update matrix
        dummy.position.copy(p.currentPos);
        dummy.rotation.set(p.rotation.x, p.rotation.y, p.rotation.z);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        
        // Update color if detached
        if (!p.isAttached) {
             const color = new THREE.Color();
             // Fade to grey/black as they drift
             const dist = p.currentPos.distanceTo(center);
             const fade = Math.max(0, 1 - dist / 50);
             color.setHSL(0.0, 0.0, fade * 0.5);
             mesh.setColorAt(i, color);
        }
    });

    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;

    // Update stats
    integrity = ((TOTAL_CUBES - detachedCount) / TOTAL_CUBES) * 100;
    entropy = (detachedCount / TOTAL_CUBES) * 100; // Simplified entropy metric
    updateUI();
}

function updateUI() {
    integrityEl.innerText = integrity.toFixed(1) + '%';
    entropyEl.innerText = entropy.toFixed(2);
}

function animate() {
    requestAnimationFrame(animate);

    if (!isPaused) {
        updateParticles();
        controls.update(); // for auto-rotation
    }

    renderer.render(scene, camera);
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function resetSimulation() {
    createParticles();
}

function togglePause() {
    isPaused = !isPaused;
    pauseBtn.innerText = isPaused ? "Resume" : "Pause";
}

// Start
init();
