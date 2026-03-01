import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// Physics
class ParticleSystem {
    constructor() {
        this.particles = [];
        this.constraints = [];
        this.gravity = new THREE.Vector3(0, 0, 0); // Zero gravity
        this.drag = 0.96; // Higher drag for underwater feel
        this.bounce = 0.8;
    }

    addParticle(x, y, z, fixed = false) {
        const p = {
            id: this.particles.length,
            pos: new THREE.Vector3(x, y, z),
            oldPos: new THREE.Vector3(x, y, z),
            acc: new THREE.Vector3(0, 0, 0),
            fixed: fixed,
            mass: 1.0
        };
        this.particles.push(p);
        return p;
    }

    addConstraint(p1, p2, stiffness = 0.1) { // Lower stiffness for "elastic" feel
        const dist = p1.pos.distanceTo(p2.pos);
        const c = {
            p1: p1,
            p2: p2,
            restLength: dist,
            stiffness: stiffness
        };
        this.constraints.push(c);
        return c;
    }

    update() {
        // Integrate
        for (const p of this.particles) {
            if (p.fixed) continue;

            const vel = p.pos.clone().sub(p.oldPos).multiplyScalar(this.drag);
            p.oldPos.copy(p.pos);
            p.pos.add(vel).add(p.acc);
            
            // Bounds (Soft)
            if (p.pos.y < -15) { p.pos.y = -15; p.oldPos.y = p.pos.y + vel.y * this.bounce; }
            if (p.pos.y > 15) { p.pos.y = 15; p.oldPos.y = p.pos.y + vel.y * this.bounce; }
            if (p.pos.x < -20) { p.pos.x = -20; p.oldPos.x = p.pos.x + vel.x * this.bounce; }
            if (p.pos.x > 20) { p.pos.x = 20; p.oldPos.x = p.pos.x + vel.x * this.bounce; }
            if (p.pos.z < -15) { p.pos.z = -15; p.oldPos.z = p.pos.z + vel.z * this.bounce; }
            if (p.pos.z > 10) { p.pos.z = 10; p.oldPos.z = p.pos.z + vel.z * this.bounce; }
            
            p.acc.set(0, 0, 0); // Reset acceleration
        }

        // Constraints
        for (let i = 0; i < 3; i++) { // Iterations
            for (const c of this.constraints) {
                const diff = c.p1.pos.clone().sub(c.p2.pos);
                const currentDist = diff.length();
                if (currentDist === 0) continue; 
                
                const error = (currentDist - c.restLength) / currentDist;
                const correction = diff.multiplyScalar(error * 0.5 * c.stiffness);

                if (!c.p1.fixed) c.p1.pos.sub(correction);
                if (!c.p2.fixed) c.p2.pos.add(correction);
            }
        }
    }
}

// Audio
const AudioContext = window.AudioContext || window.webkitAudioContext;
let audioCtx;
let masterGain;

function initAudio() {
    if (audioCtx) return;
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.2;
    masterGain.connect(audioCtx.destination);
    
    // Reverb
    const convolver = audioCtx.createConvolver();
    const rate = audioCtx.sampleRate;
    const length = rate * 2.5;
    const impulse = audioCtx.createBuffer(2, length, rate);
    for (let c = 0; c < 2; c++) {
        const channel = impulse.getChannelData(c);
        for (let i = 0; i < length; i++) {
            channel[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2);
        }
    }
    convolver.buffer = impulse;
    
    const wetGain = audioCtx.createGain();
    wetGain.gain.value = 0.5;
    masterGain.connect(wetGain);
    wetGain.connect(convolver);
    convolver.connect(audioCtx.destination);
    
    document.getElementById('status').innerText = "Audio Active";
}

function playPluck(freq, velocity) {
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();

    // Clamp
    freq = Math.max(100, Math.min(freq, 2000));
    velocity = Math.min(velocity, 1.0);

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();

    osc.type = 'triangle'; // Softer than saw
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    
    // Pluck envelope
    gain.gain.setValueAtTime(0, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(velocity, audioCtx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 2.0);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 3, audioCtx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(freq * 0.5, audioCtx.currentTime + 0.5);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc.start();
    osc.stop(audioCtx.currentTime + 2.1);
}


// Scene
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x000000, 0.02);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 20;

const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

// Post Processing
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.5, 0.4, 0.85);
bloomPass.threshold = 0.1;
bloomPass.strength = 1.5;
bloomPass.radius = 0.5;
composer.addPass(bloomPass);

// System
const system = new ParticleSystem();
const maxConstraints = 5000;
const geometry = new THREE.BufferGeometry();
const positions = new Float32Array(maxConstraints * 2 * 3); // 2 points * 3 coords
geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

const material = new THREE.LineBasicMaterial({ 
    color: 0x00ffff,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending
});

const linesMesh = new THREE.LineSegments(geometry, material);
linesMesh.frustumCulled = false;
scene.add(linesMesh);

// State
let isDragging = false;
let lastParticle = null;
const mouse = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
const planeZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0); 

// Input
window.addEventListener('mousedown', (e) => {
    initAudio();
    isDragging = true;
    lastParticle = null; // Start new chain
    createParticleAtMouse(e);
});

window.addEventListener('mouseup', () => {
    isDragging = false;
    lastParticle = null;
});

window.addEventListener('mousemove', (e) => {
    // Update mouse vector
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;

    if (isDragging) {
        if (e.buttons === 1) { // Left drag
            createParticleAtMouse(e);
        } else if (e.buttons === 2) { // Right drag
            cutStringsAtMouse(e);
        }
    } else {
        strumStringsAtMouse(e);
    }
});

window.addEventListener('contextmenu', e => e.preventDefault());

function getMousePos(e) {
    raycaster.setFromCamera(mouse, camera);
    const target = new THREE.Vector3();
    raycaster.ray.intersectPlane(planeZ, target);
    return target;
}

function createParticleAtMouse(e) {
    const pos = getMousePos(e);
    if (!pos) return;
    
    // Add randomness for "weave" depth
    pos.z = (Math.random() - 0.5) * 5; 

    // Don't add if too close to last
    if (lastParticle && lastParticle.pos.distanceTo(pos) < 0.5) return;

    const p = system.addParticle(pos.x, pos.y, pos.z, false);
    
    if (lastParticle) {
        system.addConstraint(lastParticle, p, 0.2); // Loose string
    }
    
    lastParticle = p;
}

function cutStringsAtMouse(e) {
    const pos = getMousePos(e);
    if(!pos) return;
    
    // Simple implementation: remove constraints if midpoint is close
    // Note: iterating backwards to splice safely
    for (let i = system.constraints.length - 1; i >= 0; i--) {
        const c = system.constraints[i];
        const mid = c.p1.pos.clone().add(c.p2.pos).multiplyScalar(0.5);
        // Project to XY for cutting
        const dist = Math.sqrt(Math.pow(mid.x - pos.x, 2) + Math.pow(mid.y - pos.y, 2));
        
        if (dist < 2.0) {
            system.constraints.splice(i, 1);
            if(Math.random() > 0.5) playPluck(800 + Math.random()*400, 0.5);
        }
    }
}

function strumStringsAtMouse(e) {
    const pos = getMousePos(e);
    if (!pos) return;

    for (const c of system.constraints) {
        const mid = c.p1.pos.clone().add(c.p2.pos).multiplyScalar(0.5);
        const dist = mid.distanceTo(pos);
        
        if (dist < 3.0) {
            // Apply force
            const force = mid.clone().sub(pos).normalize().multiplyScalar(0.05 * (3.0 - dist));
            // Add some noise
            force.x += (Math.random()-0.5) * 0.01;
            force.y += (Math.random()-0.5) * 0.01;
            
            if (!c.p1.fixed) c.p1.acc.add(force);
            if (!c.p2.fixed) c.p2.acc.add(force);
            
            // Check velocity for sound
            const v1 = c.p1.pos.clone().sub(c.p1.oldPos).length();
            const v2 = c.p2.pos.clone().sub(c.p2.oldPos).length();
            const totalVel = (v1 + v2) * 100;

            if (totalVel > 0.8 && Math.random() > 0.95) { // Debounce
                const freq = 600 / (c.restLength + 0.1); 
                playPluck(freq, Math.min(totalVel, 1.0));
            }
        }
    }
}

function updateLines() {
    const arr = linesMesh.geometry.attributes.position.array;
    let idx = 0;
    
    // Only draw constraints
    const maxIdx = arr.length;
    for (const c of system.constraints) {
        if (idx + 6 > maxIdx) break;
        
        arr[idx++] = c.p1.pos.x;
        arr[idx++] = c.p1.pos.y;
        arr[idx++] = c.p1.pos.z;
        
        arr[idx++] = c.p2.pos.x;
        arr[idx++] = c.p2.pos.y;
        arr[idx++] = c.p2.pos.z;
    }
    
    linesMesh.geometry.setDrawRange(0, idx / 3); // vertex count
    linesMesh.geometry.attributes.position.needsUpdate = true;
}

// Loop
function animate() {
    requestAnimationFrame(animate);
    
    system.update();
    updateLines();
    
    // Camera float
    const time = Date.now() * 0.0005;
    camera.position.x = Math.sin(time) * 5;
    camera.position.y = Math.cos(time * 0.7) * 5;
    camera.lookAt(0, 0, 0);

    // Color cycle
    const hue = (time * 0.1) % 1;
    material.color.setHSL(hue, 1.0, 0.5);

    composer.render();
}

// Resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
});

// Initial seed
for(let i=0; i<5; i++) {
    const x = (Math.random() - 0.5) * 10;
    const y = (Math.random() - 0.5) * 10;
    const z = (Math.random() - 0.5) * 5;
    // system.addParticle(x, y, z);
}

animate();
