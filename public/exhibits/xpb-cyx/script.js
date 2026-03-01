const canvas = document.getElementById('canvas');
const gl = canvas.getContext('webgl');

if (!gl) {
    alert('WebGL not supported');
}

// --- Shader Sources ---

const vertShaderSource = `
    attribute vec2 position;
    void main() {
        gl_Position = vec4(position, 0.0, 1.0);
    }
`;

const fragShaderSource = `
    precision highp float;
    uniform vec2 u_resolution;
    uniform sampler2D u_texture;
    uniform vec2 u_mouse;
    uniform int u_click;
    uniform float u_feed;
    uniform float u_kill;

    void main() {
        vec2 uv = gl_FragCoord.xy / u_resolution;
        vec2 step = 1.0 / u_resolution;

        vec4 center = texture2D(u_texture, uv);
        float a = center.r;
        float b = center.g;

        // Laplacian
        vec4 sum = vec4(0.0);
        sum += texture2D(u_texture, uv + vec2(-1.0, -1.0) * step) * 0.05;
        sum += texture2D(u_texture, uv + vec2( 0.0, -1.0) * step) * 0.2;
        sum += texture2D(u_texture, uv + vec2( 1.0, -1.0) * step) * 0.05;
        
        sum += texture2D(u_texture, uv + vec2(-1.0,  0.0) * step) * 0.2;
        sum += center * -1.0;
        sum += texture2D(u_texture, uv + vec2( 1.0,  0.0) * step) * 0.2;
        
        sum += texture2D(u_texture, uv + vec2(-1.0,  1.0) * step) * 0.05;
        sum += texture2D(u_texture, uv + vec2( 0.0,  1.0) * step) * 0.2;
        sum += texture2D(u_texture, uv + vec2( 1.0,  1.0) * step) * 0.05;

        float lapA = sum.r;
        float lapB = sum.g;

        // Gray-Scott
        float f = u_feed;
        float k = u_kill;

        // Spatial variation for interest
        // f += (uv.y - 0.5) * 0.005; 
        
        float reaction = a * b * b;
        
        float newA = a + (1.0 * lapA - reaction + f * (1.0 - a));
        float newB = b + (0.5 * lapB + reaction - (k + f) * b);

        // Mouse interaction
        float dist = distance(gl_FragCoord.xy, u_mouse);
        if (u_click > 0 && dist < 20.0) {
            newB = 0.9;
        }

        gl_FragColor = vec4(clamp(newA, 0.0, 1.0), clamp(newB, 0.0, 1.0), 0.0, 1.0);
    }
`;

const renderFragSource = `
    precision highp float;
    uniform vec2 u_resolution;
    uniform sampler2D u_texture;

    void main() {
        vec2 uv = gl_FragCoord.xy / u_resolution;
        float b = texture2D(u_texture, uv).g;
        
        // Color Palette: Deep Space -> Cyan -> White -> Gold
        vec3 col = vec3(0.0);
        float val = pow(b, 0.5); // gamma

        vec3 c1 = vec3(0.05, 0.05, 0.1);
        vec3 c2 = vec3(0.0, 0.6, 0.8);
        vec3 c3 = vec3(0.9, 0.9, 0.95);
        vec3 c4 = vec3(1.0, 0.8, 0.2);

        col = mix(c1, c2, smoothstep(0.1, 0.35, val));
        col = mix(col, c3, smoothstep(0.35, 0.6, val));
        col = mix(col, c4, smoothstep(0.6, 0.9, val));

        gl_FragColor = vec4(col, 1.0);
    }
`;

// --- WebGL Helpers ---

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

function createProgram(gl, vertexShader, fragmentShader) {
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

// --- Setup ---

let width, height;
let simProgram, renderProgram;
let textureA, textureB;
let fboA, fboB;
let positionBuffer;
let locations = {}; // Cache uniform locations

// Initial Params (Mitosis / Soliton regime)
let params = {
    feed: 0.037,
    kill: 0.06
};

let mouse = { x: 0, y: 0, down: false };

function init() {
    resize();
    window.addEventListener('resize', resize);

    // Compile Shaders
    const vs = createShader(gl, gl.VERTEX_SHADER, vertShaderSource);
    const fsSim = createShader(gl, gl.FRAGMENT_SHADER, fragShaderSource);
    const fsRender = createShader(gl, gl.FRAGMENT_SHADER, renderFragSource);

    simProgram = createProgram(gl, vs, fsSim);
    renderProgram = createProgram(gl, vs, fsRender);

    // Cache locations
    locations.sim = {
        res: gl.getUniformLocation(simProgram, 'u_resolution'),
        tex: gl.getUniformLocation(simProgram, 'u_texture'),
        mouse: gl.getUniformLocation(simProgram, 'u_mouse'),
        click: gl.getUniformLocation(simProgram, 'u_click'),
        feed: gl.getUniformLocation(simProgram, 'u_feed'),
        kill: gl.getUniformLocation(simProgram, 'u_kill'),
        pos: gl.getAttribLocation(simProgram, 'position')
    };
    locations.render = {
        res: gl.getUniformLocation(renderProgram, 'u_resolution'),
        tex: gl.getUniformLocation(renderProgram, 'u_texture'),
        pos: gl.getAttribLocation(renderProgram, 'position')
    };

    // Full screen quad
    positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1, 1, -1, -1, 1,
        -1, 1, 1, -1, 1, 1,
    ]), gl.STATIC_DRAW);

    // Check float texture support
    const ext = gl.getExtension('OES_texture_float');
    if (!ext) console.warn('Float textures not supported');

    seed();

    // Interaction
    canvas.addEventListener('mousemove', e => {
        const rect = canvas.getBoundingClientRect();
        mouse.x = e.clientX - rect.left;
        mouse.y = height - (e.clientY - rect.top);
        if (e.buttons > 0) mouse.down = true;
    });
    canvas.addEventListener('mousedown', () => mouse.down = true);
    canvas.addEventListener('mouseup', () => mouse.down = false);
    
    canvas.addEventListener('touchmove', e => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        mouse.x = e.touches[0].clientX - rect.left;
        mouse.y = height - (e.touches[0].clientY - rect.top);
        mouse.down = true;
    }, {passive: false});
    canvas.addEventListener('touchend', () => mouse.down = false);

    window.addEventListener('wheel', e => {
        const delta = e.deltaY * 0.00005;
        params.feed += delta;
        params.kill -= delta; 
        params.feed = Math.max(0.01, Math.min(0.1, params.feed));
        params.kill = Math.max(0.03, Math.min(0.07, params.kill));
    });

    animate();
}

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
    createFramebuffers();
    seed();
}

function createFramebuffers() {
    textureA = createTexture();
    fboA = createFBO(textureA);
    textureB = createTexture();
    fboB = createFBO(textureB);
}

function createTexture() {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
}

function createFBO(tex) {
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return fbo;
}

function seed() {
    const size = width * height * 4;
    const data = new Float32Array(size);
    for (let i = 0; i < size; i += 4) {
        data[i] = 1.0;     // A
        data[i+1] = 0.0;   // B
        if (Math.random() < 0.05 && 
            Math.abs((i/4)%width - width/2) < 20 && 
            Math.abs(Math.floor((i/4)/width) - height/2) < 20) {
             data[i+1] = 1.0; // Seed in center
        }
    }
    gl.bindTexture(gl.TEXTURE_2D, textureA);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.FLOAT, data);
    gl.bindTexture(gl.TEXTURE_2D, textureB);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.FLOAT, data);
}

function step(srcTex, dstFbo) {
    gl.useProgram(simProgram);
    gl.bindFramebuffer(gl.FRAMEBUFFER, dstFbo);
    
    gl.uniform2f(locations.sim.res, width, height);
    gl.uniform2f(locations.sim.mouse, mouse.x, mouse.y);
    gl.uniform1i(locations.sim.click, mouse.down ? 1 : 0);
    gl.uniform1f(locations.sim.feed, params.feed);
    gl.uniform1f(locations.sim.kill, params.kill);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.uniform1i(locations.sim.tex, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.enableVertexAttribArray(locations.sim.pos);
    gl.vertexAttribPointer(locations.sim.pos, 2, gl.FLOAT, false, 0, 0);
    
    gl.drawArrays(gl.TRIANGLES, 0, 6);
}

function render(srcTex) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(renderProgram);
    
    gl.uniform2f(locations.render.res, width, height);
    
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.uniform1i(locations.render.tex, 0);
    
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.enableVertexAttribArray(locations.render.pos);
    gl.vertexAttribPointer(locations.render.pos, 2, gl.FLOAT, false, 0, 0);
    
    gl.drawArrays(gl.TRIANGLES, 0, 6);
}

function animate() {
    requestAnimationFrame(animate);

    // Multiple steps for speed
    for(let i=0; i<8; i++) {
        step(textureA, fboB);
        
        // Swap
        let tempT = textureA;
        textureA = textureB;
        textureB = tempT;
        
        let tempF = fboA;
        fboA = fboB;
        fboB = tempF;
    }

    render(textureA);
}

init();
