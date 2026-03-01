import * as THREE from 'https://unpkg.com/three@0.170.0/build/three.module.js';
import { OrbitControls } from 'https://unpkg.com/three@0.170.0/examples/jsm/controls/OrbitControls.js';

// Setup basic scene
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf0f4f8); // Light background
scene.fog = new THREE.Fog(0xf0f4f8, 20, 100);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 40;
camera.position.y = 10;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.5;

// Perlin Noise Implementation
// Based on Ken Perlin's improved noise
const p = new Uint8Array([151,160,137,91,90,15,131,13,201,95,96,53,194,233,7,225,140,36,103,30,69,142,8,99,37,240,21,10,23,190,6,148,247,120,234,75,0,26,197,62,94,252,219,203,117,35,11,32,57,177,33,88,237,149,56,87,174,20,125,136,171,168,68,175,74,165,71,134,139,48,27,166,77,146,158,231,83,111,229,122,60,211,133,230,220,105,92,41,55,46,245,40,244,102,143,54,65,25,63,161,1,216,80,73,209,76,132,187,208,89,18,169,200,196,135,130,116,188,159,86,164,100,109,198,173,186,3,64,52,217,226,250,124,123,5,202,38,147,118,126,255,82,85,212,207,206,59,227,47,16,58,17,182,189,28,42,223,183,170,213,119,248,152,2,44,154,163,70,221,153,101,155,167,43,172,9,129,22,39,253,19,98,108,110,79,113,224,232,178,185,112,104,218,246,97,228,251,34,242,193,238,210,144,12,191,179,162,241,81,51,145,235,249,14,239,107,49,192,214,31,181,199,106,157,184,84,204,176,115,121,50,45,127,4,150,254,138,236,205,93,222,114,67,29,24,72,243,141,128,195,78,66,215,61,156,180]);
const perm = new Uint8Array(512);
for(let i=0; i<512; i++) perm[i] = p[i & 255];

function noise(x, y, z) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const Z = Math.floor(z) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    z -= Math.floor(z);
    const u = fade(x);
    const v = fade(y);
    const w = fade(z);
    const A = perm[X]+Y, AA = perm[A]+Z, AB = perm[A+1]+Z, B = perm[X+1]+Y, BA = perm[B]+Z, BB = perm[B+1]+Z;
    return lerp(w, lerp(v, lerp(u, grad(perm[AA], x, y, z), grad(perm[BA], x-1, y, z)), lerp(u, grad(perm[AB], x, y-1, z), grad(perm[BB], x-1, y-1, z))), lerp(v, lerp(u, grad(perm[AA+1], x, y, z-1), grad(perm[BA+1], x-1, y, z-1)), lerp(u, grad(perm[AB+1], x, y-1, z-1), grad(perm[BB+1], x-1, y-1, z-1))));
}
function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
function lerp(t, a, b) { return a + t * (b - a); }
function grad(hash, x, y, z) {
    const h = hash & 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

// Particle System
const particleCount = 30000;
const geometry = new THREE.BufferGeometry();
const positions = new Float32Array(particleCount * 3);
const velocities = new Float32Array(particleCount * 3);
const colors = new Float32Array(particleCount * 3);

// Initialize particles randomly in a cube
const bound = 40;
for (let i = 0; i < particleCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * bound * 2;
    positions[i * 3 + 1] = (Math.random() - 0.5) * bound * 2;
    positions[i * 3 + 2] = (Math.random() - 0.5) * bound * 2;

    velocities[i * 3] = 0;
    velocities[i * 3 + 1] = 0;
    velocities[i * 3 + 2] = 0;
}

geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

const material = new THREE.PointsMaterial({
    size: 0.15,
    vertexColors: true,
    transparent: true,
    opacity: 0.8,
    blending: THREE.MultiplyBlending, // Better for light backgrounds
    sizeAttenuation: true
});

const particles = new THREE.Points(geometry, material);
scene.add(particles);

// Animation Loop
let time = 0;
const color1 = new THREE.Color(0x3498db); // Blue
const color2 = new THREE.Color(0xe74c3c); // Red

function animate() {
    requestAnimationFrame(animate);
    
    time += 0.002;

    const pos = particles.geometry.attributes.position.array;
    const cols = particles.geometry.attributes.color.array;

    for (let i = 0; i < particleCount; i++) {
        const i3 = i * 3;
        const x = pos[i3];
        const y = pos[i3 + 1];
        const z = pos[i3 + 2];

        // Noise field
        const scale = 0.03;
        const n1 = noise(x * scale, y * scale, time);
        const n2 = noise(y * scale, z * scale, time + 100);
        const n3 = noise(z * scale, x * scale, time + 200);

        // Update velocity
        velocities[i3]     += n1 * 0.02;
        velocities[i3 + 1] += n2 * 0.02;
        velocities[i3 + 2] += n3 * 0.02;

        // Friction
        velocities[i3]     *= 0.96;
        velocities[i3 + 1] *= 0.96;
        velocities[i3 + 2] *= 0.96;

        // Move
        pos[i3]     += velocities[i3];
        pos[i3 + 1] += velocities[i3 + 1];
        pos[i3 + 2] += velocities[i3 + 2];

        // Wrap around
        if (pos[i3] > bound) pos[i3] = -bound;
        if (pos[i3] < -bound) pos[i3] = bound;
        if (pos[i3 + 1] > bound) pos[i3 + 1] = -bound;
        if (pos[i3 + 1] < -bound) pos[i3 + 1] = bound;
        if (pos[i3 + 2] > bound) pos[i3 + 2] = -bound;
        if (pos[i3 + 2] < -bound) pos[i3 + 2] = bound;

        // Color based on velocity
        const speed = Math.sqrt(velocities[i3]**2 + velocities[i3+1]**2 + velocities[i3+2]**2);
        const t = Math.min(speed * 2.0, 1.0); // Normalize speed for color lerp

        // Manual color lerp for performance
        cols[i3]     = color1.r * (1-t) + color2.r * t;
        cols[i3 + 1] = color1.g * (1-t) + color2.g * t;
        cols[i3 + 2] = color1.b * (1-t) + color2.b * t;
    }

    particles.geometry.attributes.position.needsUpdate = true;
    particles.geometry.attributes.color.needsUpdate = true;

    controls.update();
    renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
