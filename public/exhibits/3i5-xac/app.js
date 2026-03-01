import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// Setup
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf0f8ff); // AliceBlue
scene.fog = new THREE.Fog(0xf0f8ff, 15, 60);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 5, 12);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
container.appendChild(renderer.domElement);

// Controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.5;
controls.minDistance = 5;
controls.maxDistance = 50;

// Lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
dirLight.position.set(10, 20, 10);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
dirLight.shadow.camera.near = 0.5;
dirLight.shadow.camera.far = 50;
dirLight.shadow.bias = -0.001;
scene.add(dirLight);

const pointLight = new THREE.PointLight(0xaaddff, 1, 100);
pointLight.position.set(-5, 5, -5);
scene.add(pointLight);

const pointLight2 = new THREE.PointLight(0xffddaa, 0.5, 100);
pointLight2.position.set(5, -5, 5);
scene.add(pointLight2);

// Geometry & Material
const geometry = new THREE.OctahedronGeometry(1, 0);
const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.1,
    roughness: 0.15,
    transmission: 0.7, // Glass-like
    thickness: 1.5,
    ior: 1.5,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
    side: THREE.DoubleSide,
    sheen: 1.0,
    sheenColor: 0xffeecc,
});

// Crystal Group
const crystalGroup = new THREE.Group();
scene.add(crystalGroup);

// Growth Algorithm
const MAX_CRYSTALS = 300;
let crystals = [];

// Pre-calculate face normals for Octahedron (which are all combinations of ±1 normalized)
const faceNormals = [];
const s = 1 / Math.sqrt(3);
for (let x of [-1, 1]) {
    for (let y of [-1, 1]) {
        for (let z of [-1, 1]) {
            faceNormals.push(new THREE.Vector3(x * s, y * s, z * s));
        }
    }
}

function createCrystal(position, scale, parentRotation, parentAge = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position);
    // Inherit rotation but snap to some axes? No, random offset.
    mesh.rotation.copy(parentRotation);
    
    // Add some random rotation based on crystalline structure logic?
    // Let's just align to parent's local space + some jitter
    mesh.rotateZ(Math.random() * 0.1 - 0.05);

    mesh.castShadow = true;
    mesh.receiveShadow = true;
    
    // Store metadata for animation
    mesh.userData = {
        targetScale: scale,
        currentScale: 0.01,
        age: 0,
        maxAge: 15 + Math.random() * 20, // Seconds until decay
        pulseSpeed: 0.2 + Math.random() * 0.5,
        pulseOffset: Math.random() * Math.PI * 2,
        decaying: false
    };
    
    mesh.scale.setScalar(0.01); 

    crystalGroup.add(mesh);
    crystals.push(mesh);
    return mesh;
}

// Initial seed
createCrystal(new THREE.Vector3(0, 0, 0), 2.0, new THREE.Euler());

let lastGrowthTime = 0;
const growthInterval = 100; // ms

// Animation Loop
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);

    const time = clock.getElapsedTime();
    const delta = clock.getDelta();

    controls.update();

    // Growth Logic
    if (crystals.length === 0) {
        createCrystal(new THREE.Vector3(0, 0, 0), 2.0, new THREE.Euler());
        lastGrowthTime = time * 1000;
    } else if (crystals.length < MAX_CRYSTALS && time * 1000 - lastGrowthTime > growthInterval) {
        // Pick a random existing crystal to grow from
        const parent = crystals[Math.floor(Math.random() * crystals.length)];
        
        // Only grow if parent is not decaying and fully grown
        if (parent && !parent.userData.decaying && parent.scale.x > parent.userData.targetScale * 0.9) {
            
            // Pick a random face normal in local space
            const normal = faceNormals[Math.floor(Math.random() * faceNormals.length)].clone();
            
            // Transform normal to world space based on parent rotation
            normal.applyEuler(parent.rotation);
            
            // Calculate position
            // Distance = parent radius + child radius * slight overlap
            const childScale = parent.userData.targetScale * (0.6 + Math.random() * 0.3);
            // Octahedron "radius" to face center is approx scale * 0.5 * sqrt(3)? No, distance to face is scale / sqrt(3).
            // Distance from center to center = (parentScale + childScale) * factor
            // Let's just approximate
            const distance = (parent.userData.targetScale + childScale) * 0.6; // Overlap a bit
            
            const newPos = parent.position.clone().add(normal.multiplyScalar(distance));
            
            // Check bounds - keep within radius
            if (newPos.length() < 12) {
                createCrystal(newPos, childScale, parent.rotation, parent.userData.age);
                lastGrowthTime = time * 1000;
            }
        }
    }

    // Update Crystals (Iterate backwards for safe removal)
    for (let i = crystals.length - 1; i >= 0; i--) {
        const mesh = crystals[i];
        mesh.userData.age += delta;

        // Life Cycle
        if (mesh.userData.age > mesh.userData.maxAge) {
            mesh.userData.decaying = true;
        }

        if (mesh.userData.decaying) {
            // Shrink
            mesh.scale.multiplyScalar(0.98); // Shrink factor
            if (mesh.scale.x < 0.01) {
                // Die
                crystalGroup.remove(mesh);
                crystals.splice(i, 1);
                // If we ran out of crystals, respawn seed
                if (crystals.length === 0) {
                     createCrystal(new THREE.Vector3(0, 0, 0), 2.0, new THREE.Euler());
                }
                continue;
            }
        } else {
            // Grow
            if (mesh.scale.x < mesh.userData.targetScale) {
                const growRate = 2.0 * delta;
                const newS = Math.min(mesh.scale.x + growRate, mesh.userData.targetScale);
                mesh.scale.setScalar(newS);
            }
        }

        // Animation
        const float = Math.sin(time * mesh.userData.pulseSpeed + mesh.userData.pulseOffset) * 0.001;
        mesh.position.y += float;
        
        // Gentle rotation
        mesh.rotation.y += 0.0005;
        mesh.rotation.x += 0.0002;
    }

    // Slowly rotate the whole group
    crystalGroup.rotation.y = Math.sin(time * 0.05) * 0.3;
    crystalGroup.rotation.z = Math.cos(time * 0.03) * 0.1;

    renderer.render(scene, camera);
}

// Handle Resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
