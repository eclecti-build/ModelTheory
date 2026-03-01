// WebGL Helpers
function createShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('Shader compile error:', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
    }
    return shader;
}

function createProgram(gl, vsSource, fsSource) {
    const vs = createShader(gl, gl.VERTEX_SHADER, vsSource);
    const fs = createShader(gl, gl.FRAGMENT_SHADER, fsSource);
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error('Program link error:', gl.getProgramInfoLog(program));
        return null;
    }
    return program;
}

// Main
const canvas = document.getElementById('gl');
const gl = canvas.getContext('webgl');

if (!gl) {
    alert('WebGL not supported');
}

// Shaders from DOM
const vsSource = document.getElementById('vs').text;
const fsSimSource = document.getElementById('fs-sim').text;
const fsRenderSource = document.getElementById('fs-render').text;

const programSim = createProgram(gl, vsSource, fsSimSource);
const programRender = createProgram(gl, vsSource, fsRenderSource);

// Full screen quad
const positionBuffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1, -1,
     1, -1,
    -1,  1,
    -1,  1,
     1, -1,
     1,  1,
]), gl.STATIC_DRAW);

// Textures (Ping-Pong)
let width, height;
let textures = [];
let framebuffers = [];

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

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    
    // Clear old
    textures.forEach(t => gl.deleteTexture(t));
    framebuffers.forEach(f => gl.deleteFramebuffer(f));
    
    textures = [];
    framebuffers = [];

    // Create 2 textures and 2 FBOs
    for (let i = 0; i < 2; i++) {
        const tex = createTexture(width, height);
        textures.push(tex);
        
        const fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        framebuffers.push(fb);
    }
    
    // Initial Seed
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[0]);
    gl.viewport(0, 0, width, height);
    gl.clearColor(1.0, 0.0, 0.0, 1.0); // Start with full A, zero B
    gl.clear(gl.COLOR_BUFFER_BIT);
    
    // Add some random B (seeds) in the center to kickstart
    // Actually, let's rely on user interaction or create a "seed" shader pass if needed
    // But for now, we'll just clear to red.
}

window.addEventListener('resize', resize);
resize();

// State
let mouse = { x: 0, y: 0 };
let isClicking = false;
let currentTexture = 0;
let time = 0;

// Simulation Parameters
// Standard Gray-Scott: f=0.055, k=0.062, dA=1.0, dB=0.5
// Other patterns:
// Solitons: f=0.03, k=0.062
// Corals: f=0.0545, k=0.062
// U-Skate: f=0.062, k=0.061
let params = {
    f: 0.055,
    k: 0.062,
    dA: 1.0,
    dB: 0.5
};

const elFeed = document.getElementById('val-feed');
const elKill = document.getElementById('val-kill');
const btnMutate = document.getElementById('btn-mutate');
const btnReset = document.getElementById('btn-reset');

function updateUI() {
    elFeed.innerText = params.f.toFixed(4);
    elKill.innerText = params.k.toFixed(4);
}

btnMutate.addEventListener('click', () => {
    // Randomize slightly around interesting values
    params.f = 0.01 + Math.random() * 0.09;
    params.k = 0.045 + Math.random() * 0.025;
    updateUI();
});

btnReset.addEventListener('click', () => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[0]);
    gl.viewport(0, 0, width, height);
    gl.clearColor(1.0, 0.0, 0.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[1]);
    gl.viewport(0, 0, width, height);
    gl.clearColor(1.0, 0.0, 0.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    
    currentTexture = 0;
});

window.addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = height - e.clientY; // WebGL Y is flipped
});
window.addEventListener('mousedown', () => isClicking = true);
window.addEventListener('mouseup', () => isClicking = false);
window.addEventListener('touchstart', (e) => {
    isClicking = true;
    mouse.x = e.touches[0].clientX;
    mouse.y = height - e.touches[0].clientY;
});
window.addEventListener('touchend', () => isClicking = false);
window.addEventListener('touchmove', (e) => {
    mouse.x = e.touches[0].clientX;
    mouse.y = height - e.touches[0].clientY;
    e.preventDefault();
}, { passive: false });


// Audio
let audioCtx;
let osc;
let gain;
let isAudioInit = false;

function initAudio() {
    if (isAudioInit) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    osc = audioCtx.createOscillator();
    gain = audioCtx.createGain();
    
    osc.type = 'sine';
    osc.frequency.value = 200;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    gain.gain.value = 0;
    osc.start();
    
    isAudioInit = true;
}

window.addEventListener('click', initAudio);
window.addEventListener('touchstart', initAudio);

function updateAudio() {
    if (!isAudioInit) return;
    
    // Modulate based on params + mouse
    const baseFreq = 100 + (params.f * 2000); // 0.01-0.1 -> 20-200 + 100
    const mouseMod = (mouse.x / width) * 500;
    
    osc.frequency.setTargetAtTime(baseFreq + mouseMod, audioCtx.currentTime, 0.1);
    
    const targetGain = isClicking ? 0.15 : 0.02; // Always hum slightly
    gain.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.1);
}

function render() {
    time += 0.01;
    
    // Simulation Step (Swap buffers)
    const nextTexture = (currentTexture + 1) % 2;
    
    gl.useProgram(programSim);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[nextTexture]);
    gl.viewport(0, 0, width, height);
    
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures[currentTexture]);
    
    const uResSim = gl.getUniformLocation(programSim, "u_resolution");
    const uMouseSim = gl.getUniformLocation(programSim, "u_mouse");
    const uTimeSim = gl.getUniformLocation(programSim, "u_time");
    const uClickSim = gl.getUniformLocation(programSim, "u_click");
    const uParamsSim = gl.getUniformLocation(programSim, "u_params");
    const uTexSim = gl.getUniformLocation(programSim, "u_texture");
    
    gl.uniform2f(uResSim, width, height);
    gl.uniform2f(uMouseSim, mouse.x, mouse.y);
    gl.uniform1f(uTimeSim, time);
    gl.uniform1f(uClickSim, isClicking ? 1.0 : 0.0);
    gl.uniform4f(uParamsSim, params.f, params.k, params.dA, params.dB);
    gl.uniform1i(uTexSim, 0); // Texture unit 0
    
    // Render Quad
    const positionLocationSim = gl.getAttribLocation(programSim, "position");
    gl.enableVertexAttribArray(positionLocationSim);
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.vertexAttribPointer(positionLocationSim, 2, gl.FLOAT, false, 0, 0);
    
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    
    // Visualization Step
    gl.useProgram(programRender);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); // Render to screen
    gl.viewport(0, 0, width, height);
    
    gl.bindTexture(gl.TEXTURE_2D, textures[nextTexture]); // Read from the new state
    
    const uResRender = gl.getUniformLocation(programRender, "u_resolution");
    const uTexRender = gl.getUniformLocation(programRender, "u_texture");
    
    gl.uniform2f(uResRender, width, height);
    gl.uniform1i(uTexRender, 0);
    
    const positionLocationRender = gl.getAttribLocation(programRender, "position");
    gl.enableVertexAttribArray(positionLocationRender);
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.vertexAttribPointer(positionLocationRender, 2, gl.FLOAT, false, 0, 0);
    
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    
    currentTexture = nextTexture;
    
    updateAudio();
    requestAnimationFrame(render);
}

render();
