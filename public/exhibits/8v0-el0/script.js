
const vsSource = `
    attribute vec2 position;
    varying vec2 vUv;
    void main() {
        vUv = position * 0.5 + 0.5;
        gl_Position = vec4(position, 0.0, 1.0);
    }
`;

const fsSimSource = `
    precision mediump float;
    uniform sampler2D uTexture;
    uniform vec2 uResolution;
    uniform vec2 uMouse;
    uniform float uMouseActive;
    uniform float uFeed;
    uniform float uKill;
    uniform float uDiffU;
    uniform float uDiffV;
    varying vec2 vUv;

    void main() {
        vec2 uv = vUv;
        vec2 pixel = 1.0 / uResolution;

        // Laplacian
        vec2 sum = vec2(0.0);
        sum += texture2D(uTexture, uv + vec2(-1.0, -1.0) * pixel).rg * 0.05;
        sum += texture2D(uTexture, uv + vec2( 0.0, -1.0) * pixel).rg * 0.2;
        sum += texture2D(uTexture, uv + vec2( 1.0, -1.0) * pixel).rg * 0.05;
        sum += texture2D(uTexture, uv + vec2(-1.0,  0.0) * pixel).rg * 0.2;
        sum += texture2D(uTexture, uv + vec2( 0.0,  0.0) * pixel).rg * -1.0;
        sum += texture2D(uTexture, uv + vec2( 1.0,  0.0) * pixel).rg * 0.2;
        sum += texture2D(uTexture, uv + vec2(-1.0,  1.0) * pixel).rg * 0.05;
        sum += texture2D(uTexture, uv + vec2( 0.0,  1.0) * pixel).rg * 0.2;
        sum += texture2D(uTexture, uv + vec2( 1.0,  1.0) * pixel).rg * 0.05;

        vec2 val = texture2D(uTexture, uv).rg;
        float u = val.r;
        float v = val.g;

        float uv2 = u * v * v;
        float du = uDiffU * sum.r - uv2 + uFeed * (1.0 - u);
        float dv = uDiffV * sum.g + uv2 - (uFeed + uKill) * v;

        u += du;
        v += dv;

        // Interaction
        if (uMouseActive > 0.5) {
            float dist = distance(gl_FragCoord.xy, uMouse); // use fragCoord for pixel distance
            if (dist < 20.0) {
                v = 0.9;
            }
        }

        gl_FragColor = vec4(clamp(u, 0.0, 1.0), clamp(v, 0.0, 1.0), 0.0, 1.0);
    }
`;

const fsRenderSource = `
    precision mediump float;
    uniform sampler2D uTexture;
    varying vec2 vUv;

    void main() {
        vec2 val = texture2D(uTexture, vUv).rg;
        float u = val.r;
        float v = val.g;
        
        vec3 col = vec3(0.0);
        // Color mapping based on v (the activator)
        float t = v * 3.5;
        
        vec3 c1 = vec3(0.05, 0.05, 0.1); // Deep dark blue
        vec3 c2 = vec3(0.2, 0.4, 0.8);   // Medium blue
        vec3 c3 = vec3(0.1, 0.8, 0.6);   // Teal/Green
        vec3 c4 = vec3(0.9, 0.9, 0.9);   // White

        if (t < 0.3) {
            col = mix(c1, c2, t / 0.3);
        } else if (t < 0.6) {
            col = mix(c2, c3, (t - 0.3) / 0.3);
        } else {
            col = mix(c3, c4, (t - 0.6) / 0.4);
        }
        
        gl_FragColor = vec4(col, 1.0);
    }
`;

class DiffusionEchoes {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.gl = this.canvas.getContext('webgl');
        
        if (!this.gl) {
            alert('WebGL not supported');
            return;
        }

        // Check for float texture support
        const ext = this.gl.getExtension('OES_texture_float');
        if (!ext) {
            console.warn('OES_texture_float not supported');
        }

        this.width = this.canvas.width;
        this.height = this.canvas.height;
        this.mouse = { x: 0, y: 0, active: false };

        this.feed = 0.0545;
        this.kill = 0.062;
        this.diffU = 1.0;
        this.diffV = 0.5;

        this.init();
        this.loop = this.loop.bind(this);
        requestAnimationFrame(this.loop);
    }

    init() {
        this.resize();
        window.addEventListener('resize', () => this.resize());
        
        this.simProgram = this.createProgram(vsSource, fsSimSource);
        this.renderProgram = this.createProgram(vsSource, fsRenderSource);

        this.setupBuffers();
        this.setupInteraction();
    }

    resize() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.canvas.width = this.width;
        this.canvas.height = this.height;
        this.gl.viewport(0, 0, this.width, this.height);
        
        // Re-init textures
        if (this.simProgram) this.setupBuffers();
    }

    createShader(type, source) {
        const shader = this.gl.createShader(type);
        this.gl.shaderSource(shader, source);
        this.gl.compileShader(shader);
        if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) {
            console.error(this.gl.getShaderInfoLog(shader));
            return null;
        }
        return shader;
    }

    createProgram(vs, fs) {
        const program = this.gl.createProgram();
        const vShader = this.createShader(this.gl.VERTEX_SHADER, vs);
        const fShader = this.createShader(this.gl.FRAGMENT_SHADER, fs);
        this.gl.attachShader(program, vShader);
        this.gl.attachShader(program, fShader);
        this.gl.linkProgram(program);
        if (!this.gl.getProgramParameter(program, this.gl.LINK_STATUS)) {
            console.error(this.gl.getProgramInfoLog(program));
            return null;
        }
        return program;
    }

    createTexture() {
        const tex = this.gl.createTexture();
        this.gl.bindTexture(this.gl.TEXTURE_2D, tex);
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_S, this.gl.CLAMP_TO_EDGE);
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_T, this.gl.CLAMP_TO_EDGE);
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MIN_FILTER, this.gl.NEAREST);
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MAG_FILTER, this.gl.NEAREST);
        return tex;
    }

    setupBuffers() {
        // Quad buffer
        const buffer = this.gl.createBuffer();
        this.gl.bindBuffer(this.gl.ARRAY_BUFFER, buffer);
        this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array([
            -1, -1, 1, -1, -1, 1, 1, 1
        ]), this.gl.STATIC_DRAW);

        // Framebuffer
        this.framebuffer = this.gl.createFramebuffer();

        // Initial state
        const pixels = new Float32Array(this.width * this.height * 4);
        for (let i = 0; i < this.width * this.height; i++) {
            pixels[i*4 + 0] = 1.0; // u
            pixels[i*4 + 1] = 0.0; // v
            pixels[i*4 + 2] = 0.0;
            pixels[i*4 + 3] = 1.0;

            // Seed center
            const x = i % this.width;
            const y = Math.floor(i / this.width);
            const dx = x - this.width / 2;
            const dy = y - this.height / 2;
            if (dx*dx + dy*dy < 400) {
                pixels[i*4 + 1] = 1.0;
            }
            
            // Random noise
            if (Math.random() < 0.0001) pixels[i*4 + 1] = 1.0;
        }

        this.textureA = this.createTexture();
        this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, this.width, this.height, 0, this.gl.RGBA, this.gl.FLOAT, pixels);

        this.textureB = this.createTexture();
        this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, this.width, this.height, 0, this.gl.RGBA, this.gl.FLOAT, pixels);
    }

    setupInteraction() {
        const updateMouse = (x, y) => {
            this.mouse.x = x;
            this.mouse.y = this.height - y;
        };

        this.canvas.addEventListener('mousedown', e => {
            this.mouse.active = true;
            updateMouse(e.clientX, e.clientY);
        });
        this.canvas.addEventListener('mousemove', e => {
            if (this.mouse.active) updateMouse(e.clientX, e.clientY);
        });
        window.addEventListener('mouseup', () => this.mouse.active = false);
        
        this.canvas.addEventListener('touchstart', e => {
            this.mouse.active = true;
            updateMouse(e.touches[0].clientX, e.touches[0].clientY);
            e.preventDefault();
        }, {passive: false});
        this.canvas.addEventListener('touchmove', e => {
            updateMouse(e.touches[0].clientX, e.touches[0].clientY);
            e.preventDefault();
        }, {passive: false});
        window.addEventListener('touchend', () => this.mouse.active = false);
    }

    loop() {
        // Simulation steps
        this.gl.useProgram(this.simProgram);
        
        const posLoc = this.gl.getAttribLocation(this.simProgram, 'position');
        this.gl.enableVertexAttribArray(posLoc);
        this.gl.vertexAttribPointer(posLoc, 2, this.gl.FLOAT, false, 0, 0);

        this.gl.uniform2f(this.gl.getUniformLocation(this.simProgram, 'uResolution'), this.width, this.height);
        this.gl.uniform2f(this.gl.getUniformLocation(this.simProgram, 'uMouse'), this.mouse.x, this.mouse.y);
        this.gl.uniform1f(this.gl.getUniformLocation(this.simProgram, 'uMouseActive'), this.mouse.active ? 1.0 : 0.0);
        this.gl.uniform1f(this.gl.getUniformLocation(this.simProgram, 'uFeed'), this.feed);
        this.gl.uniform1f(this.gl.getUniformLocation(this.simProgram, 'uKill'), this.kill);
        this.gl.uniform1f(this.gl.getUniformLocation(this.simProgram, 'uDiffU'), this.diffU);
        this.gl.uniform1f(this.gl.getUniformLocation(this.simProgram, 'uDiffV'), this.diffV);

        for (let i = 0; i < 12; i++) {
            this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.framebuffer);
            this.gl.framebufferTexture2D(this.gl.FRAMEBUFFER, this.gl.COLOR_ATTACHMENT0, this.gl.TEXTURE_2D, this.textureB, 0);
            
            this.gl.bindTexture(this.gl.TEXTURE_2D, this.textureA);
            this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4);

            let t = this.textureA;
            this.textureA = this.textureB;
            this.textureB = t;
        }

        // Render
        this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
        this.gl.useProgram(this.renderProgram);
        
        const posLocRender = this.gl.getAttribLocation(this.renderProgram, 'position');
        this.gl.enableVertexAttribArray(posLocRender);
        this.gl.vertexAttribPointer(posLocRender, 2, this.gl.FLOAT, false, 0, 0);
        
        this.gl.bindTexture(this.gl.TEXTURE_2D, this.textureA);
        this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4);

        requestAnimationFrame(this.loop);
    }
}

window.onload = () => new DiffusionEchoes('glcanvas');
