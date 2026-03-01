import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// --- Configuration ---
const CONFIG = {
    nodeCount: 150,
    connectionDistance: 15,
    pulseSpeed: 0.2, // Slowed down slightly
    pulseColor: new THREE.Vector3(0.0, 1.0, 1.0), // Cyan
    nodeColor: new THREE.Color(0x0088ff),
    lineColor: new THREE.Color(0x004488),
    bloomStrength: 1.5,
    bloomRadius: 0.4,
    bloomThreshold: 0.1
};

// --- Scene Setup ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050505);
scene.fog = new THREE.FogExp2(0x050505, 0.02);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 0, 60);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.5;

// --- Post-processing ---
const renderScene = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.5, 0.4, 0.85);
bloomPass.threshold = CONFIG.bloomThreshold;
bloomPass.strength = CONFIG.bloomStrength;
bloomPass.radius = CONFIG.bloomRadius;

const composer = new EffectComposer(renderer);
composer.addPass(renderScene);
composer.addPass(bloomPass);

// --- Nodes ---
const geometry = new THREE.IcosahedronGeometry(0.5, 1);
const material = new THREE.MeshBasicMaterial({ color: CONFIG.nodeColor });
const nodesMesh = new THREE.InstancedMesh(geometry, material, CONFIG.nodeCount);
scene.add(nodesMesh);

const nodePositions = [];
const dummy = new THREE.Object3D();

for (let i = 0; i < CONFIG.nodeCount; i++) {
    const x = (Math.random() - 0.5) * 60;
    const y = (Math.random() - 0.5) * 60;
    const z = (Math.random() - 0.5) * 60;
    
    dummy.position.set(x, y, z);
    dummy.updateMatrix();
    nodesMesh.setMatrixAt(i, dummy.matrix);
    
    nodePositions.push(new THREE.Vector3(x, y, z));
}
nodesMesh.instanceMatrix.needsUpdate = true;

// --- Connections ---
const connections = [];
const lineMaterial = new THREE.LineBasicMaterial({
    color: CONFIG.lineColor,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    blending: THREE.AdditiveBlending
});

const lineGeometry = new THREE.BufferGeometry();
const linePositions = [];

for (let i = 0; i < CONFIG.nodeCount; i++) {
    for (let j = i + 1; j < CONFIG.nodeCount; j++) {
        const dist = nodePositions[i].distanceTo(nodePositions[j]);
        if (dist < CONFIG.connectionDistance) {
            connections.push({ from: i, to: j, dist: dist });
            linePositions.push(
                nodePositions[i].x, nodePositions[i].y, nodePositions[i].z,
                nodePositions[j].x, nodePositions[j].y, nodePositions[j].z
            );
        }
    }
}

lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
const lines = new THREE.LineSegments(lineGeometry, lineMaterial);
scene.add(lines);

// --- Pulses (ShaderMaterial) ---
const pulseCount = 300;
const pulseGeometry = new THREE.BufferGeometry();
const pulsePositions = new Float32Array(pulseCount * 3);
const pulseSizes = new Float32Array(pulseCount); // For size attribute
const activePulses = [];

// Initialize buffers
for(let i=0; i<pulseCount; i++) {
    pulsePositions[i*3] = 0;
    pulsePositions[i*3+1] = 0;
    pulsePositions[i*3+2] = 0;
    pulseSizes[i] = 0;
}

pulseGeometry.setAttribute('position', new THREE.BufferAttribute(pulsePositions, 3));
pulseGeometry.setAttribute('size', new THREE.BufferAttribute(pulseSizes, 1));

// Custom shader for pulses
const pulseShaderMaterial = new THREE.ShaderMaterial({
    uniforms: {
        color: { value: CONFIG.pulseColor }
    },
    vertexShader: `
        attribute float size;
        varying float vAlpha;
        void main() {
            vAlpha = size / 2.0; // Use size as proxy for alpha
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = size * (300.0 / -mvPosition.z);
            gl_Position = projectionMatrix * mvPosition;
        }
    `,
    fragmentShader: `
        uniform vec3 color;
        varying float vAlpha;
        void main() {
            // Circular particle
            vec2 coord = gl_PointCoord - vec2(0.5);
            if(length(coord) > 0.5) discard;
            
            // Soft edge
            float strength = 1.0 - (length(coord) * 2.0);
            strength = pow(strength, 1.5);
            
            gl_FragColor = vec4(color, strength * vAlpha);
        }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
});

const pulseSystem = new THREE.Points(pulseGeometry, pulseShaderMaterial);
scene.add(pulseSystem);

function spawnPulse(startNodeIndex) {
    const connectedIndices = [];
    for (let i = 0; i < connections.length; i++) {
        if (connections[i].from === startNodeIndex) {
            connectedIndices.push({ idx: i, dir: 1 });
        } else if (connections[i].to === startNodeIndex) {
            connectedIndices.push({ idx: i, dir: -1 });
        }
    }
    
    // Spawn pulses on connected lines
    connectedIndices.forEach(conn => {
        if (activePulses.length < pulseCount) {
            // Check if connection is not too long (optional optimization)
            activePulses.push({
                connectionIndex: conn.idx,
                direction: conn.dir,
                progress: 0,
                speed: CONFIG.pulseSpeed / connections[conn.idx].dist
            });
        }
    });
}

// Initial random pulses
setInterval(() => {
    const randomNode = Math.floor(Math.random() * CONFIG.nodeCount);
    spawnPulse(randomNode);
}, 300);

// --- Interaction ---
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

window.addEventListener('mousedown', (event) => {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    
    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObject(nodesMesh);
    
    if (intersects.length > 0) {
        const instanceId = intersects[0].instanceId;
        spawnPulse(instanceId);
        
        // Visual feedback
        const tempColor = new THREE.Color(0xffffff);
        nodesMesh.setColorAt(instanceId, tempColor);
        nodesMesh.instanceColor.needsUpdate = true;
        
        setTimeout(() => {
            nodesMesh.setColorAt(instanceId, CONFIG.nodeColor);
            nodesMesh.instanceColor.needsUpdate = true;
        }, 100);
    }
});

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
});

// --- Animation Loop ---
function animate() {
    requestAnimationFrame(animate);
    controls.update();
    
    // Update pulses
    // We rebuild the active list to filter finished pulses
    let writeIdx = 0;
    
    // Iterate backwards to allow safe removal if needed, though with filter approach it's different
    // Let's stick to the previous approach but being careful
    
    for (let i = activePulses.length - 1; i >= 0; i--) {
        const pulse = activePulses[i];
        pulse.progress += pulse.speed;
        
        if (pulse.progress >= 1) {
            // Pulse finished
            // Propagate probability
            if (Math.random() > 0.85) {
               // Logic for propagation could go here, but let's keep it simple to avoid explosion
            }
            activePulses.splice(i, 1);
            continue;
        }
        
        const conn = connections[pulse.connectionIndex];
        const start = nodePositions[conn.from];
        const end = nodePositions[conn.to];
        
        let t = pulse.progress;
        if (pulse.direction === -1) t = 1 - t;
        
        // Lerp
        const x = start.x + (end.x - start.x) * t;
        const y = start.y + (end.y - start.y) * t;
        const z = start.z + (end.z - start.z) * t;
        
        if (writeIdx < pulseCount) {
             pulsePositions[writeIdx * 3] = x;
             pulsePositions[writeIdx * 3 + 1] = y;
             pulsePositions[writeIdx * 3 + 2] = z;
             
             // Size fades in and out
             // sin(0..PI) goes 0->1->0
             pulseSizes[writeIdx] = Math.sin(pulse.progress * Math.PI) * 2.0; 
             
             writeIdx++;
        }
    }
    
    // Zero out remaining
    for (let i = writeIdx; i < pulseCount; i++) {
        pulseSizes[i] = 0;
    }
    
    pulseGeometry.attributes.position.needsUpdate = true;
    pulseGeometry.attributes.size.needsUpdate = true;
    
    composer.render();
}

animate();
