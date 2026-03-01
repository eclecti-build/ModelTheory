// WebGL Shader Code
const vertexShaderSource = `
    attribute vec2 a_position;
    void main() {
        gl_Position = vec4(a_position, 0.0, 1.0);
    }
`;

const fragmentShaderSource = `
    precision highp float;
    
    uniform vec2 u_resolution;
    uniform float u_time;
    uniform vec2 u_points[20]; // 20 moving points
    uniform vec2 u_mouse;
    uniform float u_ripple;

    // Pseudo-random function
    float random(vec2 st) {
        return fract(sin(dot(st.xy, vec2(12.9898,78.233))) * 43758.5453123);
    }

    // Palette function
    vec3 palette(float t) {
        vec3 a = vec3(0.5, 0.5, 0.5);
        vec3 b = vec3(0.5, 0.5, 0.5);
        vec3 c = vec3(1.0, 1.0, 1.0);
        vec3 d = vec3(0.263, 0.416, 0.557);
        return a + b * cos(6.28318 * (c * t + d));
    }

    void main() {
        vec2 st = gl_FragCoord.xy / u_resolution.xy;
        st.x *= u_resolution.x / u_resolution.y;

        vec2 mouse = u_mouse / u_resolution.xy;
        mouse.x *= u_resolution.x / u_resolution.y;

        float min_dist = 1.0;
        int closest_index = -1;

        // Voronoi calculation
        for (int i = 0; i < 20; i++) {
            float dist = distance(st, u_points[i]);
            if (dist < min_dist) {
                min_dist = dist;
                closest_index = i;
            }
        }

        // Cell color based on index and time
        vec3 color = palette(float(closest_index) * 0.1 + u_time * 0.1);
        
        // Edge detection (optional, simple gradient for now)
        float edge = smoothstep(0.0, 0.05, min_dist);
        
        // Ripple effect from mouse click
        float rippleDist = distance(st, mouse);
        float ripple = sin(rippleDist * 20.0 - u_time * 5.0) * exp(-rippleDist * 3.0) * u_ripple;
        
        color += ripple * 0.2;
        
        // Vignette
        float vignette = 1.0 - distance(st, vec2(0.5 * (u_resolution.x / u_resolution.y), 0.5));
        color *= smoothstep(0.0, 0.8, vignette);

        gl_FragColor = vec4(color, 1.0);
    }
`;

const canvas = document.getElementById('canvas');
const gl = canvas.getContext('webgl');
const ui = document.getElementById('ui');
const audioBtn = document.getElementById('audio-btn');

if (!gl) {
    alert('WebGL not supported');
}

// Shader setup
function createShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error(gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
    }
    return shader;
}

const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);
const program = gl.createProgram();
gl.attachShader(program, vertexShader);
gl.attachShader(program, fragmentShader);
gl.linkProgram(program);
gl.useProgram(program);

// Buffer setup
const positionBuffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1, -1,
    1, -1,
    -1, 1,
    -1, 1,
    1, -1,
    1, 1,
]), gl.STATIC_DRAW);

const positionLocation = gl.getAttribLocation(program, 'a_position');
gl.enableVertexAttribArray(positionLocation);
gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

// Uniform locations
const resolutionLocation = gl.getUniformLocation(program, 'u_resolution');
const timeLocation = gl.getUniformLocation(program, 'u_time');
const pointsLocation = gl.getUniformLocation(program, 'u_points');
const mouseLocation = gl.getUniformLocation(program, 'u_mouse');
const rippleLocation = gl.getUniformLocation(program, 'u_ripple');

// State
const points = [];
const velocities = [];
const numPoints = 20;
let mouseX = 0;
let mouseY = 0;
let rippleAmount = 0;
let audioContext;
let oscillator;
let gainNode;

// Initialize points
for (let i = 0; i < numPoints; i++) {
    points.push(Math.random(), Math.random()); // x, y normalized (aspect corrected in shader)
    velocities.push((Math.random() - 0.5) * 0.002, (Math.random() - 0.5) * 0.002);
}

// Audio setup
function initAudio() {
    if (audioContext) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioContext = new AudioContext();
    oscillator = audioContext.createOscillator();
    gainNode = audioContext.createGain();
    
    oscillator.type = 'sine';
    oscillator.frequency.value = 100; // Base frequency
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    gainNode.gain.value = 0.1;
    oscillator.start();
    
    audioBtn.textContent = 'Audio Enabled';
    audioBtn.classList.add('active');
}

audioBtn.addEventListener('click', () => {
    if (!audioContext) {
        initAudio();
    } else {
        if (audioContext.state === 'suspended') {
            audioContext.resume();
            audioBtn.textContent = 'Audio Enabled';
            audioBtn.classList.add('active');
        } else {
            audioContext.suspend();
            audioBtn.textContent = 'Enable Audio';
            audioBtn.classList.remove('active');
        }
    }
});

// Resize handler
function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(resolutionLocation, canvas.width, canvas.height);
}
window.addEventListener('resize', resize);
resize();

// Interaction
canvas.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = canvas.height - e.clientY; // Invert Y for WebGL
});

canvas.addEventListener('click', () => {
    rippleAmount = 1.0;
    if (audioContext && audioContext.state === 'running') {
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        osc.frequency.setValueAtTime(200 + Math.random() * 200, audioContext.currentTime);
        gain.gain.setValueAtTime(0.1, audioContext.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);
        osc.connect(gain);
        gain.connect(audioContext.destination);
        osc.start();
        osc.stop(audioContext.currentTime + 0.5);
    }
});

// Animation loop
function animate(time) {
    time *= 0.001; // Seconds

    // Update points
    const aspect = canvas.width / canvas.height;
    
    for (let i = 0; i < numPoints; i++) {
        let x = points[i * 2];
        let y = points[i * 2 + 1];
        let vx = velocities[i * 2];
        let vy = velocities[i * 2 + 1];

        // Basic movement
        x += vx;
        y += vy;

        // Bounce off walls (normalized coordinates 0-1 approx, need to consider aspect in shader but logic here uses 0-1 for simplicity, shader handles aspect projection)
        // Actually, let's keep logic simple: 0-aspect range for x, 0-1 for y
        
        if (x < 0 || x > aspect) vx *= -1;
        if (y < 0 || y > 1) vy *= -1;

        // Mouse interaction (repel)
        const mx = (mouseX / canvas.width) * aspect;
        const my = (mouseY / canvas.height);
        const dx = x - mx;
        const dy = y - my;
        const dist = Math.sqrt(dx*dx + dy*dy);
        
        if (dist < 0.2) {
            const force = (0.2 - dist) * 0.01;
            vx += (dx / dist) * force;
            vy += (dy / dist) * force;
        }

        // Damping
        vx *= 0.99;
        vy *= 0.99;
        
        // Min speed check to keep them moving
        if (Math.abs(vx) < 0.0001) vx += (Math.random() - 0.5) * 0.0002;
        if (Math.abs(vy) < 0.0001) vy += (Math.random() - 0.5) * 0.0002;

        points[i * 2] = x;
        points[i * 2 + 1] = y;
        velocities[i * 2] = vx;
        velocities[i * 2 + 1] = vy;
    }

    // Update uniforms
    gl.uniform1f(timeLocation, time);
    gl.uniform2fv(pointsLocation, new Float32Array(points));
    gl.uniform2f(mouseLocation, mouseX, mouseY);
    gl.uniform1f(rippleLocation, rippleAmount);

    // Ripple decay
    rippleAmount *= 0.95;

    // Audio modulation
    if (audioContext && audioContext.state === 'running') {
        // Modulate base frequency based on average point speed or mouse position
        const avgSpeed = velocities.reduce((a, b) => a + Math.abs(b), 0) / (numPoints * 2);
        oscillator.frequency.setTargetAtTime(100 + avgSpeed * 50000 + (mouseX/canvas.width)*50, audioContext.currentTime, 0.1);
    }

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    requestAnimationFrame(animate);
}

// Initial random positions within aspect
const aspect = window.innerWidth / window.innerHeight;
for(let i=0; i<numPoints; i++) {
    points[i*2] *= aspect; 
}

requestAnimationFrame(animate);
