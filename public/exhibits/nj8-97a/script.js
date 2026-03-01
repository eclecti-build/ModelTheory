// Harmonic Architectures
// A generative audiovisual sculpture exploring sound and form.

let scene, camera, renderer;
let shapes = [];
let audioContext;
let masterGain;
let isPlaying = false;
let clock = new THREE.Clock();

// Palette: muted, pastel, architectural colors
const colors = [
    0xE57373, // Red 300
    0x64B5F6, // Blue 300
    0x81C784, // Green 300
    0xFFB74D, // Orange 300
    0xBA68C8, // Purple 300
    0x4DB6AC, // Teal 300
    0x90A4AE, // Blue Grey 300
    0x7986CB  // Indigo 300
];

const notes = [
    261.63, // C4
    293.66, // D4
    329.63, // E4
    349.23, // F4
    392.00, // G4
    440.00, // A4
    493.88, // B4
    523.25  // C5
];

function init() {
    // Scene Setup
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf5f2eb); // Warm off-white
    scene.fog = new THREE.Fog(0xf5f2eb, 10, 50);

    // Camera
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.z = 15;
    camera.position.y = 5;
    camera.lookAt(0, 0, 0);

    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    document.getElementById('canvas-container').appendChild(renderer.domElement);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(10, 20, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    scene.add(dirLight);

    // Ground Plane (infinite floor illusion)
    const geometry = new THREE.PlaneGeometry(200, 200);
    const material = new THREE.ShadowMaterial({ opacity: 0.1 });
    const plane = new THREE.Mesh(geometry, material);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = -5;
    plane.receiveShadow = true;
    scene.add(plane);

    // Initial Shapes
    for (let i = 0; i < 5; i++) {
        createShape(true); // Don't play sound initially
    }

    // Event Listeners
    window.addEventListener('resize', onWindowResize, false);
    document.getElementById('start-btn').addEventListener('click', startExperience);
    
    // Mouse Interaction
    document.addEventListener('mousemove', onMouseMove, false);
    document.addEventListener('click', onClick, false);

    animate();
}

function startExperience() {
    if (isPlaying) return;

    // Initialize Audio Context on user gesture
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioContext.createGain();
    masterGain.gain.setValueAtTime(0.5, audioContext.currentTime);
    masterGain.connect(audioContext.destination);

    // Hide Overlay
    const overlay = document.getElementById('overlay');
    overlay.classList.add('hidden');
    
    isPlaying = true;
    
    // Play a welcoming chord
    playNote(notes[0], 0);
    playNote(notes[2], 0.1);
    playNote(notes[4], 0.2);
}

function createShape(silent = false) {
    const geometryType = Math.floor(Math.random() * 3);
    let geometry;
    
    switch (geometryType) {
        case 0: geometry = new THREE.TetrahedronGeometry(Math.random() * 1 + 0.5); break;
        case 1: geometry = new THREE.OctahedronGeometry(Math.random() * 1 + 0.5); break;
        case 2: geometry = new THREE.IcosahedronGeometry(Math.random() * 1 + 0.5); break;
    }

    const color = colors[Math.floor(Math.random() * colors.length)];
    const material = new THREE.MeshPhongMaterial({ 
        color: color, 
        flatShading: true,
        shininess: 0 
    });
    
    // Wireframe overlay
    const wireframeGeo = new THREE.WireframeGeometry(geometry);
    const wireframeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 });
    const wireframe = new THREE.LineSegments(wireframeGeo, wireframeMat);

    const shape = new THREE.Mesh(geometry, material);
    shape.add(wireframe);
    
    shape.castShadow = true;
    shape.receiveShadow = true;
    
    // Random Position
    shape.position.x = (Math.random() - 0.5) * 15;
    shape.position.y = (Math.random() - 0.5) * 10;
    shape.position.z = (Math.random() - 0.5) * 10;
    
    // Random Rotation Speed
    shape.userData = {
        rotSpeedX: (Math.random() - 0.5) * 0.02,
        rotSpeedY: (Math.random() - 0.5) * 0.02,
        floatSpeed: Math.random() * 0.02 + 0.01,
        floatOffset: Math.random() * Math.PI * 2,
        baseY: shape.position.y
    };

    scene.add(shape);
    shapes.push(shape);

    // Limit number of shapes
    if (shapes.length > 20) {
        const oldShape = shapes.shift();
        scene.remove(oldShape);
        oldShape.geometry.dispose();
        oldShape.material.dispose();
    }

    if (!silent && isPlaying) {
        // Map Y position to pitch
        const noteIndex = Math.floor(((shape.position.y + 5) / 10) * notes.length);
        const note = notes[Math.max(0, Math.min(notes.length - 1, noteIndex))];
        playNote(note);
    }
}

function playNote(freq, delay = 0) {
    if (!audioContext) return;

    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, audioContext.currentTime + delay);
    
    // Envelope
    const now = audioContext.currentTime + delay;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.3, now + 0.1); // Attack
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2); // Decay
    
    osc.connect(gain);
    gain.connect(masterGain);
    
    osc.start(now);
    osc.stop(now + 2);
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function onMouseMove(event) {
    // Parallax effect
    const mouseX = (event.clientX / window.innerWidth) * 2 - 1;
    const mouseY = -(event.clientY / window.innerHeight) * 2 + 1;
    
    camera.position.x += (mouseX * 5 - camera.position.x) * 0.05;
    camera.position.y += (mouseY * 5 - camera.position.y + 5) * 0.05;
    camera.lookAt(0, 0, 0);
}

function onClick(event) {
    if (!isPlaying) return;
    createShape();
}

function animate() {
    requestAnimationFrame(animate);

    const time = clock.getElapsedTime();

    shapes.forEach(shape => {
        shape.rotation.x += shape.userData.rotSpeedX;
        shape.rotation.y += shape.userData.rotSpeedY;
        
        // Bobbing motion
        shape.position.y = shape.userData.baseY + Math.sin(time * 2 + shape.userData.floatOffset) * 0.5;
    });

    renderer.render(scene, camera);
}

init();
