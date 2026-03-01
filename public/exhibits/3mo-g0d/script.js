/**
 * Glimmer
 * A WebGL Reaction-Diffusion simulation representing thought formation.
 * 
 * The system uses a variation of the Gray-Scott model, but with
 * dynamic parameters that shift based on "attention" (cursor position).
 */

const canvas = document.getElementById('gl-canvas');
const gl = canvas.getContext('webgl2');

if (!gl) {
    console.error("WebGL 2 not available");
    document.body.innerHTML = "WebGL 2 is required for this exhibit.";
}

// Configuration
const config = {
    feed: 0.037,
    kill: 0.06,
    diffA: 1.0,
    diffB: 0.5,
    timestep: 1.0,
    iterations: 8 // Steps per frame
};

// Shaders
const vertexShaderSource = `#version 300 es
in vec4 position;
void main() {
    gl_Position = position;
}`;

const simFragmentShaderSource = `#version 300 es
precision highp float;

uniform sampler2D uTexture;
uniform vec2 uResolution;
uniform vec2 uMouse;
uniform float uMouseDown;
uniform float uTime;

// Reaction-Diffusion parameters
uniform float uFeed;
uniform float uKill;
uniform float uDiffA;
uniform float uDiffB;
uniform float uTimestep;

out vec4 fragColor;

void main() {
    vec2 uv = gl_FragCoord.xy / uResolution;
    vec2 pixel = 1.0 / uResolution;

    // Laplacian convolution kernel
    // 0.05  0.2  0.05
    // 0.2   -1   0.2
    // 0.05  0.2  0.05
    
    vec4 center = texture(uTexture, uv);
    
    vec4 sum = vec4(0.0);
    sum += texture(uTexture, uv + vec2(-pixel.x, -pixel.y)) * 0.05;
    sum += texture(uTexture, uv + vec2(0.0, -pixel.y)) * 0.2;
    sum += texture(uTexture, uv + vec2(pixel.x, -pixel.y)) * 0.05;
    sum += texture(uTexture, uv + vec2(-pixel.x, 0.0)) * 0.2;
    sum += texture(uTexture, uv + vec2(0.0, 0.0)) * -1.0;
    sum += texture(uTexture, uv + vec2(pixel.x, 0.0)) * 0.2;
    sum += texture(uTexture, uv + vec2(-pixel.x, pixel.y)) * 0.05;
    sum += texture(uTexture, uv + vec2(0.0, pixel.y)) * 0.2;
    sum += texture(uTexture, uv + vec2(pixel.x, pixel.y)) * 0.05;

    float a = center.r;
    float b = center.g;

    // Reaction-Diffusion
    // A' = A + (Da * laplacianA - A * B^2 + F * (1 - A)) * dt
    // B' = B + (Db * laplacianB + A * B^2 - (K + F) * B) * dt
    
    // Vary parameters slightly based on space for interest
    float feed = uFeed + sin(uv.y * 10.0 + uTime * 0.1) * 0.002;
    float kill = uKill + cos(uv.x * 10.0 + uTime * 0.1) * 0.002;

    float newA = a + (uDiffA * sum.r - a * b * b + feed * (1.0 - a)) * uTimestep;
    float newB = b + (uDiffB * sum.g + a * b * b - (kill + feed) * b) * uTimestep;

    // Mouse interaction: inject B (stimulus)
    float dist = distance(gl_FragCoord.xy, uMouse);
    if (uMouseDown > 0.5 && dist < 50.0) {
        newB = 0.9;
    }

    // Clamp
    newA = clamp(newA, 0.0, 1.0);
    newB = clamp(newB, 0.0, 1.0);

    fragColor = vec4(newA, newB, 0.0, 1.0);
}`;

const renderFragmentShaderSource = `#version 300 es
precision highp float;

uniform sampler2D uTexture;
uniform vec2 uResolution;
uniform float uTime;

out vec4 fragColor;

// Palette mapping
vec3 palette(float t) {
    vec3 a = vec3(0.5, 0.5, 0.5);
    vec3 b = vec3(0.5, 0.5, 0.5);
    vec3 c = vec3(1.0, 1.0, 1.0);
    vec3 d = vec3(0.263, 0.416, 0.557);
    return a + b * cos(6.28318 * (c * t + d));
}

void main() {
    vec2 uv = gl_FragCoord.xy / uResolution;
    vec4 data = texture(uTexture, uv);
    
    float a = data.r;
    float b = data.g;
    
    // Visualize the concentration of B (chemical B)
    // We can map it to a color palette
    
    float val = pow(b, 0.4); // Gamma correction-ish
    
    vec3 col = vec3(0.0);
    
    // Gradient based on value
    // Dark background, glowing lines
    if (val > 0.1) {
        col = palette(val * 2.0 + uTime * 0.1);
        col *= smoothstep(0.1, 0.3, val);
    }
    
    // Add a bit of 'a' influence for background texture
    col += vec3(0.05, 0.05, 0.1) * (1.0 - a);

    fragColor = vec4(col, 1.0);
}`;

// GL Helpers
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

function createProgram(gl, vertexSource, fragmentSource) {
    const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexSource);
    const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error(gl.getProgramInfoLog(program));
        return null;
    }
    return program;
}

// Setup
const simProgram = createProgram(gl, vertexShaderSource, simFragmentShaderSource);
const renderProgram = createProgram(gl, vertexShaderSource, renderFragmentShaderSource);

// Buffers (full screen quad)
const positions = new Float32Array([
    -1, -1,
    1, -1,
    -1, 1,
    1, 1,
]);

const positionBuffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);

// Ping-pong textures for simulation
let textureA = createTexture();
let textureB = createTexture();
let framebufferA = createFramebuffer(textureA);
let framebufferB = createFramebuffer(textureB);

function createTexture() {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, canvas.width, canvas.height, 0, gl.RGBA, gl.FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    return tex;
}

function createFramebuffer(texture) {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return fb;
}

// Initial state: Fill A with 1.0, B with 0.0, and add some seed spots of B
function seed() {
    const size = canvas.width * canvas.height * 4;
    const data = new Float32Array(size);
    for (let i = 0; i < size; i += 4) {
        data[i] = 1.0; // R = A
        data[i + 1] = 0.0; // G = B
        
        // Random seed spots
        if (Math.random() < 0.01) {
            data[i + 1] = 1.0;
        }
    }
    
    gl.bindTexture(gl.TEXTURE_2D, textureA);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, canvas.width, canvas.height, 0, gl.RGBA, gl.FLOAT, data);
}

// Resize handler
function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    
    // Recreate textures
    textureA = createTexture();
    textureB = createTexture();
    framebufferA = createFramebuffer(textureA);
    framebufferB = createFramebuffer(textureB);
    
    gl.viewport(0, 0, canvas.width, canvas.height);
    seed();
}

window.addEventListener('resize', resize);
resize(); // Initial sizing

// Input state
let mouseX = 0;
let mouseY = 0;
let mouseDown = 0;

window.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = canvas.height - e.clientY; // Invert Y for GL
});
window.addEventListener('mousedown', () => mouseDown = 1);
window.addEventListener('mouseup', () => mouseDown = 0);
window.addEventListener('touchstart', e => {
    mouseDown = 1;
    mouseX = e.touches[0].clientX;
    mouseY = canvas.height - e.touches[0].clientY;
});
window.addEventListener('touchend', () => mouseDown = 0);

// Animation Loop
let time = 0;

function draw() {
    // 1. Simulation Steps
    gl.useProgram(simProgram);
    
    // Set uniforms
    gl.uniform2f(gl.getUniformLocation(simProgram, 'uResolution'), canvas.width, canvas.height);
    gl.uniform2f(gl.getUniformLocation(simProgram, 'uMouse'), mouseX, mouseY);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'uMouseDown'), mouseDown);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'uTime'), time);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'uFeed'), config.feed);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'uKill'), config.kill);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'uDiffA'), config.diffA);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'uDiffB'), config.diffB);
    gl.uniform1f(gl.getUniformLocation(simProgram, 'uTimestep'), config.timestep);

    const positionLoc = gl.getAttribLocation(simProgram, 'position');
    gl.enableVertexAttribArray(positionLoc);
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);

    // Ping-pong
    for (let i = 0; i < config.iterations; i++) {
        // Read from A, write to B
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebufferB);
        gl.bindTexture(gl.TEXTURE_2D, textureA);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        // Swap
        let tempT = textureA; textureA = textureB; textureB = tempT;
        let tempF = framebufferA; framebufferA = framebufferB; framebufferB = tempF;
    }

    // 2. Render Step
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); // Render to screen
    gl.useProgram(renderProgram);
    
    gl.uniform2f(gl.getUniformLocation(renderProgram, 'uResolution'), canvas.width, canvas.height);
    gl.uniform1f(gl.getUniformLocation(renderProgram, 'uTime'), time);
    
    gl.bindTexture(gl.TEXTURE_2D, textureA); // Render the current state
    
    const renderPosLoc = gl.getAttribLocation(renderProgram, 'position');
    gl.enableVertexAttribArray(renderPosLoc);
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.vertexAttribPointer(renderPosLoc, 2, gl.FLOAT, false, 0, 0);
    
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    time += 0.01;
    requestAnimationFrame(draw);
}

// Check for float texture support
const ext = gl.getExtension("EXT_color_buffer_float");
if (!ext) {
    alert("This browser does not support floating point textures (EXT_color_buffer_float).");
} else {
    draw();
}
