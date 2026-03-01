/**
 * i8n-von: Lidar Dreams v2.0
 * 
 * Rebuilt from scratch after self-critique.
 * Concept: Exploring hidden structures using active scanning pulses.
 * Technique: WebGL Raymarching with SDFs + Procedural Audio.
 */

const canvas = document.getElementById('gl');
const gl = canvas.getContext('webgl');

if (!gl) {
    console.error("WebGL not supported");
    document.body.innerHTML = "WebGL required.";
}

// ----------------------------------------------------------------------------
// Shader Sources
// ----------------------------------------------------------------------------

const vertexShaderSource = `
attribute vec2 position;
varying vec2 uv;
void main() {
    uv = position * 0.5 + 0.5;
    gl_Position = vec4(position, 0.0, 1.0);
}`;

const fragmentShaderSource = `
precision highp float;

uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_mouse;
uniform float u_pulse; // 0 to 1, fades out
uniform float u_pulsePos; // Distance of the pulse wave

varying vec2 uv;

// SDF Functions
float sdBox(vec3 p, vec3 b) {
    vec3 d = abs(p) - b;
    return min(max(d.x, max(d.y, d.z)), 0.0) + length(max(d, 0.0));
}

float sdCross(vec3 p) {
    float da = sdBox(p.xyz, vec3(1.0/0.0, 1.0, 1.0)); // Infinity
    float db = sdBox(p.yzx, vec3(1.0, 1.0/0.0, 1.0));
    float dc = sdBox(p.zxy, vec3(1.0, 1.0, 1.0/0.0));
    return min(da, min(db, dc));
}

// Transform / Modulo
vec3 opRep(vec3 p, vec3 c) {
    return mod(p + 0.5 * c, c) - 0.5 * c;
}

// Scene Description
float map(vec3 p) {
    // Infinite grid of cubes / Menger-ish structure
    vec3 q = p;
    
    // Large scale repetition
    vec3 c = vec3(4.0, 4.0, 4.0);
    vec3 cell = floor((p + 0.5 * c) / c);
    q = opRep(p, c);

    // Add some noise/variation based on cell ID
    float id = dot(cell, vec3(12.9898, 78.233, 45.164));
    float rnd = fract(sin(id) * 43758.5453);
    
    float d = sdBox(q, vec3(1.0)); // Base cube
    
    // Cross subtraction (Menger iteration 1)
    float s = 1.0; // Scale
    float crossSize = 0.8; 
    
    // Simple variation: some cells are empty or different
    if (rnd > 0.8) {
        d = 100.0; // Empty
    } else if (rnd > 0.5) {
        // Just a cross
        d = sdCross(q * 3.0) / 3.0; 
    } else {
        // Menger-like cuts
        float dCross1 = sdCross(q * 3.0) / 3.0;
        d = max(d, -dCross1);
    }
    
    return d;
}

// Raymarching Loop
float raymarch(vec3 ro, vec3 rd) {
    float dO = 0.0;
    for(int i = 0; i < 128; i++) {
        vec3 p = ro + rd * dO;
        float dS = map(p);
        dO += dS;
        if(dO > 100.0 || abs(dS) < 0.001) break;
    }
    return dO;
}

// Normal Calculation
vec3 getNormal(vec3 p) {
    float d = map(p);
    vec2 e = vec2(0.001, 0.0);
    vec3 n = d - vec3(
        map(p - e.xyy),
        map(p - e.yxy),
        map(p - e.yyx)
    );
    return normalize(n);
}

void main() {
    // Normalize coordinates
    vec2 st = (gl_FragCoord.xy * 2.0 - u_resolution.xy) / min(u_resolution.x, u_resolution.y);
    
    // Camera Setup
    float camDist = 5.0;
    float time = u_time * 0.2;
    
    // Camera moves forward slowly
    vec3 ro = vec3(0.0, 0.0, -time * 2.0);
    
    // Mouse look
    vec2 m = u_mouse / u_resolution;
    float yaw = (m.x - 0.5) * 4.0;
    float pitch = (m.y - 0.5) * 2.0;
    
    vec3 target = ro + vec3(sin(yaw), pitch, cos(yaw));
    vec3 camUp = vec3(0.0, 1.0, 0.0);
    
    vec3 w = normalize(target - ro);
    vec3 u = normalize(cross(w, camUp));
    vec3 v = cross(u, w);
    
    vec3 rd = normalize(u * st.x + v * st.y + w * 1.5); // FOV 1.5
    
    // Raymarch
    float d = raymarch(ro, rd);
    
    vec3 col = vec3(0.0);
    
    if (d < 100.0) {
        vec3 p = ro + rd * d;
        vec3 n = getNormal(p);
        
        // --- Lighting / Scanner Effect ---
        
        // 1. Grid / Wireframe effect
        // Modulo on world position to create lines
        vec3 grid = step(0.95, fract(p * 2.0)); 
        float isGrid = max(grid.x, max(grid.y, grid.z));
        
        // 2. Pulse Wave
        // Distance from camera origin (or just plain depth)
        float distFromCam = length(p - ro);
        
        // Pulse moves away from camera
        float pulseWidth = 2.0;
        float pulseDist = abs(distFromCam - u_pulsePos);
        float inPulse = smoothstep(pulseWidth, 0.0, pulseDist);
        
        // 3. Scanner Plane (sweeping left/right based on time)
        // Or actually, let's make it a "depth scan" that is always active + user pulse
        float scanner = sin(p.z * 0.5 + u_time * 2.0) * 0.5 + 0.5;
        scanner = pow(scanner, 4.0); // Sharpen
        
        // Combine
        vec3 baseColor = vec3(0.0, 0.05, 0.02); // Dark green ambient
        vec3 scanColor = vec3(0.0, 1.0, 0.4); // Bright green/cyan
        
        // Visibility logic
        float visibility = 0.0;
        
        // Always show grid faintly near camera
        visibility += isGrid * 0.1 * (1.0 / (distFromCam * 0.1 + 1.0));
        
        // Show scan lines
        visibility += scanner * 0.2;
        
        // Show pulse (strong)
        visibility += inPulse * u_pulse * 2.0; // u_pulse fades out over time
        
        // Fog / falloff
        visibility *= exp(-0.05 * distFromCam);
        
        col = baseColor + scanColor * visibility;
        
        // Bloom-ish effect for bright spots
        if (visibility > 0.8) col += vec3(0.5, 1.0, 0.8) * 0.5;
        
    } else {
        // Sky / Void
        col = vec3(0.0);
    }
    
    // Gamma correction
    col = pow(col, vec3(0.4545));
    
    gl_FragColor = vec4(col, 1.0);
}
`;

// ----------------------------------------------------------------------------
// Setup Logic
// ----------------------------------------------------------------------------

let program;
let positionLocation;
let uTimeLoc, uResLoc, uMouseLoc, uPulseLoc, uPulsePosLoc;
let startTime = Date.now();
let mouseX = 0, mouseY = 0;

// Pulse state
let pulseActive = false;
let pulseStartTime = 0;
let pulseDuration = 4000; // ms
let pulseSpeed = 10.0; // units per sec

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

function initGL() {
    const vs = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
    const fs = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);
    
    program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error(gl.getProgramInfoLog(program));
        return;
    }
    
    gl.useProgram(program);
    
    // Attributes
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1,
         1, -1,
        -1,  1,
        -1,  1,
         1, -1,
         1,  1
    ]), gl.STATIC_DRAW);
    
    positionLocation = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
    
    // Uniforms
    uTimeLoc = gl.getUniformLocation(program, "u_time");
    uResLoc = gl.getUniformLocation(program, "u_resolution");
    uMouseLoc = gl.getUniformLocation(program, "u_mouse");
    uPulseLoc = gl.getUniformLocation(program, "u_pulse");
    uPulsePosLoc = gl.getUniformLocation(program, "u_pulsePos");
    
    resize();
    requestAnimationFrame(render);
}

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    gl.viewport(0, 0, canvas.width, canvas.height);
}

function render() {
    const now = Date.now();
    const time = (now - startTime) * 0.001;
    
    gl.uniform1f(uTimeLoc, time);
    gl.uniform2f(uResLoc, canvas.width, canvas.height);
    gl.uniform2f(uMouseLoc, mouseX, mouseY);
    
    // Pulse logic
    let pulseVal = 0.0;
    let pulsePos = 0.0;
    if (pulseActive) {
        const pTime = now - pulseStartTime;
        if (pTime < pulseDuration) {
            pulseVal = 1.0 - (pTime / pulseDuration); // Linear fade
            pulsePos = (pTime * 0.001) * pulseSpeed;
        } else {
            pulseActive = false;
        }
    }
    gl.uniform1f(uPulseLoc, pulseVal);
    gl.uniform1f(uPulsePosLoc, pulsePos);
    
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    
    requestAnimationFrame(render);
}

// ----------------------------------------------------------------------------
// Interaction & Audio
// ----------------------------------------------------------------------------

window.addEventListener('resize', resize);
window.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = canvas.height - e.clientY; // Flip Y for shader
});

// Audio Context
let audioCtx;
let masterGain;

function initAudio() {
    if (audioCtx) return;
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
        masterGain = audioCtx.createGain();
        masterGain.connect(audioCtx.destination);
        masterGain.gain.value = 0.3; // Lower volume
    } catch(e) {
        console.warn(e);
    }
}

function playPulseSound() {
    if (!audioCtx) initAudio();
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();
    
    // High tech ping
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(110, audioCtx.currentTime + 0.3);
    
    gain.gain.setValueAtTime(0.5, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 1.0);
    
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3000, audioCtx.currentTime);
    filter.frequency.linearRampToValueAtTime(100, audioCtx.currentTime + 1.0);
    
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    
    osc.start();
    osc.stop(audioCtx.currentTime + 1.2);
}

canvas.addEventListener('click', () => {
    initAudio();
    pulseActive = true;
    pulseStartTime = Date.now();
    playPulseSound();
});

// Start
initGL();
