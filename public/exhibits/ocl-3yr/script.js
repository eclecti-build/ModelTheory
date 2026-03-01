import * as THREE from 'three';

// --- Configuration ---
const CONFIG = {
    bgColor: 0xf0f2f5,
    fogColor: 0xf0f2f5, // Match background for seamless infinite look
    fogDensity: 0.002,
    cameraFov: 45,
    cameraNear: 0.1,
    cameraFar: 1000,
    ambientLightIntensity: 0.6,
    directionalLightIntensity: 1.2,
    objectCount: 25,
    glassTransmission: 0.95,
    glassThickness: 1.5,
    glassRoughness: 0.05,
    glassIor: 1.5,
    colors: [0xa8e6cf, 0xdcedc1, 0xffd3b6, 0xffaaa5, 0xff8b94, 0x81ecec, 0x74b9ff, 0xa29bfe]
};

// --- Globals ---
let scene, camera, renderer;
let objects = [];
let raycaster, mouse;
let time = 0;
let audioContext;
let masterGain;

// --- Init ---
function init() {
    const container = document.getElementById('canvas-container');
    const loading = document.getElementById('loading');

    // Scene
    scene = new THREE.Scene();
    scene.background = new THREE.Color(CONFIG.bgColor);
    scene.fog = new THREE.FogExp2(CONFIG.fogColor, CONFIG.fogDensity);

    // Camera
    camera = new THREE.PerspectiveCamera(CONFIG.cameraFov, window.innerWidth / window.innerHeight, CONFIG.cameraNear, CONFIG.cameraFar);
    camera.position.set(0, 0, 40);

    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Lights
    setupLights();

    // Objects
    createObjects();

    // Interaction
    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();

    // Events
    window.addEventListener('resize', onWindowResize);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('click', onClick);

    // Animation Loop
    loading.style.opacity = 0;
    setTimeout(() => loading.remove(), 500);
    animate();
}

function setupLights() {
    const ambientLight = new THREE.AmbientLight(0xffffff, CONFIG.ambientLightIntensity);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, CONFIG.directionalLightIntensity);
    dirLight.position.set(10, 20, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 50;
    scene.add(dirLight);

    const pointLight = new THREE.PointLight(0xff9999, 0.5);
    pointLight.position.set(-10, -10, 5);
    scene.add(pointLight);
}

function createObjects() {
    const geometries = [
        new THREE.IcosahedronGeometry(1, 0),
        new THREE.TorusKnotGeometry(0.6, 0.2, 100, 16),
        new THREE.OctahedronGeometry(1),
        new THREE.TetrahedronGeometry(1),
        new THREE.SphereGeometry(0.8, 32, 32)
    ];

    for (let i = 0; i < CONFIG.objectCount; i++) {
        const geometry = geometries[Math.floor(Math.random() * geometries.length)];
        const color = CONFIG.colors[Math.floor(Math.random() * CONFIG.colors.length)];

        const material = new THREE.MeshPhysicalMaterial({
            color: color,
            metalness: 0,
            roughness: CONFIG.glassRoughness,
            transmission: CONFIG.glassTransmission,
            thickness: CONFIG.glassThickness,
            ior: CONFIG.glassIor,
            clearcoat: 1.0,
            clearcoatRoughness: 0.1,
            side: THREE.DoubleSide
        });

        const mesh = new THREE.Mesh(geometry, material);

        // Random Position
        mesh.position.x = (Math.random() - 0.5) * 30;
        mesh.position.y = (Math.random() - 0.5) * 20;
        mesh.position.z = (Math.random() - 0.5) * 15;

        // Random Rotation Speed
        mesh.userData = {
            rotSpeed: {
                x: (Math.random() - 0.5) * 0.02,
                y: (Math.random() - 0.5) * 0.02,
                z: (Math.random() - 0.5) * 0.02
            },
            floatSpeed: (Math.random() * 0.005) + 0.002,
            floatOffset: Math.random() * Math.PI * 2,
            originalY: mesh.position.y
        };

        mesh.castShadow = true;
        mesh.receiveShadow = true;

        scene.add(mesh);
        objects.push(mesh);
    }
}

// --- Interaction ---
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function onMouseMove(event) {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    // Subtle camera parallax
    const targetX = mouse.x * 2;
    const targetY = mouse.y * 2;
    
    // Smoothly interpolate camera position (simple approach)
    camera.position.x += (targetX - camera.position.x) * 0.05;
    camera.position.y += (targetY - camera.position.y) * 0.05;
    camera.lookAt(scene.position);
}

function onClick(event) {
    // Initialize Audio Context on first user interaction
    if (!audioContext) {
        initAudio();
    } else if (audioContext.state === 'suspended') {
        audioContext.resume();
    }

    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(objects);

    if (intersects.length > 0) {
        const object = intersects[0].object;
        
        // Visual Feedback: Spin faster temporarily
        object.userData.rotSpeed.x *= 5;
        object.userData.rotSpeed.y *= 5;
        
        // Reset speed after a delay
        setTimeout(() => {
            object.userData.rotSpeed.x /= 5;
            object.userData.rotSpeed.y /= 5;
        }, 500);

        // Play Sound
        playSound(object);
    }
}

// --- Audio ---
function initAudio() {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioContext.createGain();
    masterGain.gain.value = 0.3; // Lower master volume
    masterGain.connect(audioContext.destination);
}

function playSound(object) {
    if (!audioContext) return;

    const osc = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    // Determine pitch based on object color or size (simple random for now, constrained to scale)
    // Pentatonic scale frequencies (approximate)
    const scale = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25]; 
    const freq = scale[Math.floor(Math.random() * scale.length)];
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, audioContext.currentTime);

    // Envelope
    gainNode.gain.setValueAtTime(0, audioContext.currentTime);
    gainNode.gain.linearRampToValueAtTime(0.5, audioContext.currentTime + 0.05); // Attack
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 2.0); // Release

    // Reverb-ish effect using delay
    const delay = audioContext.createDelay();
    delay.delayTime.value = 0.3;
    const delayGain = audioContext.createGain();
    delayGain.gain.value = 0.4;

    osc.connect(gainNode);
    gainNode.connect(masterGain);
    
    // Delay path
    gainNode.connect(delay);
    delay.connect(delayGain);
    delayGain.connect(delay); // Feedback loop
    delay.connect(masterGain);

    osc.start();
    osc.stop(audioContext.currentTime + 2.5);
}


// --- Animation ---
function animate() {
    requestAnimationFrame(animate);

    time += 0.01;

    objects.forEach(mesh => {
        // Rotate
        mesh.rotation.x += mesh.userData.rotSpeed.x;
        mesh.rotation.y += mesh.userData.rotSpeed.y;
        mesh.rotation.z += mesh.userData.rotSpeed.z;

        // Float
        mesh.position.y = mesh.userData.originalY + Math.sin(time * mesh.userData.floatSpeed + mesh.userData.floatOffset) * 0.5;
    });

    renderer.render(scene, camera);
}

// Start
init();
