import { audio } from './audio.js';

const canvas = document.getElementById('canvas');
const gl = canvas.getContext('webgl');

if (!gl) {
    document.body.innerHTML = 'WEBGL NOT SUPPORTED';
    throw new Error('WebGL not supported');
}

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

// --- Shaders ---

const vs = `
    attribute vec2 position;
    varying vec2 uv;
    void main() {
        gl_Position = vec4(position, 0.0, 1.0);
        uv = (position + 1.0) * 0.5;
    }
`;

// Simulation Shader (The glitch logic)
const simFs = `
    precision mediump float;
    uniform sampler2D state;
    uniform vec2 resolution;
    uniform float time;
    uniform vec2 mouse;
    uniform float mouseActive;
    varying vec2 uv;

    float random(vec2 st) {
        return fract(sin(dot(st.xy, vec2(12.9898,78.233))) * 43758.5453123);
    }

    float noise(vec2 st) {
        vec2 i = floor(st);
        vec2 f = fract(st);
        float a = random(i);
        float b = random(i + vec2(1.0, 0.0));
        float c = random(i + vec2(0.0, 1.0));
        float d = random(i + vec2(1.0, 1.0));
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(a, b, u.x) + (c - a)* u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
    }

    void main() {
        vec2 p = uv;
        
        // 1. Calculate displacement field
        float n = noise(p * 5.0 + time * 0.2);
        vec2 disp = vec2(n - 0.5) * 0.01;
        
        // Mouse push
        float dist = distance(p, mouse);
        if (mouseActive > 0.5 && dist < 0.2) {
            disp += normalize(p - mouse) * (0.2 - dist) * 0.1;
        }
        
        // 2. Sample previous frame with displacement
        vec3 color = texture2D(state, p - disp).rgb;
        
        // 3. Digital Decay / Bit Rot
        
        // Randomly invert colors
        if (random(p + time) < 0.005) {
            color = 1.0 - color;
        }
        
        // Channel shift (Aberration)
        float r = texture2D(state, p - disp + vec2(0.002, 0.0)).r;
        float b = texture2D(state, p - disp - vec2(0.002, 0.0)).b;
        color.r = r;
        color.b = b;
        
        // Scanlines / Banding artifacts
        if (sin(p.y * 100.0 + time * 10.0) > 0.9) {
            color *= 1.2;
        }

        // Feedback decay (slowly fade to grey/noise)
        color = mix(color, vec3(random(p)*0.1), 0.01);
        
        // Hard clamping to simulate reduced color palette
        color = floor(color * 8.0) / 8.0;

        // Seed initial noise if empty
        if (time < 0.1 && length(color) < 0.1) {
            color = vec3(random(p));
        }
        
        // Mouse injection
        if (mouseActive > 0.5 && dist < 0.05) {
            color = vec3(1.0, 0.0, 0.0); // Red injection
        }

        gl_FragColor = vec4(color, 1.0);
    }
`;

// Copy Shader (Texture to Screen)
const copyFs = `
    precision mediump float;
    uniform sampler2D state;
    varying vec2 uv;
    void main() {
        gl_FragColor = texture2D(state, uv);
    }
`;

function createProgram(gl, vs, fs) {
    const p = gl.createProgram();
    const v = gl.createShader(gl.VERTEX_SHADER);
    const f = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(v, vs);
    gl.shaderSource(f, fs);
    gl.compileShader(v);
    gl.compileShader(f);
    if (!gl.getShaderParameter(f, gl.COMPILE_STATUS)) {
        console.error(gl.getShaderInfoLog(f));
        return null;
    }
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.linkProgram(p);
    return p;
}

const simProgram = createProgram(gl, vs, simFs);
const copyProgram = createProgram(gl, vs, copyFs);

// --- Buffers & Textures ---

const buffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1, -1, 1, -1, -1, 1,
    -1, 1, 1, -1, 1, 1
]), gl.STATIC_DRAW);

function createTexture(w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
}

let texA = createTexture(canvas.width, canvas.height);
let texB = createTexture(canvas.width, canvas.height);

// Initialize with noise
const size = canvas.width * canvas.height * 4;
const data = new Uint8Array(size);
for(let i=0; i<size; i++) data[i] = Math.random() * 255;
gl.bindTexture(gl.TEXTURE_2D, texA);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);

let fboA = gl.createFramebuffer();
gl.bindFramebuffer(gl.FRAMEBUFFER, fboA);
gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texA, 0);

let fboB = gl.createFramebuffer();
gl.bindFramebuffer(gl.FRAMEBUFFER, fboB);
gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texB, 0);

// --- Loop ---

let frame = 0;
const mouse = { x: 0.5, y: 0.5, active: 0 };
let startTime = Date.now();

window.addEventListener('mousemove', e => {
    mouse.x = e.clientX / canvas.width;
    mouse.y = 1.0 - e.clientY / canvas.height;
});
window.addEventListener('mousedown', () => mouse.active = 1);
window.addEventListener('mouseup', () => mouse.active = 0);

// Audio Init
document.addEventListener('click', () => {
    if (!audio.ctx) audio.init();
    else if (audio.ctx.state === 'suspended') audio.ctx.resume();
});

function tick() {
    const time = (Date.now() - startTime) / 1000;
    
    // Ping-Pong
    // Read from A, Write to B
    // Next frame: Read from B, Write to A
    
    const readTex = frame % 2 === 0 ? texA : texB;
    const writeFbo = frame % 2 === 0 ? fboB : fboA;
    const writeTex = frame % 2 === 0 ? texB : texA; // The texture attached to writeFbo
    
    // 1. Simulate
    gl.bindFramebuffer(gl.FRAMEBUFFER, writeFbo);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(simProgram);
    
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, readTex);
    gl.uniform1i(gl.getUniformLocation(simProgram, "state"), 0);
    
    gl.uniform2f(gl.getUniformLocation(simProgram, "resolution"), canvas.width, canvas.height);
    gl.uniform1f(gl.getUniformLocation(simProgram, "time"), time);
    gl.uniform2f(gl.getUniformLocation(simProgram, "mouse"), mouse.x, mouse.y);
    gl.uniform1f(gl.getUniformLocation(simProgram, "mouseActive"), mouse.active);
    
    const posLoc = gl.getAttribLocation(simProgram, "position");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    
    // 2. Copy to Screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(copyProgram);
    
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, writeTex); // Display what we just calculated
    gl.uniform1i(gl.getUniformLocation(copyProgram, "state"), 0);
    
    const posLocCopy = gl.getAttribLocation(copyProgram, "position");
    gl.enableVertexAttribArray(posLocCopy);
    gl.vertexAttribPointer(posLocCopy, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    
    // Audio Update
    if (frame % 10 === 0 && mouse.active) {
        audio.triggerGlitch();
    }
    
    // UI Update
    if (frame % 60 === 0) {
        document.getElementById('corruption-level').innerText = Math.floor(Math.random() * 100) + '%';
        if (Math.random() < 0.1) {
             const warning = document.getElementById('warning');
             warning.style.display = 'block';
             setTimeout(() => warning.style.display = 'none', 100);
        }
    }

    frame++;
    requestAnimationFrame(tick);
}

tick();
