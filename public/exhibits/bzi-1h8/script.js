const canvas = document.getElementById('glcanvas');
const gl = canvas.getContext('webgl');

if (!gl) {
    alert('WebGL not supported');
}

// Vertex shader
const vsSource = `
    attribute vec4 aVertexPosition;
    void main() {
        gl_Position = aVertexPosition;
    }
`;

// Fragment shader
const fsSource = `
    precision highp float;
    uniform vec2 u_resolution;
    uniform float u_time;
    uniform vec2 u_mouse;

    // Hash function
    float hash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
    }

    // 2D Rotation
    mat2 rot(float a) {
        float s = sin(a);
        float c = cos(a);
        return mat2(c, -s, s, c);
    }

    // SDF Primitives
    float sdBox(vec2 p, vec2 b) {
        vec2 d = abs(p) - b;
        return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
    }
    
    float sdCircle(vec2 p, float r) {
        return length(p) - r;
    }
    
    float sdHex(vec2 p, float r) {
        const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
        p = abs(p);
        p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
        p -= vec2(clamp(p.x, -k.z*r, k.z*r), r);
        return length(p) * sign(p.y);
    }

    // Scene Distance Field
    float map(vec2 p) {
        vec2 id = floor(p);
        vec2 gv = fract(p) - 0.5;
        
        float n = hash(id); // Random seed for this cell
        
        // Skip some cells
        if (n < 0.2) return 1.0;
        
        // Random rotation
        float angle = (n * 10.0) + u_time * (n - 0.5);
        gv *= rot(angle);
        
        float d = 1.0;
        
        // Choose shape based on hash
        if (n < 0.4) {
            d = sdBox(gv, vec2(0.3, 0.1));
            d = min(d, sdBox(gv, vec2(0.1, 0.3))); // Cross
        } else if (n < 0.6) {
            d = sdCircle(gv, 0.25);
            d = max(d, -sdCircle(gv, 0.15)); // Ring
        } else if (n < 0.8) {
            d = sdHex(gv, 0.25);
        } else {
            // Complex shape
            d = sdBox(gv, vec2(0.3, 0.05));
            d = min(d, sdBox(gv * rot(1.57), vec2(0.3, 0.05)));
            d = min(d, sdCircle(gv, 0.1));
        }
        
        // Interaction: mouse distorts field
        vec2 m = (u_mouse / u_resolution.y) * 8.0; // Approximate grid coords
        // Actually, just pass uniform dist
        // Let's keep it simple: just basic shape
        
        return d;
    }

    void main() {
        // Normalized pixel coordinates (from 0 to 1)
        vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / u_resolution.y;
        vec2 m = (u_mouse.xy - 0.5 * u_resolution.xy) / u_resolution.y;
        
        // Zoom/Scale
        float scale = 8.0;
        vec2 p = uv * scale;
        
        // Mouse warp
        float distToMouse = length(uv - m);
        float warp = smoothstep(0.5, 0.0, distToMouse);
        p -= (p - m * scale) * warp * 0.2; // Pull towards mouse

        // Calc SDF
        float d = map(p);
        
        // Coloring
        vec3 col = vec3(0.0);
        
        // Base color palette
        vec3 colorA = vec3(0.1, 0.8, 0.9); // Cyan
        vec3 colorB = vec3(0.9, 0.1, 0.5); // Pink
        vec3 color = mix(colorA, colorB, hash(floor(p)) + sin(u_time * 0.5));
        
        // Glow logic
        float glow = 0.015 / (abs(d) + 0.001);
        col += color * glow;
        
        // Core
        float core = smoothstep(0.01, 0.0, abs(d));
        col += vec3(1.0) * core;
        
        // Background scanlines
        float scanline = sin(uv.y * 400.0 + u_time * 10.0) * 0.05;
        col += scanline;
        
        // Vignette
        col *= 1.0 - length(uv * 0.8);

        gl_FragColor = vec4(col, 1.0);
    }
`;

function initShaderProgram(gl, vsSource, fsSource) {
    const vertexShader = loadShader(gl, gl.VERTEX_SHADER, vsSource);
    const fragmentShader = loadShader(gl, gl.FRAGMENT_SHADER, fsSource);

    const shaderProgram = gl.createProgram();
    gl.attachShader(shaderProgram, vertexShader);
    gl.attachShader(shaderProgram, fragmentShader);
    gl.linkProgram(shaderProgram);

    if (!gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) {
        console.error('Unable to initialize the shader program: ' + gl.getProgramInfoLog(shaderProgram));
        return null;
    }

    return shaderProgram;
}

function loadShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('An error occurred compiling the shaders: ' + gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
    }

    return shader;
}

const shaderProgram = initShaderProgram(gl, vsSource, fsSource);

const programInfo = {
    program: shaderProgram,
    attribLocations: {
        vertexPosition: gl.getAttribLocation(shaderProgram, 'aVertexPosition'),
    },
    uniformLocations: {
        resolution: gl.getUniformLocation(shaderProgram, 'u_resolution'),
        time: gl.getUniformLocation(shaderProgram, 'u_time'),
        mouse: gl.getUniformLocation(shaderProgram, 'u_mouse'),
    },
};

// Buffers
const positionBuffer = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
const positions = [
    -1.0,  1.0,
     1.0,  1.0,
    -1.0, -1.0,
     1.0, -1.0,
];
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);

// Rendering
let mouseX = 0;
let mouseY = 0;

canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = rect.height - (e.clientY - rect.top); // Flip Y for GL
});

// Touch support
canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches[0];
    mouseX = touch.clientX - rect.left;
    mouseY = rect.height - (touch.clientY - rect.top);
}, { passive: false });


function render(now) {
    now *= 0.001; // convert to seconds

    // Resize
    const displayWidth = canvas.clientWidth;
    const displayHeight = canvas.clientHeight;
    if (canvas.width !== displayWidth || canvas.height !== displayHeight) {
        canvas.width = displayWidth;
        canvas.height = displayHeight;
        gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    }

    gl.clearColor(0.0, 0.0, 0.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(programInfo.program);

    // Set attributes
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.vertexAttribPointer(programInfo.attribLocations.vertexPosition, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(programInfo.attribLocations.vertexPosition);

    // Set uniforms
    gl.uniform2f(programInfo.uniformLocations.resolution, canvas.width, canvas.height);
    gl.uniform1f(programInfo.uniformLocations.time, now);
    gl.uniform2f(programInfo.uniformLocations.mouse, mouseX, mouseY);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    requestAnimationFrame(render);
}

requestAnimationFrame(render);
