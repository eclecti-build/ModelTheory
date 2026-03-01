import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RGBShiftShader } from 'three/addons/shaders/RGBShiftShader.js';

// --- CONFIG ---
const PARTICLE_COUNT = 60000;
const RADIUS = 30;

// --- SCENE SETUP ---
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x000000, 0.02);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 80;

const renderer = new THREE.WebGLRenderer({ 
    antialias: false, 
    powerPreference: "high-performance",
    stencil: false,
    depth: false 
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setClearColor(0x000000, 0);
document.body.appendChild(renderer.domElement);

// --- GEOMETRY DATA GENERATION ---
const posSphere = new Float32Array(PARTICLE_COUNT * 3);
const posCube = new Float32Array(PARTICLE_COUNT * 3);
const posTorus = new Float32Array(PARTICLE_COUNT * 3);
const colors = new Float32Array(PARTICLE_COUNT * 3);

const colorPalette = [
    new THREE.Color(0x00ffff), // Cyan
    new THREE.Color(0xff00ff), // Magenta
    new THREE.Color(0x4444ff), // Blue
    new THREE.Color(0xffffff)  // White
];

for (let i = 0; i < PARTICLE_COUNT; i++) {
    const i3 = i * 3;

    // 1. SPHERE (Galaxy spiral variation)
    const r = Math.random() * RADIUS;
    const spin = r * 0.2;
    const theta = Math.random() * Math.PI * 2 + spin;
    const phi = (Math.random() - 0.5) * Math.PI; // Flat-ish
    
    // Standard Sphere for morphing target
    const u = Math.random();
    const v = Math.random();
    const thetaS = 2 * Math.PI * u;
    const phiS = Math.acos(2 * v - 1);
    posSphere[i3] = RADIUS * Math.sin(phiS) * Math.cos(thetaS);
    posSphere[i3+1] = RADIUS * Math.sin(phiS) * Math.sin(thetaS);
    posSphere[i3+2] = RADIUS * Math.cos(phiS);

    // 2. CUBE (scattered voxels)
    const side = RADIUS * 1.5;
    posCube[i3] = (Math.random() - 0.5) * side;
    posCube[i3+1] = (Math.random() - 0.5) * side;
    posCube[i3+2] = (Math.random() - 0.5) * side;

    // 3. TORUS (Knot)
    const t = Math.random() * Math.PI * 2;
    const p = Math.random() * Math.PI * 2;
    const R = RADIUS * 0.8;
    const rr = RADIUS * 0.3;
    posTorus[i3] = (R + rr * Math.cos(p)) * Math.cos(t);
    posTorus[i3+1] = (R + rr * Math.cos(p)) * Math.sin(t);
    posTorus[i3+2] = rr * Math.sin(p);

    // COLOR
    const col = colorPalette[Math.floor(Math.random() * colorPalette.length)];
    colors[i3] = col.r;
    colors[i3+1] = col.g;
    colors[i3+2] = col.b;
}

// --- SHADER MATERIAL ---
const vertexShader = `
    uniform float uTime;
    uniform float uMix;
    uniform float uShapeState; // 0=Sphere->Cube, 1=Cube->Torus, 2=Torus->Sphere
    uniform vec3 uMouse;
    uniform float uDisrupt;
    uniform vec2 uResolution;

    attribute vec3 positionTarget1;
    attribute vec3 positionTarget2;
    attribute vec3 color;

    varying vec3 vColor;
    varying float vAlpha;

    // Simplex Noise (Ashima Arts)
    vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec4 permute(vec4 x) { return mod289(((x*34.0)+1.0)*x); }
    vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
    float snoise(vec3 v) {
        const vec2  C = vec2(1.0/6.0, 1.0/3.0) ;
        const vec4  D = vec4(0.0, 0.5, 1.0, 2.0);
        vec3 i  = floor(v + dot(v, C.yyy) );
        vec3 x0 = v - i + dot(i, C.xxx) ;
        vec3 g = step(x0.yzx, x0.xyz);
        vec3 l = 1.0 - g;
        vec3 i1 = min( g.xyz, l.zxy );
        vec3 i2 = max( g.xyz, l.zxy );
        vec3 x1 = x0 - i1 + C.xxx;
        vec3 x2 = x0 - i2 + C.yyy; // 2.0*C.x = 1/3 = C.y
        vec3 x3 = x0 - D.yyy;      // -1.0+3.0*C.x = -0.5 = -D.y
        i = mod289(i);
        vec4 p = permute( permute( permute(
                i.z + vec4(0.0, i1.z, i2.z, 1.0 ))
                + i.y + vec4(0.0, i1.y, i2.y, 1.0 ))
                + i.x + vec4(0.0, i1.x, i2.x, 1.0 ));
        float n_ = 0.142857142857; // 1.0/7.0
        vec3  ns = n_ * D.wyz - D.xzx;
        vec4 j = p - 49.0 * floor(p * ns.z * ns.z);  //  mod(p,7*7)
        vec4 x_ = floor(j * ns.z);
        vec4 y_ = floor(j - 7.0 * x_ );    // mod(j,N)
        vec4 x = x_ *ns.x + ns.yyyy;
        vec4 y = y_ *ns.x + ns.yyyy;
        vec4 h = 1.0 - abs(x) - abs(y);
        vec4 b0 = vec4( x.xy, y.xy );
        vec4 b1 = vec4( x.zw, y.zw );
        vec4 s0 = floor(b0)*2.0 + 1.0;
        vec4 s1 = floor(b1)*2.0 + 1.0;
        vec4 sh = -step(h, vec4(0.0));
        vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy ;
        vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww ;
        vec3 p0 = vec3(a0.xy,h.x);
        vec3 p1 = vec3(a0.zw,h.y);
        vec3 p2 = vec3(a1.xy,h.z);
        vec3 p3 = vec3(a1.zw,h.w);
        vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
        p0 *= norm.x;
        p1 *= norm.y;
        p2 *= norm.z;
        p3 *= norm.w;
        vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
        m = m * m;
        return 42.0 * dot( m*m, vec4( dot(p0,x0), dot(p1,x1),
                                        dot(p2,x2), dot(p3,x3) ) );
    }

    void main() {
        vColor = color;

        // Shape Interpolation
        vec3 pos1, pos2;
        if (uShapeState < 1.0) {
            pos1 = position; // Sphere
            pos2 = positionTarget1; // Cube
        } else if (uShapeState < 2.0) {
            pos1 = positionTarget1; // Cube
            pos2 = positionTarget2; // Torus
        } else {
            pos1 = positionTarget2; // Torus
            pos2 = position; // Sphere
        }
        
        vec3 mixedPos = mix(pos1, pos2, uMix);

        // Noise Field
        float noiseVal = snoise(vec3(mixedPos.x * 0.05, mixedPos.y * 0.05, uTime * 0.2));
        
        // Mouse Repulsion
        // Project mixedPos to screen space roughly to check mouse distance
        // Actually better to do in 3D: assume mouse is a line from camera
        // For this effect, we passed a 3D point "uMouse" which is the mouse projected onto the Z=0 plane (or near particle center)
        
        float dist = distance(mixedPos, uMouse);
        float repel = smoothstep(20.0, 0.0, dist);
        
        // Disruption Effect
        vec3 noiseOffset = vec3(
            snoise(vec3(mixedPos.x, uTime, 0.0)),
            snoise(vec3(mixedPos.y, uTime, 1.0)),
            snoise(vec3(mixedPos.z, uTime, 2.0))
        );
        
        vec3 finalPos = mixedPos + (normal * repel * 15.0); // Push away
        finalPos += noiseOffset * uDisrupt * 10.0; // Glitch shake
        finalPos += noiseOffset * noiseVal * 2.0; // Ambient breathing

        // Rotate whole system slowly
        float angle = uTime * 0.1;
        float s = sin(angle);
        float c = cos(angle);
        mat2 rot = mat2(c, -s, s, c);
        finalPos.xz = rot * finalPos.xz;

        vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        // Size attenuation
        float pSize = 150.0;
        gl_PointSize = (pSize / -mvPosition.z);
        
        // Vary alpha based on noise
        vAlpha = 0.5 + 0.5 * noiseVal;
    }
`;

const fragmentShader = `
    varying vec3 vColor;
    varying float vAlpha;
    
    void main() {
        // Circular soft particle
        vec2 center = gl_PointCoord - 0.5;
        float dist = length(center);
        if (dist > 0.5) discard;
        
        float alpha = (1.0 - smoothstep(0.1, 0.5, dist)) * vAlpha;
        
        gl_FragColor = vec4(vColor, alpha);
    }
`;

// --- MESH CREATION ---
const geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', new THREE.BufferAttribute(posSphere, 3));
geometry.setAttribute('positionTarget1', new THREE.BufferAttribute(posCube, 3));
geometry.setAttribute('positionTarget2', new THREE.BufferAttribute(posTorus, 3));
geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

const material = new THREE.ShaderMaterial({
    uniforms: {
        uTime: { value: 0 },
        uMix: { value: 0 },
        uShapeState: { value: 0 },
        uMouse: { value: new THREE.Vector3(0, 0, 0) },
        uDisrupt: { value: 0 },
        uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) }
    },
    vertexShader: vertexShader,
    fragmentShader: fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
});

const points = new THREE.Points(geometry, material);
scene.add(points);

// --- POST PROCESSING ---
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.5, 0.4, 0.85);
bloomPass.threshold = 0;
bloomPass.strength = 1.5;
bloomPass.radius = 0.8;
composer.addPass(bloomPass);

const rgbShift = new ShaderPass(RGBShiftShader);
rgbShift.uniforms['amount'].value = 0.001;
composer.addPass(rgbShift);

// --- ANIMATION STATE ---
const mouse = new THREE.Vector2();
const targetMouse = new THREE.Vector3();
let shapeState = 0; // 0->1, 1->2, 2->0
let mixVal = 0;
let transitioning = false;
let disruption = 0;

// Mouse tracking
document.addEventListener('mousemove', (e) => {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;

    // Project mouse to 3D plane for shader interaction
    const vec = new THREE.Vector3(mouse.x, mouse.y, 0.5);
    vec.unproject(camera);
    const dir = vec.sub(camera.position).normalize();
    const distance = -camera.position.z / dir.z;
    targetMouse.copy(camera.position).add(dir.multiplyScalar(distance));
    
    // Add disruption on fast movement
    disruption = Math.min(disruption + 0.02, 1.0);
});

// Click to shape shift
document.addEventListener('click', () => {
    if (!transitioning) {
        transitioning = true;
        // Trigger a glitch
        rgbShift.uniforms['amount'].value = 0.05;
        setTimeout(() => {
            rgbShift.uniforms['amount'].value = 0.001;
        }, 100);
    }
});

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
    material.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
});

// --- AUDIO (Generative Drone) ---
// Simple oscillator drone that reacts to disruption
let audioContext;
let oscillator;
let gainNode;

function initAudio() {
    if (audioContext) return;
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    oscillator = audioContext.createOscillator();
    gainNode = audioContext.createGain();
    
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(110, audioContext.currentTime); // Low A
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    gainNode.gain.setValueAtTime(0, audioContext.currentTime);
    oscillator.start();
}

document.addEventListener('click', initAudio, { once: true });

// --- LOOP ---
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);

    const time = clock.getElapsedTime();
    
    // Update uniforms
    material.uniforms.uTime.value = time;
    material.uniforms.uMouse.value.lerp(targetMouse, 0.1);
    
    // Camera Parallax
    camera.position.x += (mouse.x * 10 - camera.position.x) * 0.05;
    camera.position.y += (mouse.y * 10 - camera.position.y) * 0.05;
    camera.lookAt(scene.position);

    // Shape Transition Logic
    if (transitioning) {
        mixVal += 0.01;
        if (mixVal >= 1.0) {
            mixVal = 0.0;
            shapeState = (shapeState + 1) % 3;
            material.uniforms.uShapeState.value = shapeState;
            transitioning = false;
        }
    }
    material.uniforms.uMix.value = mixVal;

    // Disruption Decay
    disruption *= 0.95;
    material.uniforms.uDisrupt.value = disruption;

    // Random Glitches
    if (Math.random() > 0.99) {
        rgbShift.uniforms['amount'].value = 0.01;
    } else if (rgbShift.uniforms['amount'].value > 0.001) {
        rgbShift.uniforms['amount'].value *= 0.9;
    }

    // Audio Update
    if (audioContext && gainNode) {
        const targetVol = 0.1 + (disruption * 0.2);
        gainNode.gain.setTargetAtTime(targetVol, audioContext.currentTime, 0.1);
        
        const targetFreq = 110 + (disruption * 55) + (mixVal * 20);
        oscillator.frequency.setTargetAtTime(targetFreq, audioContext.currentTime, 0.1);
    }

    composer.render();
}

animate();
