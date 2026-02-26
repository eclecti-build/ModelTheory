(function() {
    const canvas = document.getElementById('gl-canvas');
    const gl = canvas.getContext('webgl');

    if (!gl) {
        console.error('WebGL not supported');
        return;
    }

    // Vertex shader for a full-screen quad
    const vsSource = `
        attribute vec2 position;
        varying vec2 vUv;
        void main() {
            vUv = position * 0.5 + 0.5;
            gl_Position = vec4(position, 0.0, 1.0);
        }
    `;

    // Fragment shader for the fluid simulation (wave equation)
    const simulationFsSource = `
        precision mediump float;
        varying vec2 vUv;
        uniform sampler2D uCurrent;
        uniform sampler2D uPrev;
        uniform vec2 uResolution;
        uniform vec2 uMouse;
        uniform float uMouseDown;
        uniform float uTime;

        void main() {
            vec2 pixel = 1.0 / uResolution;
            
            float current = texture2D(uCurrent, vUv).r;
            float prev = texture2D(uPrev, vUv).r;

            // Simple wave equation simulation
            float left = texture2D(uCurrent, vUv + vec2(-pixel.x, 0.0)).r;
            float right = texture2D(uCurrent, vUv + vec2(pixel.x, 0.0)).r;
            float top = texture2D(uCurrent, vUv + vec2(0.0, -pixel.y)).r;
            float bottom = texture2D(uCurrent, vUv + vec2(0.0, pixel.y)).r;

            float next = (left + right + top + bottom) * 0.5 - prev;
            next *= 0.99; // Damping

            // Mouse interaction
            if (uMouseDown > 0.5) {
                float dist = distance(vUv, uMouse);
                if (dist < 0.02) {
                    next += 0.5 * (1.0 - dist / 0.02);
                }
            }

            gl_FragColor = vec4(next, next, next, 1.0);
        }
    `;

    // Fragment shader for rendering the displacement
    const renderFsSource = `
        precision mediump float;
        varying vec2 vUv;
        uniform sampler2D uSimulation;
        uniform float uTime;
        uniform vec2 uResolution;

        // Simple noise function
        float random (vec2 st) {
            return fract(sin(dot(st.xy, vec2(12.9898,78.233))) * 43758.5453123);
        }

        void main() {
            vec2 pixel = 1.0 / uResolution;
            float center = texture2D(uSimulation, vUv).r;
            float left = texture2D(uSimulation, vUv + vec2(-pixel.x, 0.0)).r;
            float top = texture2D(uSimulation, vUv + vec2(0.0, -pixel.y)).r;

            // Calculate gradient/normals for distortion
            vec2 distortion = vec2(center - left, center - top) * 0.1;
            
            vec2 uv = vUv + distortion;

            // Generative color field
            float r = 0.5 + 0.5 * sin(uTime * 0.2 + uv.x * 3.0 + uv.y * 2.0 + center * 5.0);
            float g = 0.5 + 0.5 * sin(uTime * 0.3 + uv.y * 4.0 + uv.x * 1.0 + center * 3.0);
            float b = 0.5 + 0.5 * sin(uTime * 0.1 + (uv.x + uv.y) * 2.0 + center * 8.0);

            vec3 color = vec3(r, g, b) * (0.8 + 0.2 * center);
            color += center * 0.4; // Add a bit of glow to ripples

            gl_FragColor = vec4(color, 1.0);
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

    const simProgram = createProgram(gl, vsSource, simulationFsSource);
    const renderProgram = createProgram(gl, vsSource, renderFsSource);

    const positions = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
    const posBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);

    function createTexture(width, height) {
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return texture;
    }

    function createFramebuffer(texture) {
        const fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        return fb;
    }

    let width, height;
    let textures = [];
    let framebuffers = [];
    let currentIdx = 0;

    function resize() {
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        canvas.width = width;
        canvas.height = height;

        // Recreate textures and framebuffers on resize
        textures = [createTexture(width, height), createTexture(width, height), createTexture(width, height)];
        framebuffers = [createFramebuffer(textures[0]), createFramebuffer(textures[1]), createFramebuffer(textures[2])];
        gl.viewport(0, 0, width, height);
    }

    window.addEventListener('resize', resize);
    resize();

    let mouse = { x: 0.5, y: 0.5, down: 0 };
    canvas.addEventListener('mousemove', e => {
        const rect = canvas.getBoundingClientRect();
        mouse.x = (e.clientX - rect.left) / width;
        mouse.y = 1.0 - (e.clientY - rect.top) / height;
    });
    canvas.addEventListener('mousedown', () => mouse.down = 1);
    canvas.addEventListener('mouseup', () => mouse.down = 0);
    // Touch support
    canvas.addEventListener('touchstart', e => {
        mouse.down = 1;
        const rect = canvas.getBoundingClientRect();
        mouse.x = (e.touches[0].clientX - rect.left) / width;
        mouse.y = 1.0 - (e.touches[0].clientY - rect.top) / height;
    });
    canvas.addEventListener('touchmove', e => {
        const rect = canvas.getBoundingClientRect();
        mouse.x = (e.touches[0].clientX - rect.left) / width;
        mouse.y = 1.0 - (e.touches[0].clientY - rect.top) / height;
    });
    canvas.addEventListener('touchend', () => mouse.down = 0);

    const posAttribSim = gl.getAttribLocation(simProgram, 'position');
    const posAttribRender = gl.getAttribLocation(renderProgram, 'position');

    function render(time) {
        time *= 0.001; // convert to seconds

        // Simulation step
        const nextIdx = (currentIdx + 1) % 3;
        const prevIdx = (currentIdx + 2) % 3;

        gl.useProgram(simProgram);
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[nextIdx]);
        
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, textures[currentIdx]);
        gl.uniform1i(gl.getUniformLocation(simProgram, 'uCurrent'), 0);
        
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, textures[prevIdx]);
        gl.uniform1i(gl.getUniformLocation(simProgram, 'uPrev'), 1);

        gl.uniform2f(gl.getUniformLocation(simProgram, 'uResolution'), width, height);
        gl.uniform2f(gl.getUniformLocation(simProgram, 'uMouse'), mouse.x, mouse.y);
        gl.uniform1f(gl.getUniformLocation(simProgram, 'uMouseDown'), mouse.down);
        gl.uniform1f(gl.getUniformLocation(simProgram, 'uTime'), time);

        gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
        gl.enableVertexAttribArray(posAttribSim);
        gl.vertexAttribPointer(posAttribSim, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        currentIdx = nextIdx;

        // Final render to screen
        gl.useProgram(renderProgram);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, textures[currentIdx]);
        gl.uniform1i(gl.getUniformLocation(renderProgram, 'uSimulation'), 0);

        gl.uniform1f(gl.getUniformLocation(renderProgram, 'uTime'), time);
        gl.uniform2f(gl.getUniformLocation(renderProgram, 'uResolution'), width, height);

        gl.enableVertexAttribArray(posAttribRender);
        gl.vertexAttribPointer(posAttribRender, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        requestAnimationFrame(render);
    }

    requestAnimationFrame(render);
})();
