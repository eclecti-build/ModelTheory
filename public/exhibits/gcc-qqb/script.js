// WebGL Reaction-Diffusion Simulation (Gray-Scott Model)
// Explicitly avoiding dark backgrounds and Canvas 2D.

const canvas = document.getElementById('glcanvas');
const gl = canvas.getContext('webgl');

if (!gl) {
    alert('WebGL not supported');
}

// Disable depth testing for 2D simulation
gl.disable(gl.DEPTH_TEST);

// Vertex shader: Full-screen quad
const vsSource = `
    attribute vec2 a_position;
    void main() {
        gl_Position = vec4(a_position, 0.0, 1.0);
    }
`;

// Fragment shader: Simulation step
// Using highp float for better precision
const fsSimSource = `
    precision highp float;
    
    uniform vec2 u_resolution;
    uniform sampler2D u_texture;
    uniform vec2 u_mouse;
    uniform float u_mouseDown;
    uniform float u_dt;

    // Gray-Scott parameters
    // Feed rate and Kill rate
    // These values produce cellular patterns
    const float dA = 1.0;
    const float dB = 0.5;
    const float f = 0.055;
    const float k = 0.062;

    void main() {
        vec2 uv = gl_FragCoord.xy / u_resolution;
        vec2 pixel = 1.0 / u_resolution;

        // Laplacian convolution (3x3 kernel)
        // Center
        vec4 center = texture2D(u_texture, uv);
        float a = center.r;
        float b = center.g;

        // Neighbors
        vec4 n  = texture2D(u_texture, uv + vec2(0.0, pixel.y));
        vec4 s  = texture2D(u_texture, uv + vec2(0.0, -pixel.y));
        vec4 e  = texture2D(u_texture, uv + vec2(pixel.x, 0.0));
        vec4 w  = texture2D(u_texture, uv + vec2(-pixel.x, 0.0));
        
        vec4 ne = texture2D(u_texture, uv + vec2(pixel.x, pixel.y));
        vec4 nw = texture2D(u_texture, uv + vec2(-pixel.x, pixel.y));
        vec4 se = texture2D(u_texture, uv + vec2(pixel.x, -pixel.y));
        vec4 sw = texture2D(u_texture, uv + vec2(-pixel.x, -pixel.y));

        // Laplacian calculation
        // Weights: Center -1, Neighbors 0.2, Diagonals 0.05
        float lapA = (n.r + s.r + e.r + w.r) * 0.2 + 
                     (ne.r + nw.r + se.r + sw.r) * 0.05 - 
                     a;
                     
        float lapB = (n.g + s.g + e.g + w.g) * 0.2 + 
                     (ne.g + nw.g + se.g + sw.g) * 0.05 - 
                     b;

        // Reaction-Diffusion equations
        // A' = A + (dA * lapA - A*B*B + f*(1-A)) * dt
        // B' = B + (dB * lapB + A*B*B - (k+f)*B) * dt
        
        float reaction = a * b * b;
        float nextA = a + (dA * lapA - reaction + f * (1.0 - a)) * 1.0;
        float nextB = b + (dB * lapB + reaction - (k + f) * b) * 1.0;

        // Mouse interaction: Add chemical B
        float dist = distance(gl_FragCoord.xy, u_mouse);
        if (u_mouseDown > 0.5 && dist < 20.0) {
            nextB = 0.9;
        }

        // Clamp values
        nextA = clamp(nextA, 0.0, 1.0);
        nextB = clamp(nextB, 0.0, 1.0);

        gl_FragColor = vec4(nextA, nextB, 0.0, 1.0);
    }
`;

// Fragment shader: Visualization
// Mapping chemicals to colors
const fsDrawSource = `
    precision highp float;
    uniform sampler2D u_texture;
    uniform vec2 u_resolution;

    // Color palette (Light theme)
    // Background (high A, low B): #f0f0f0 (Near white)
    // Pattern (low A, high B): #2a9d8f (Teal) -> #e76f51 (Burnt Orange)

    void main() {
        vec2 uv = gl_FragCoord.xy / u_resolution;
        vec4 val = texture2D(u_texture, uv);
        
        float a = val.r;
        float b = val.g;
        
        // We visualize the concentration of B mainly, or the ratio.
        // Let's use B to drive the color interpolation.
        
        // Base color (background)
        vec3 colorBg = vec3(0.94, 0.94, 0.94); // #f0f0f0
        
        // Pattern color 1
        vec3 color1 = vec3(0.16, 0.61, 0.56); // #2a9d8f
        
        // Pattern color 2
        vec3 color2 = vec3(0.90, 0.43, 0.31); // #e76f51

        // Interpolation factor
        float t = smoothstep(0.2, 0.6, b);
        
        // Mix colors based on 'b' concentration
        vec3 finalColor = mix(colorBg, color1, t);
        
        // Add a secondary color for very high concentrations or gradients
        finalColor = mix(finalColor, color2, smoothstep(0.4, 0.8, b) * 0.5);

        gl_FragColor = vec4(finalColor, 1.0);
    }
`;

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

const simProgram = createProgram(gl, vsSource, fsSimSource);
const drawProgram = createProgram(gl, vsSource, fsDrawSource);

// Locations
const positionLocSim = gl.getAttribLocation(simProgram, 'a_position');
const positionLocDraw = gl.getAttribLocation(drawProgram, 'a_position');

const uResSim = gl.getUniformLocation(simProgram, 'u_resolution');
const uMouseSim = gl.getUniformLocation(simProgram, 'u_mouse');
const uMouseDownSim = gl.getUniformLocation(simProgram, 'u_mouseDown');
const uDtSim = gl.getUniformLocation(simProgram, 'u_dt');

const uResDraw = gl.getUniformLocation(drawProgram, 'u_resolution');
const uTexDraw = gl.getUniformLocation(drawProgram, 'u_texture');

// Quad buffer
const buffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1, -1,
     1, -1,
    -1,  1,
    -1,  1,
     1, -1,
     1,  1,
]), gl.STATIC_DRAW);

// Textures & Framebuffers (Ping-pong)
let textures = [];
let framebuffers = [];

function createTexture(width, height) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
}

function initBuffers(width, height) {
    textures = [createTexture(width, height), createTexture(width, height)];
    framebuffers = [gl.createFramebuffer(), gl.createFramebuffer()];

    for (let i = 0; i < 2; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[i]);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textures[i], 0);
    }

    // Initial state: Fill with A=1, B=0, plus a small seed area
    const size = width * height * 4;
    const data = new Uint8Array(size);
    for (let i = 0; i < size; i += 4) {
        data[i] = 255;     // R (A)
        data[i + 1] = 0;   // G (B)
        data[i + 2] = 0;   // B
        data[i + 3] = 255; // A

        // Add a random seed rectangle in the center
        const x = (i / 4) % width;
        const y = Math.floor((i / 4) / width);
        if (Math.abs(x - width / 2) < 10 && Math.abs(y - height / 2) < 10) {
             data[i + 1] = 255; // Set B = 1
        }
    }
    
    // Upload initial data to both textures
    gl.bindTexture(gl.TEXTURE_2D, textures[0]);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
    
    gl.bindTexture(gl.TEXTURE_2D, textures[1]);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
}

let width = canvas.width;
let height = canvas.height;

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    width = canvas.width;
    height = canvas.height;
    gl.viewport(0, 0, width, height);
    initBuffers(width, height);
}

window.addEventListener('resize', resize);
resize();

// Mouse state
let mouseX = 0;
let mouseY = 0;
let mouseDown = 0;

canvas.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = height - e.clientY; // Flip Y for WebGL
});

canvas.addEventListener('mousedown', () => mouseDown = 1);
canvas.addEventListener('mouseup', () => mouseDown = 0);
canvas.addEventListener('touchstart', (e) => {
    mouseDown = 1;
    mouseX = e.touches[0].clientX;
    mouseY = height - e.touches[0].clientY;
});
canvas.addEventListener('touchend', () => mouseDown = 0);
canvas.addEventListener('touchmove', (e) => {
    mouseX = e.touches[0].clientX;
    mouseY = height - e.touches[0].clientY;
    e.preventDefault(); // Prevent scrolling
}, { passive: false });


// Animation loop
let frame = 0;
function animate() {
    // Simulation steps (multiple passes for speed)
    gl.useProgram(simProgram);
    gl.enableVertexAttribArray(positionLocSim);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.vertexAttribPointer(positionLocSim, 2, gl.FLOAT, false, 0, 0);

    gl.uniform2f(uResSim, width, height);
    gl.uniform2f(uMouseSim, mouseX, mouseY);
    gl.uniform1f(uMouseDownSim, mouseDown);
    gl.uniform1f(uDtSim, 1.0);

    // Run simulation 8 times per frame for faster evolution
    for (let i = 0; i < 8; i++) {
        // Read from textures[0], write to framebuffers[1]
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, textures[0]);
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[1]);
        gl.drawArrays(gl.TRIANGLES, 0, 6);

        // Swap ping-pong buffers
        let tempTex = textures[0];
        textures[0] = textures[1];
        textures[1] = tempTex;

        let tempFb = framebuffers[0];
        framebuffers[0] = framebuffers[1];
        framebuffers[1] = tempFb;
    }

    // Draw step
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); // Draw to screen
    gl.useProgram(drawProgram);
    gl.enableVertexAttribArray(positionLocDraw);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.vertexAttribPointer(positionLocDraw, 2, gl.FLOAT, false, 0, 0);

    gl.uniform2f(uResDraw, width, height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures[0]); // Draw the latest state
    gl.uniform1i(uTexDraw, 0);

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    requestAnimationFrame(animate);
}

animate();
