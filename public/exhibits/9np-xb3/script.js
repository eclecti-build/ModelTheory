import * as THREE from 'three';

let camera, scene, renderer;
let mesh;
let fontTexture;
let gridWidth = 80;
let gridHeight = 80;
let size = gridWidth * gridHeight;
let phasesA, phasesB; // Double buffer
let useA = true;
let mouse = new THREE.Vector2(-1000, -1000);
let targetMouse = new THREE.Vector2(-1000, -1000);

init();
animate();

function init() {
    const container = document.getElementById('container');

    // Camera setup
    const aspect = window.innerWidth / window.innerHeight;
    const frustumSize = 75; // Zoom in a bit
    camera = new THREE.OrthographicCamera(
        frustumSize * aspect / -2, 
        frustumSize * aspect / 2, 
        frustumSize / 2, 
        frustumSize / -2, 
        1, 
        1000
    );
    camera.position.z = 100;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050508);

    // Font Texture
    fontTexture = createFontTexture();

    // Simulation Data
    phasesA = new Float32Array(size);
    phasesB = new Float32Array(size);
    
    // Initialize with random phases
    for (let i = 0; i < size; i++) {
        phasesA[i] = Math.random() * Math.PI * 2;
    }

    // Geometry: Instanced Planes
    const geometry = new THREE.PlaneGeometry(0.85, 0.85);
    
    // Custom Shader Material
    const material = new THREE.ShaderMaterial({
        uniforms: {
            uFontTexture: { value: fontTexture },
            uChars: { value: 64 },
        },
        vertexShader: `
            attribute float aPhase;
            attribute vec2 aGridIndex;
            
            varying vec2 vUv;
            varying vec3 vColor;
            
            vec3 hsv2rgb(vec3 c) {
                vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
                vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
                return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
            }

            void main() {
                // Normalize phase to 0..1 cycle
                float normalizedPhase = fract(aPhase / 6.28318);
                
                // Color based on phase
                // Cycle through colors
                vColor = hsv2rgb(vec3(normalizedPhase * 0.8 + 0.1, 0.8, 0.8));
                
                // Position
                vec3 pos = position;
                // Center the grid (80x80)
                pos.x += aGridIndex.x - 40.0;
                pos.y += aGridIndex.y - 40.0;
                
                gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
                
                // Calculate Atlas UV
                float charCount = 64.0;
                float charIndex = floor(normalizedPhase * charCount);
                
                float cols = 8.0;
                float rows = 8.0;
                
                float col = mod(charIndex, cols);
                float row = floor(charIndex / cols);
                
                // Invert row for proper texture mapping
                row = 7.0 - row; 
                
                vec2 atlasUv = (vec2(col, row) + uv) / vec2(cols, rows);
                vUv = atlasUv;
            }
        `,
        fragmentShader: `
            uniform sampler2D uFontTexture;
            varying vec2 vUv;
            varying vec3 vColor;
            
            void main() {
                vec4 texColor = texture2D(uFontTexture, vUv);
                float alpha = texColor.r;
                if (alpha < 0.2) discard;
                
                // Bloom-like effect by boosting bright colors
                gl_FragColor = vec4(vColor * 1.2, 1.0);
            }
        `,
        side: THREE.DoubleSide
    });

    mesh = new THREE.InstancedMesh(geometry, material, size);
    
    // Set static attributes
    const gridIndices = new Float32Array(size * 2);
    
    for (let i = 0; i < size; i++) {
        const x = i % gridWidth;
        const y = Math.floor(i / gridWidth);
        gridIndices[i * 2] = x;
        gridIndices[i * 2 + 1] = y;
        mesh.setMatrixAt(i, new THREE.Matrix4());
    }
    
    geometry.setAttribute('aGridIndex', new THREE.InstancedBufferAttribute(gridIndices, 2));
    // Dynamic attribute
    geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phasesA, 1));

    scene.add(mesh);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    container.appendChild(renderer.domElement);

    window.addEventListener('resize', onWindowResize);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('touchmove', onTouchMove);
}

function createFontTexture() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, size, size);
    
    ctx.font = 'bold 36px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    
    const symbols = [
        '∀', '∁', '∂', '∃', '∄', '∅', '∆', '∇',
        '∈', '∉', '∊', '∋', '∌', '∍', '∎', '∏',
        '∐', '∑', '−', '∓', '∔', '∕', '∖', '∗',
        '∘', '∙', '√', '∛', '∜', '∝', '∞', '∟',
        '∠', '∡', '∢', '∣', '∤', '∥', '∦', '∧',
        '∨', '∩', '∪', '∫', '∬', '∭', '∮', '∯',
        '∰', '∱', '∲', '∳', '∴', '∵', '∶', '∷',
        '∸', '∹', '∺', '∻', '∼', '∽', '∾', '∿'
    ];
    
    const rows = 8;
    const cols = 8;
    const cellW = size / cols;
    const cellH = size / rows;
    
    for (let i = 0; i < 64; i++) {
        let char = symbols[i];
        let col = i % cols;
        let row = Math.floor(i / cols);
        let x = col * cellW + cellW / 2;
        let y = row * cellH + cellH / 2;
        ctx.fillText(char, x, y);
    }
    
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearFilter;
    return tex;
}

function onWindowResize() {
    const aspect = window.innerWidth / window.innerHeight;
    const frustumSize = 75;
    camera.left = -frustumSize * aspect / 2;
    camera.right = frustumSize * aspect / 2;
    camera.top = frustumSize / 2;
    camera.bottom = -frustumSize / 2;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function onMouseMove(e) {
    // Map screen to world coords based on orthographic camera bounds
    // Screen X: -1..1
    const ndcX = (e.clientX / window.innerWidth) * 2 - 1;
    const ndcY = -(e.clientY / window.innerHeight) * 2 + 1;
    
    // Orthographic camera coords are direct mapping
    // camera.right is half width in world units
    // camera.top is half height
    
    // If camera was updated in resize, use its properties
    const worldX = ndcX * camera.right;
    const worldY = ndcY * camera.top;
    
    // Map to grid index (0..79)
    // Grid center is (0,0) in world space
    // Cell size roughly 1.0 (actually 0.85 with gaps)
    // Grid is 80x80 -> -40 to +40
    
    targetMouse.x = worldX + 40;
    targetMouse.y = worldY + 40;
}

function onTouchMove(e) {
    if(e.touches.length > 0) {
        onMouseMove(e.touches[0]);
    }
}

function animate() {
    requestAnimationFrame(animate);
    
    mouse.lerp(targetMouse, 0.1);
    
    const dt = 0.05;
    const K_local = 1.6;
    
    const current = useA ? phasesA : phasesB;
    const next = useA ? phasesB : phasesA;
    
    for (let i = 0; i < size; i++) {
        const x = i % gridWidth;
        const y = Math.floor(i / gridWidth);
        const theta = current[i];
        
        // Mouse interaction
        const dx = x - mouse.x;
        const dy = y - mouse.y;
        const dist = dx*dx + dy*dy;
        
        let mouseEffect = 0;
        if (dist < 25) { // Radius 5
             mouseEffect = 0.5 * (1.0 - dist/25.0);
        }
        
        // Neighbors
        let sinSum = 0;
        let count = 0;
        
        const neighbors = [
            [(x - 1 + gridWidth) % gridWidth, y],
            [(x + 1) % gridWidth, y],
            [x, (y - 1 + gridHeight) % gridHeight],
            [x, (y + 1) % gridHeight]
        ];
        
        for (const [nx, ny] of neighbors) {
            const ni = ny * gridWidth + nx;
            sinSum += Math.sin(current[ni] - theta);
            count++;
        }
        
        // Varying natural frequency
        const freq = 0.05 + 0.03 * Math.sin(x * 0.15) * Math.cos(y * 0.15);
        
        next[i] = theta + (freq + (K_local / count) * sinSum + mouseEffect) * dt;
    }
    
    // Update attribute
    mesh.geometry.attributes.aPhase.array.set(next);
    mesh.geometry.attributes.aPhase.needsUpdate = true;
    
    // Swap
    useA = !useA;
    
    renderer.render(scene, camera);
}
