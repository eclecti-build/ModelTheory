import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Setup
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf5f5fa); // Match CSS background

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 0, 15);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
container.appendChild(renderer.domElement);

// Controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 5;
controls.maxDistance = 30;

// Lighting - High key setup
const ambientLight = new THREE.AmbientLight(0xffffff, 2.5);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 3.0);
directionalLight.position.set(5, 10, 7);
scene.add(directionalLight);

const blueLight = new THREE.PointLight(0xddeeff, 5.0, 50);
blueLight.position.set(-10, -5, -5);
scene.add(blueLight);

const pinkLight = new THREE.PointLight(0xffeedd, 5.0, 50);
pinkLight.position.set(10, -5, -5);
scene.add(pinkLight);


// Material - Prism/Glass
const crystalMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.1,
    roughness: 0.05,
    ior: 1.6, // Index of Refraction for glass/crystal
    thickness: 1.5,
    transmission: 1.0, // Glass-like transmission
    chromaticAberration: 0.1, // Rainbow edges
    clearcoat: 1.0,
    clearcoatRoughness: 0.0,
    side: THREE.DoubleSide
});

// Geometries - A cluster of shapes
const geometries = [
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.OctahedronGeometry(1, 0),
    new THREE.TetrahedronGeometry(1, 0),
    new RoundedBoxGeometry(1.2, 1.2, 1.2, 4, 0.2)
];

const crystals = [];
const group = new THREE.Group();
scene.add(group);

// Create random cluster
for (let i = 0; i < 15; i++) {
    const geometry = geometries[Math.floor(Math.random() * geometries.length)];
    const mesh = new THREE.Mesh(geometry, crystalMaterial);
    
    // Random position within a sphere
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos((Math.random() * 2) - 1);
    const radius = 2 + Math.random() * 3;
    
    mesh.position.set(
        radius * Math.sin(phi) * Math.cos(theta),
        radius * Math.sin(phi) * Math.sin(theta),
        radius * Math.cos(phi)
    );
    
    // Random rotation
    mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
    );
    
    // Random scale
    const scale = 0.5 + Math.random() * 1.0;
    mesh.scale.set(scale, scale, scale);

    // Store initial rotation speed
    mesh.userData = {
        rotSpeed: {
            x: (Math.random() - 0.5) * 0.02,
            y: (Math.random() - 0.5) * 0.02,
            z: (Math.random() - 0.5) * 0.02
        }
    };
    
    crystals.push(mesh);
    group.add(mesh);
}

// Background abstract shapes for refraction interest
// These are simple objects placed far away to give the glass something to refract
const bgGeometry = new THREE.TorusKnotGeometry(10, 3, 100, 16);
const bgMaterial = new THREE.MeshBasicMaterial({ color: 0xeeeeff, wireframe: true, transparent: true, opacity: 0.1 });
const bgMesh = new THREE.Mesh(bgGeometry, bgMaterial);
bgMesh.scale.set(2, 2, 2);
scene.add(bgMesh);


// Animation Loop
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);
    
    const time = clock.getElapsedTime();
    const delta = clock.getDelta();

    // Rotate the entire group slowly
    group.rotation.y = time * 0.1;
    group.rotation.x = Math.sin(time * 0.2) * 0.1;

    // Rotate individual crystals
    crystals.forEach(crystal => {
        crystal.rotation.x += crystal.userData.rotSpeed.x;
        crystal.rotation.y += crystal.userData.rotSpeed.y;
        crystal.rotation.z += crystal.userData.rotSpeed.z;
    });

    // Rotate background
    bgMesh.rotation.z = time * 0.05;
    bgMesh.rotation.y = time * 0.02;

    controls.update();
    renderer.render(scene, camera);
}

// Handle resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

animate();
