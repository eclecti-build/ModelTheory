import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// --- Scene Setup ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf0f4f8);
scene.fog = new THREE.Fog(0xf0f4f8, 10, 50);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 8, 12);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.maxPolarAngle = Math.PI / 2 - 0.05;
controls.minDistance = 2;
controls.maxDistance = 30;

// --- Lighting ---
const hemiLight = new THREE.HemisphereLight(0xffffff, 0xffffff, 0.6);
hemiLight.color.setHSL(0.6, 1, 0.6);
hemiLight.groundColor.setHSL(0.095, 1, 0.75);
hemiLight.position.set(0, 50, 0);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 1);
dirLight.position.set(-1, 1.75, 1);
dirLight.position.multiplyScalar(30);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
scene.add(dirLight);

// --- Ground ---
const groundGeo = new THREE.PlaneGeometry(100, 100);
const groundMat = new THREE.MeshStandardMaterial({ 
    color: 0xffffff, 
    roughness: 1, 
    metalness: 0,
    opacity: 0.8,
    transparent: true 
});
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const gridHelper = new THREE.GridHelper(100, 50, 0xccddee, 0xeef2f5);
scene.add(gridHelper);

// --- Audio ---
let audioCtx;

function initAudio() {
    if (audioCtx) return;
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
    } catch (e) {
        console.warn('Web Audio API not supported');
    }
}

function playTone(freq, duration, type = 'sine', vol = 0.05) {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    
    gain.gain.setValueAtTime(vol, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
}

// --- Interaction State ---
const mouse = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
const mouseWorldPos = new THREE.Vector3();

window.addEventListener('mousemove', (e) => {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    
    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObject(ground);
    if (intersects.length > 0) {
        mouseWorldPos.copy(intersects[0].point);
    }
});

// --- Plant System ---
const plants = [];

class Plant {
    constructor(x, z) {
        this.group = new THREE.Group();
        this.group.position.set(x, 0, z);
        scene.add(this.group);
        
        // Plant color theme
        this.hue = Math.random();
        this.col = new THREE.Color().setHSL(0.3 + this.hue * 0.1, 0.5, 0.4); // Greenish base

        // Active growth tips
        // { pos: Vector3, dir: Vector3, radius: number, generation: number }
        this.tips = [{
            pos: new THREE.Vector3(0, 0, 0),
            dir: new THREE.Vector3(0, 1, 0),
            radius: 0.15,
            generation: 0
        }];
        
        this.age = 0;
        this.dead = false;
    }
    
    grow() {
        if (this.dead || this.tips.length === 0) return;
        this.age++;
        
        // Grow active tips
        for (let i = this.tips.length - 1; i >= 0; i--) {
            const tip = this.tips[i];
            
            // Influence by mouse?
            // Vector from tip (world space) to mouse (world space)
            const tipWorld = tip.pos.clone().applyMatrix4(this.group.matrixWorld);
            const toMouse = mouseWorldPos.clone().sub(tipWorld);
            const dist = toMouse.length();
            
            // Guide force
            const guide = toMouse.normalize().multiplyScalar(0.1);
            if (dist > 10) guide.set(0,0,0); // Too far

            // Wander force
            const wander = new THREE.Vector3(
                (Math.random()-0.5)*0.5, 
                (Math.random())*0.5, 
                (Math.random()-0.5)*0.5
            );

            // New direction
            const nextDir = tip.dir.clone().add(wander).add(guide).normalize();
            
            // Length
            const len = 0.3 + Math.random() * 0.2;
            const nextPos = tip.pos.clone().add(nextDir.clone().multiplyScalar(len));
            
            // Add geometry
            this.addSegment(tip.pos, nextPos, tip.radius, nextDir);
            
            // Update tip
            tip.pos = nextPos;
            tip.dir = nextDir;
            tip.radius *= 0.98; // Taper
            
            // Branching chance
            if (Math.random() < 0.05 && tip.generation < 3) {
                // Branch!
                const branchDir = nextDir.clone().applyAxisAngle(new THREE.Vector3(0,1,0), Math.random() * Math.PI * 2).normalize();
                this.tips.push({
                    pos: nextPos.clone(),
                    dir: branchDir.add(new THREE.Vector3(0,1,0)).normalize(),
                    radius: tip.radius * 0.8,
                    generation: tip.generation + 1
                });
                playTone(300 + tip.generation * 100, 0.3, 'square', 0.02);
            }
            
            // Bloom/Die condition
            if (tip.radius < 0.02 || tip.pos.y > 10) {
                this.bloom(tip.pos);
                this.tips.splice(i, 1); // Remove this tip
            }
        }
        
        if (this.tips.length === 0) this.dead = true;
    }
    
    addSegment(start, end, radius, direction) {
        const height = start.distanceTo(end);
        const geo = new THREE.CylinderGeometry(radius, radius * 0.98, height, 5);
        geo.translate(0, height/2, 0);
        
        const mat = new THREE.MeshStandardMaterial({ 
            color: this.col, 
            roughness: 0.9 
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        
        mesh.position.copy(start);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), direction);
        
        this.group.add(mesh);
    }
    
    bloom(pos) {
        const size = 0.3 + Math.random() * 0.3;
        const geo = new THREE.IcosahedronGeometry(size, 0);
        const color = new THREE.Color().setHSL(Math.random(), 0.8, 0.6);
        const mat = new THREE.MeshStandardMaterial({
            color: color,
            emissive: color,
            emissiveIntensity: 0.4,
            roughness: 0.3
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(pos);
        this.group.add(mesh);
        
        playTone(600 + Math.random() * 600, 1.5, 'sine', 0.1);
    }
}

// --- Input ---
window.addEventListener('mousedown', (e) => {
    initAudio();
    if (e.button === 0) { // Left click
        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObject(ground);
        if (intersects.length > 0) {
            plants.push(new Plant(intersects[0].point.x, intersects[0].point.z));
            playTone(150, 0.5, 'triangle', 0.1);
        }
    }
});

// Initial plants
for(let i=0; i<3; i++) {
    plants.push(new Plant((Math.random()-0.5)*5, (Math.random()-0.5)*5));
}

// --- Animation ---
let frame = 0;
function animate() {
    requestAnimationFrame(animate);
    controls.update();
    
    if (frame % 3 === 0) { // Slow down growth
        plants.forEach(p => p.grow());
    }
    frame++;
    
    renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
