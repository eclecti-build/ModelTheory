/**
 * Neural Automata
 * A generative network simulation exploring Hebbian learning and cellular automata dynamics.
 */

class NeuralNetwork {
    constructor() {
        this.canvas = document.getElementById('canvas');
        this.ctx = this.canvas.getContext('2d');
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.neurons = [];
        this.connections = []; // Flat list for rendering efficiency? No, keep structure.
        this.params = {
            numNeurons: 150,
            connectionRadius: 150,
            activationDecay: 0.96,
            firingThreshold: 0.8,
            refractoryPeriod: 10,
            learningRate: 0.05
        };

        this.mouse = { x: 0, y: 0, active: false };
        
        this.init();
        this.bindEvents();
        this.loop = this.loop.bind(this);
        requestAnimationFrame(this.loop);
    }

    init() {
        this.width = this.canvas.width = window.innerWidth;
        this.height = this.canvas.height = window.innerHeight;
        this.neurons = [];
        this.createNeurons();
        this.createConnections();
    }

    createNeurons() {
        for (let i = 0; i < this.params.numNeurons; i++) {
            this.neurons.push({
                x: Math.random() * this.width,
                y: Math.random() * this.height,
                vx: (Math.random() - 0.5) * 0.5,
                vy: (Math.random() - 0.5) * 0.5,
                activation: 0,
                nextActivation: 0,
                refractory: 0,
                connections: [] 
            });
        }
    }

    createConnections() {
        // Simple distance-based connectivity
        this.neurons.forEach(n1 => {
            this.neurons.forEach(n2 => {
                if (n1 === n2) return;
                const dist = Math.hypot(n1.x - n2.x, n1.y - n2.y);
                if (dist < this.params.connectionRadius) {
                    n1.connections.push({
                        target: n2,
                        weight: Math.random() * 0.5, // Initial random weights
                        length: dist
                    });
                }
            });
        });
    }

    update() {
        // 1. Calculate inputs
        this.neurons.forEach(n => {
            // Spontaneous firing
            if (Math.random() < 0.005) n.activation += 0.5;

            // Decay
            n.activation *= this.params.activationDecay;
            
            // Refractory period
            if (n.refractory > 0) {
                n.refractory--;
                n.activation = 0; // Suppress activation
            }

            // Propagate signals
            // (Note: This is a simplification. Usually we'd sum inputs first. 
            // Here, we let high activation "push" to neighbors in the next step)
        });

        // 2. Transmit signals & Hebbian Learning
        this.neurons.forEach(source => {
            // If source is firing strongly
            if (source.activation > this.params.firingThreshold && source.refractory === 0) {
                source.refractory = this.params.refractoryPeriod; // Enter refractory
                
                // Pulse visual
                source.activation = 1.0; 

                // Send to neighbors
                source.connections.forEach(conn => {
                    // Signal transmission
                    conn.target.nextActivation += source.activation * conn.weight;

                    // Hebbian: If target is ALREADY active, strengthen connection
                    if (conn.target.activation > 0.5) {
                        conn.weight = Math.min(conn.weight + this.params.learningRate, 1.0);
                    }
                });
            }
        });

        // 3. Apply next activations & move
        this.neurons.forEach(n => {
            // Apply buffered activation
            if (n.nextActivation > 0) {
                n.activation += n.nextActivation;
                n.nextActivation = 0;
            }

            // Clamp
            n.activation = Math.min(n.activation, 1.0);

            // Movement
            n.x += n.vx;
            n.y += n.vy;

            // Bounce
            if (n.x < 0 || n.x > this.width) n.vx *= -1;
            if (n.y < 0 || n.y > this.height) n.vy *= -1;

            // Mouse interaction
            if (this.mouse.active) {
                const dx = n.x - this.mouse.x;
                const dy = n.y - this.mouse.y;
                const dist = Math.hypot(dx, dy);
                if (dist < 150) {
                    n.activation += (1 - dist / 150) * 0.2;
                }
            }
        });
    }

    draw() {
        // Fade effect
        this.ctx.fillStyle = 'rgba(5, 5, 16, 0.2)';
        this.ctx.fillRect(0, 0, this.width, this.height);

        // Batch drawing connections by weight/brightness to minimize state changes?
        // Actually, just drawing active ones is enough optimization for <200 nodes.
        
        this.ctx.lineWidth = 1;
        
        // Draw Connections
        this.neurons.forEach(n => {
            if (n.activation < 0.1) return;

            n.connections.forEach(conn => {
                if (conn.weight < 0.1) return;

                const strength = n.activation * conn.weight;
                if (strength > 0.05) {
                    this.ctx.beginPath();
                    this.ctx.strokeStyle = `rgba(0, 255, 255, ${strength})`;
                    this.ctx.moveTo(n.x, n.y);
                    this.ctx.lineTo(conn.target.x, conn.target.y);
                    this.ctx.stroke();
                }
            });
        });

        // Draw Nodes
        this.neurons.forEach(n => {
            const size = 2 + n.activation * 4;
            const alpha = 0.2 + n.activation * 0.8;
            
            this.ctx.beginPath();
            // Color shift based on activation: Blue -> White/Cyan
            this.ctx.fillStyle = `rgba(${n.activation * 255}, 255, 255, ${alpha})`;
            this.ctx.arc(n.x, n.y, size, 0, Math.PI * 2);
            this.ctx.fill();
        });
    }

    loop() {
        this.update();
        this.draw();
        requestAnimationFrame(this.loop);
    }

    bindEvents() {
        window.addEventListener('resize', () => this.init());
        
        const updateMouse = (e) => {
            this.mouse.x = e.clientX;
            this.mouse.y = e.clientY;
        };

        this.canvas.addEventListener('mousemove', updateMouse);
        this.canvas.addEventListener('mousedown', () => this.mouse.active = true);
        this.canvas.addEventListener('mouseup', () => this.mouse.active = false);
        
        this.canvas.addEventListener('touchstart', (e) => {
            this.mouse.x = e.touches[0].clientX;
            this.mouse.y = e.touches[0].clientY;
            this.mouse.active = true;
        }, {passive: false});
        this.canvas.addEventListener('touchend', () => this.mouse.active = false);
        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault(); // Prevent scrolling
            this.mouse.x = e.touches[0].clientX;
            this.mouse.y = e.touches[0].clientY;
        }, {passive: false});

        document.getElementById('reset').addEventListener('click', () => this.init());
    }
}

// Start
new NeuralNetwork();
