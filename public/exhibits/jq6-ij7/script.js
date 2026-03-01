import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Setup
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf5f5f7); // Matches CSS background
scene.fog = new THREE.Fog(0xf5f5f7, 10, 50);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 5, 10);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// Environment
const pmremGenerator = new THREE.PMREMGenerator(renderer);
scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;

// Controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 2;
controls.maxDistance = 20;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.5;

// Materials
const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0,
    transmission: 1, // Glass-like
    thickness: 0.5, // Refraction
    ior: 1.5,
    clearcoat: 1,
    clearcoatRoughness: 0,
    dispersion: 5 // Chromatic aberration (new in recent Three.js versions, check version)
});

// Since we're using v0.160.0, 'dispersion' property might not be fully supported or needs careful tuning.
// Let's stick to standard properties for safety.

const matteMaterial = new THREE.MeshStandardMaterial({
    color: 0xeeeeee,
    roughness: 0.8,
    metalness: 0.1
});

// Objects
const group = new THREE.Group();
scene.add(group);

const geometries = [
    new THREE.IcosahedronGeometry(0.5, 0),
    new RoundedBoxGeometry(0.6, 0.6, 0.6, 4, 0.1),
    new THREE.TorusGeometry(0.4, 0.15, 16, 32),
    new THREE.OctahedronGeometry(0.5)
];

const count = 40;
const objects = [];

for (let i = 0; i < count; i++) {
    const isGlass = Math.random() > 0.3;
    const material = isGlass ? glassMaterial : matteMaterial;
    const geo = geometries[Math.floor(Math.random() * geometries.length)];
    const mesh = new THREE.Mesh(geo, material);
    
    // Position in a cloud
    mesh.position.x = (Math.random() - 0.5) * 8;
    mesh.position.y = (Math.random() - 0.5) * 8;
    mesh.position.z = (Math.random() - 0.5) * 8;
    
    mesh.rotation.x = Math.random() * Math.PI;
    mesh.rotation.y = Math.random() * Math.PI;
    
    const s = 0.5 + Math.random() * 1.0;
    mesh.scale.set(s, s, s);
    
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    
    group.add(mesh);
    objects.push({
        mesh: mesh,
        speed: 0.002 + Math.random() * 0.005,
        axis: new THREE.Vector3(Math.random(), Math.random(), Math.random()).normalize()
    });
}

// Lighting (Environment does most heavy lifting, but add directional for shadows)
const dirLight = new THREE.DirectionalLight(0xffffff, 2);
dirLight.position.set(5, 10, 7);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 1024;
dirLight.shadow.mapSize.height = 1024;
dirLight.shadow.camera.near = 0.1;
dirLight.shadow.camera.far = 20;
dirLight.shadow.bias = -0.001;
scene.add(dirLight);

// Animation Loop
function animate() {
    requestAnimationFrame(animate);
    
    controls.update();
    
    const time = Date.now() * 0.001;
    
    objects.forEach(obj => {
        obj.mesh.rotateOnAxis(obj.axis, obj.speed);
        obj.mesh.position.y += Math.sin(time + obj.mesh.position.x) * 0.002;
    });
    
    renderer.render(scene, camera);
}

animate();

// Resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});
