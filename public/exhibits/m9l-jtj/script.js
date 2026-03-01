const canvas = document.getElementById('canvas');
const gl = canvas.getContext('webgl2');

if (!gl) {
    document.body.innerHTML = 'WebGL 2 is required for this experiment.';
    throw new Error('WebGL 2 not supported');
}

// Config
const CONFIG = {
    dt: 0.1,
    kernelRadius: 12.0,
    growthCenter: 0.135,
    growthWidth: 0.015,
    decay: 0.02,
    colorA: [0.0, 0.0, 0.05],
    colorB: [0.0, 0.8, 0.9]
};

const vertexShaderSource = `#version 300 es
in vec2 a_position;
void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
}`;

const simFragmentShaderSource = `#version 300 es
precision highp float;

uniform sampler2D u_state;
uniform vec2 u_resolution;
uniform vec2 u_mouse;
uniform float u_mouseDown;
uniform float u_dt;
uniform float u_kernelRadius;
uniform float u_growthCenter;
uniform float u_growthWidth;
uniform float u_decay;

out vec4 outColor;

float bell(float x, float m, float s) {
    return exp(-pow((x - m), 2.0) / (2.0 * s * s));
}

void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    vec2 texel = 1.0 / u_resolution;
    
    float center = texture(u_state, uv).r;
    
    float sum = 0.0;
    float totalWeight = 0.0;
    
    // Sample a ring
    const int SAMPLES = 12;
    for (int i = 0; i < SAMPLES; i++) {
        float angle = float(i) * 6.28318 / float(SAMPLES);
        vec2 offset = vec2(cos(angle), sin(angle)) * u_kernelRadius * texel;
        sum += texture(u_state, uv + offset).r;
        totalWeight += 1.0;
    }
    
    float average = sum / totalWeight;
    
    // Continuous CA rule
    float growth = bell(average, u_growthCenter, u_growthWidth) * 2.0 - 1.0;
    
    // Mouse interaction
    float dist = distance(gl_FragCoord.xy, vec2(u_mouse.x, u_resolution.y - u_mouse.y));
    float mouseEffect = 0.0;
    if (u_mouseDown > 0.5 && dist < 50.0) {
        mouseEffect = 0.5 * (1.0 - dist / 50.0);
    }
    
    float nextState = center + u_dt * (growth - u_decay * center);
    nextState += mouseEffect;
    
    outColor = vec4(clamp(nextState, 0.0, 1.0), 0.0, 0.0, 1.0);
}`;

const renderFragmentShaderSource = `#version 300 es
precision highp float;

uniform sampler2D u_state;
uniform vec2 u_resolution;
uniform vec3 u_colorA;
uniform vec3 u_colorB;

out vec4 outColor;

void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    float val = texture(u_state, uv).r;
    vec3 color = mix(u_colorA, u_colorB, sqrt(val)); // Sqrt for better contrast
    outColor = vec4(color, 1.0);
}`;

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

function createProgram(gl, vs, fs) {
    const program = gl.createProgram();
    const vShader = createShader(gl, gl.VERTEX_SHADER, vs);
    const fShader = createShader(gl, gl.FRAGMENT_SHADER, fs);
    gl.attachShader(program, vShader);
    gl.attachShader(program, fShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error(gl.getProgramInfoLog(program));
        return null;
    }
    return program;
}

const simProgram = createProgram(gl, vertexShaderSource, simFragmentShaderSource);
const renderProgram = createProgram(gl, vertexShaderSource, renderFragmentShaderSource);

const positionBuffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);

let textures = [];
let framebuffers = [];
let currentIdx = 0;

function initTextures() {
    const w = canvas.width;
    const h = canvas.height;
    
    // Check for float texture support
    const ext = gl.getExtension('EXT_color_buffer_float');
    const internalFormat = ext ? gl.R32F : gl.R8;
    const format = gl.RED;
    const type = ext ? gl.FLOAT : gl.UNSIGNED_BYTE;

    textures.forEach(t => gl.deleteTexture(t));
    framebuffers.forEach(f => gl.deleteFramebuffer(f));
    textures = [];
    framebuffers = [];

    const numPixels = w * h;
    const data = ext ? new Float32Array(numPixels) : new Uint8Array(numPixels);
    
    // Random initialization
    for (let i = 0; i < numPixels; i++) {
        if (Math.random() > 0.99) {
            data[i] = ext ? 1.0 : 255;
        } else {
            data[i] = 0;
        }
    }

    for (let i = 0; i < 2; i++) {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, data);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        textures.push(tex);

        const fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        framebuffers.push(fbo);
    }
}

let mouse = { x: 0, y: 0, down: false };
window.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
window.addEventListener('mousedown', () => mouse.down = true);
window.addEventListener('mouseup', () => mouse.down = false);
window.addEventListener('touchmove', e => {
    e.preventDefault();
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
}, { passive: false });
window.addEventListener('touchstart', e => {
    e.preventDefault();
    mouse.down = true;
    mouse.x = e.touches[0].clientX;
    mouse.y = e.touches[0].clientY;
}, { passive: false });
window.addEventListener('touchend', () => mouse.down = false);

window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    initTextures();
});

// Initial size
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;
initTextures();

function render() {
    // 1. Sim
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[1 - currentIdx]);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(simProgram);
    
    // Bind current state
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures[currentIdx]);
    gl.uniform1i(gl.getUniformLocation(simProgram, 'u_state'), 0);
    
    gl.uniform2f(gl.getUniformLocation(simProgram, 'u_resolution'), canvas.width, canvas.height);
    gl.uniform2f(gl.getUniformLocation(simProgram, 'u_mouse'), mouse.x, mouse.y);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'u_mouseDown'), mouse.down ? 1.0 : 0.0);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'u_dt'), CONFIG.dt);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'u_kernelRadius'), CONFIG.kernelRadius);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'u_growthCenter'), CONFIG.growthCenter);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'u_growthWidth'), CONFIG.growthWidth);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'u_decay'), CONFIG.decay);
    
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    const posLoc = gl.getAttribLocation(simProgram, 'a_position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    
    // 2. Render
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(renderProgram);
    
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures[1 - currentIdx]); // Draw the NEW state
    gl.uniform1i(gl.getUniformLocation(renderProgram, 'u_state'), 0);
    gl.uniform2f(gl.getUniformLocation(renderProgram, 'u_resolution'), canvas.width, canvas.height);
    gl.uniform3fv(gl.getUniformLocation(renderProgram, 'u_colorA'), CONFIG.colorA);
    gl.uniform3fv(gl.getUniformLocation(renderProgram, 'u_colorB'), CONFIG.colorB);
    
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    const posLoc2 = gl.getAttribLocation(renderProgram, 'a_position');
    gl.enableVertexAttribArray(posLoc2);
    gl.vertexAttribPointer(posLoc2, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    
    currentIdx = 1 - currentIdx;
    requestAnimationFrame(render);
}

render();
