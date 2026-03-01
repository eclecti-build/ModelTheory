import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// --- Configuration ---
const CONFIG = {
    color1: 0xffffff,
    color2: 0xe0f2fe, // Sky 100
    color3: 0xfce7f3, // Pink 100
};

// --- Setup ---
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xfafafa); // Very light grey
scene.fog = new THREE.Fog(0xfafafa, 5, 30);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 8, 8);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 5;
controls.maxDistance = 20;
controls.enablePan = false;
controls.maxPolarAngle = Math.PI / 2 - 0.2;

// --- Interaction Plane (Invisible) ---
// We use a low-poly plane for efficient raycasting
const hitGeometry = new THREE.PlaneGeometry(15, 15, 1, 1);
hitGeometry.rotateX(-Math.PI / 2);
const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
const hitMesh = new THREE.Mesh(hitGeometry, hitMaterial);
scene.add(hitMesh);

// --- Visual Plane (High Poly) ---
const geometry = new THREE.PlaneGeometry(12, 12, 128, 128); // 128x128 is sufficient
geometry.rotateX(-Math.PI / 2);

// Shader Code
const vertexShader = `
    varying vec2 vUv;
    varying float vElevation;

    uniform float uTime;
    uniform vec2 uMouse;
    uniform float uHoverState;

    // Simplex Noise
    vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }
    float snoise(vec2 v){
        const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                 -0.577350269189626, 0.024390243902439);
        vec2 i  = floor(v + dot(v, C.yy) );
        vec2 x0 = v -   i + dot(i, C.xx);
        vec2 i1;
        i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec4 x12 = x0.xyxy + C.xxzz;
        x12.xy -= i1;
        i = mod(i, 289.0);
        vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 ))
        + i.x + vec3(0.0, i1.x, 1.0 ));
        vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
        m = m*m ;
        m = m*m ;
        vec3 x = 2.0 * fract(p * C.www) - 1.0;
        vec3 h = abs(x) - 0.5;
        vec3 ox = floor(x + 0.5);
        vec3 a0 = x - ox;
        m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );
        vec3 g;
        g.x  = a0.x  * x0.x  + h.x  * x0.y;
        g.yz = a0.yz * x12.xz + h.yz * x12.yw;
        return 130.0 * dot(m, g);
    }

    void main() {
        vUv = uv;
        
        // Large slow waves
        float elevation = snoise(uv * 2.0 + vec2(uTime * 0.1)) * 0.4;
        
        // Detail waves
        elevation += snoise(uv * 6.0 - vec2(uTime * 0.15)) * 0.1;

        // Interaction ripple
        float dist = distance(uv, uMouse);
        // Create a wave ring that moves outward from mouse
        float ripple = sin(dist * 15.0 - uTime * 3.0) * exp(-dist * 2.0) * uHoverState;
        
        elevation += ripple * 0.25;

        vElevation = elevation;

        vec3 newPos = position;
        newPos.y += elevation;
        
        gl_Position = projectionMatrix * modelViewMatrix * vec4(newPos, 1.0);
    }
`;

const fragmentShader = `
    varying vec2 vUv;
    varying float vElevation;

    uniform vec3 uColor1;
    uniform vec3 uColor2;
    uniform vec3 uColor3;

    void main() {
        // Map elevation to color
        float mixStrength = (vElevation + 0.4) * 1.2;
        mixStrength = clamp(mixStrength, 0.0, 1.0);
        
        // Gradient: Color1 -> Color2 -> Color3
        vec3 color = mix(uColor1, uColor2, smoothstep(0.0, 0.6, mixStrength));
        color = mix(color, uColor3, smoothstep(0.6, 1.0, mixStrength));
        
        // Add subtle noise grain to prevent banding
        float noise = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453);
        color += (noise - 0.5) * 0.02;

        gl_FragColor = vec4(color, 1.0);
    }
`;

const material = new THREE.ShaderMaterial({
    vertexShader: vertexShader,
    fragmentShader: fragmentShader,
    uniforms: {
        uTime: { value: 0 },
        uMouse: { value: new THREE.Vector2(0.5, 0.5) },
        uHoverState: { value: 0 },
        uColor1: { value: new THREE.Color(CONFIG.color1) },
        uColor2: { value: new THREE.Color(CONFIG.color2) },
        uColor3: { value: new THREE.Color(CONFIG.color3) }
    },
    side: THREE.DoubleSide
});

const mesh = new THREE.Mesh(geometry, material);
scene.add(mesh);

// --- Interaction Logic ---
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
const targetMouse = new THREE.Vector2(0.5, 0.5);
let isHovering = false;
let currentHoverState = 0;

function updateMouse(x, y) {
    mouse.x = (x / window.innerWidth) * 2 - 1;
    mouse.y = -(y / window.innerHeight) * 2 + 1;
}

window.addEventListener('mousemove', (e) => {
    updateMouse(e.clientX, e.clientY);
});

// Touch support
window.addEventListener('touchmove', (e) => {
    if (e.touches.length > 0) {
        updateMouse(e.touches[0].clientX, e.touches[0].clientY);
    }
}, { passive: false });

window.addEventListener('touchstart', (e) => {
    if (e.touches.length > 0) {
        updateMouse(e.touches[0].clientX, e.touches[0].clientY);
    }
}, { passive: false });


// --- Animation Loop ---
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);

    const elapsedTime = clock.getElapsedTime();

    // Raycast every frame for updated hover state
    raycaster.setFromCamera(mouse, camera);
    // Raycast against the HIT MESH (efficient)
    const intersects = raycaster.intersectObject(hitMesh);

    if (intersects.length > 0) {
        isHovering = true;
        const uv = intersects[0].uv;
        targetMouse.copy(uv);
    } else {
        isHovering = false;
    }

    // Smoothly update uniforms
    // Lerp hover state
    const targetHoverState = isHovering ? 1.0 : 0.0;
    currentHoverState = THREE.MathUtils.lerp(currentHoverState, targetHoverState, 0.05);
    
    // Lerp mouse uniform
    material.uniforms.uMouse.value.lerp(targetMouse, 0.1);
    material.uniforms.uHoverState.value = currentHoverState;
    material.uniforms.uTime.value = elapsedTime;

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
