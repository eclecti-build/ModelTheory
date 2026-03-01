import * as THREE from 'three';

let camera, scene, renderer;
let geometry, material, mesh;
let ambientLight, directionalLight, pointLight;
let mouse = new THREE.Vector2();
let clock = new THREE.Clock();

let audioContext;
let oscillator;
let gainNode;
let isAudioInitialized = false;

const params = {
    breathingSpeed: 1.0,
    baseScale: 1.0,
    amplitude: 0.2,
    rotationSpeed: 0.005
};

init();
animate();

function init() {
    // Scene setup
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf0f8ff); // AliceBlue
    scene.fog = new THREE.Fog(0xf0f8ff, 8, 25);

    // Camera setup
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.z = 5;

    // Geometry - Icosahedron with some detail
    geometry = new THREE.IcosahedronGeometry(2, 1); 
    
    // Material - MeshStandardMaterial for lighting response
    material = new THREE.MeshStandardMaterial({
        color: 0x87cefa, // LightSkyBlue
        roughness: 0.4,
        metalness: 0.1,
        flatShading: true, // Faceted look
    });

    mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    // Wireframe overlay for technical aesthetic
    const wireframeGeometry = new THREE.WireframeGeometry(geometry);
    const wireframeMaterial = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3 });
    const wireframe = new THREE.LineSegments(wireframeGeometry, wireframeMaterial);
    mesh.add(wireframe);


    // Lighting
    ambientLight = new THREE.AmbientLight(0xffffff, 0.7); // Soft white light
    scene.add(ambientLight);

    directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(5, 5, 5);
    scene.add(directionalLight);

    pointLight = new THREE.PointLight(0xff69b4, 0.5, 100); // Pinkish secondary light
    pointLight.position.set(-5, -5, 5);
    scene.add(pointLight);


    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // Limit pixel ratio for performance
    
    const container = document.getElementById('canvas-container');
    if (container) {
        container.appendChild(renderer.domElement);
    } else {
        document.body.appendChild(renderer.domElement);
    }

    // Event listeners
    window.addEventListener('resize', onWindowResize);
    document.addEventListener('mousemove', onDocumentMouseMove);
    document.addEventListener('click', handleInteraction);
}

function handleInteraction() {
    if (!isAudioInitialized) {
        initAudio();
    } else {
        toggleAudio();
    }
}

function initAudio() {
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioContext = new AudioContext();
        
        oscillator = audioContext.createOscillator();
        oscillator.type = 'sine';
        oscillator.frequency.value = 220; // A3 base

        gainNode = audioContext.createGain();
        gainNode.gain.value = 0; // Start silent, ramp up in animate

        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);

        oscillator.start();
        isAudioInitialized = true;
        
        // Fade out hint
        const hint = document.getElementById('interaction-hint');
        if(hint) hint.style.opacity = '0';

    } catch (e) {
        console.error('Web Audio API not supported', e);
    }
}

function toggleAudio() {
    if (!audioContext) return;
    
    if (audioContext.state === 'suspended') {
        audioContext.resume();
    } else if (audioContext.state === 'running') {
        audioContext.suspend();
    }
}


function onDocumentMouseMove(event) {
    // Normalize mouse position (-1 to +1)
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    // Map mouse X to breathing speed (0.5 to 3.0)
    params.breathingSpeed = 0.5 + (mouse.x + 1) * 1.5; 
    
    // Map mouse Y to rotation speed
    params.rotationSpeed = 0.002 + (mouse.y + 1) * 0.01;
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
    requestAnimationFrame(animate);

    const time = clock.getElapsedTime();
    const breathingCycle = (Math.sin(time * params.breathingSpeed) + 1) / 2; // 0 to 1

    // Update scale based on breathing
    const scale = params.baseScale + breathingCycle * params.amplitude;
    mesh.scale.set(scale, scale, scale);

    // Update rotation
    mesh.rotation.x += params.rotationSpeed;
    mesh.rotation.y += params.rotationSpeed * 0.5;

    // Pulse color slightly
    // Lerp between LightSkyBlue (0x87cefa) and Thistle (0xd8bfd8)
    const color1 = new THREE.Color(0x87cefa);
    const color2 = new THREE.Color(0xd8bfd8);
    // Cycle slower than breathing for color
    const colorCycle = (Math.sin(time * 0.2) + 1) / 2;
    mesh.material.color.copy(color1).lerp(color2, colorCycle);
    
    // Also modulate point light intensity
    pointLight.intensity = 0.5 + breathingCycle * 0.5;


    // Update Audio if active
    if (isAudioInitialized && audioContext && audioContext.state === 'running') {
        // Volume follows breathing cycle smoothly
        const targetVolume = 0.05 + (breathingCycle * 0.1); 
        gainNode.gain.setTargetAtTime(targetVolume, audioContext.currentTime, 0.1);
        
        // Pitch inversely follows scale (larger = deeper)
        // Base 220Hz, drop by up to 40Hz
        const targetFreq = 220 - (breathingCycle * 40); 
        oscillator.frequency.setTargetAtTime(targetFreq, audioContext.currentTime, 0.1);
    }

    renderer.render(scene, camera);
}
