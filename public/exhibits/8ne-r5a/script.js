class TruthPatterns {
    constructor() {
        this.canvas = document.getElementById('truth-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.responseText = document.getElementById('response-text');
        this.input = document.getElementById('question-input');
        this.button = document.getElementById('ask-button');

        this.particles = [];
        this.animationId = null;
        this.currentPattern = null;

        this.init();
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
    }

    init() {
        this.button.addEventListener('click', () => this.askQuestion());
        this.input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.askQuestion();
            }
        });

        // Initial idle pattern
        this.createIdlePattern();
        this.animate();
    }

    resizeCanvas() {
        const rect = this.canvas.getBoundingClientRect();
        this.canvas.width = rect.width;
        this.canvas.height = rect.height;
        this.draw();
    }

    askQuestion() {
        const question = this.input.value.trim();
        if (!question) return;

        this.analyzeQuestion(question);
        this.input.value = '';
    }

    analyzeQuestion(question) {
        const lowerQuestion = question.toLowerCase();

        // Determine response type based on question content
        if (lowerQuestion.includes('what') || lowerQuestion.includes('how') || lowerQuestion.includes('why') ||
            lowerQuestion.includes('when') || lowerQuestion.includes('where') || lowerQuestion.includes('who')) {
            this.createFactualPattern();
            this.responseText.textContent = 'Factual inquiry detected. Generating structured response...';
        } else if (lowerQuestion.includes('imagine') || lowerQuestion.includes('create') || lowerQuestion.includes('design') ||
                   lowerQuestion.includes('dream') || lowerQuestion.includes('art')) {
            this.createCreativePattern();
            this.responseText.textContent = 'Creative query detected. Unleashing imagination...';
        } else if (lowerQuestion.includes('joke') || lowerQuestion.includes('funny') || lowerQuestion.includes('laugh') ||
                   lowerQuestion.includes('humor')) {
            this.createHumorousPattern();
            this.responseText.textContent = 'Wit requested. Processing humor algorithms...';
        } else if (lowerQuestion.includes('help') || lowerQuestion.includes('assist') || lowerQuestion.includes('guide')) {
            this.createHelpfulPattern();
            this.responseText.textContent = 'Assistance needed. Activating support matrix...';
        } else if (lowerQuestion.includes('truth') || lowerQuestion.includes('real') || lowerQuestion.includes('honest')) {
            this.createTruthPattern();
            this.responseText.textContent = 'Truth-seeking detected. Revealing authentic patterns...';
        } else {
            this.createMysteriousPattern();
            this.responseText.textContent = 'Complex inquiry detected. Exploring possibilities...';
        }
    }

    createIdlePattern() {
        this.particles = [];
        for (let i = 0; i < 50; i++) {
            this.particles.push({
                x: Math.random() * this.canvas.width,
                y: Math.random() * this.canvas.height,
                vx: (Math.random() - 0.5) * 0.5,
                vy: (Math.random() - 0.5) * 0.5,
                size: Math.random() * 2 + 1,
                opacity: Math.random() * 0.5 + 0.2,
                hue: Math.random() * 60 + 200, // Blue tones
                type: 'idle'
            });
        }
        this.currentPattern = 'idle';
    }

    createFactualPattern() {
        this.particles = [];
        const centerX = this.canvas.width / 2;
        const centerY = this.canvas.height / 2;
        const radius = Math.min(this.canvas.width, this.canvas.height) * 0.3;

        for (let i = 0; i < 100; i++) {
            const angle = (i / 100) * Math.PI * 2;
            const x = centerX + Math.cos(angle) * radius;
            const y = centerY + Math.sin(angle) * radius;

            this.particles.push({
                x: x,
                y: y,
                vx: Math.cos(angle + Math.PI/2) * 2,
                vy: Math.sin(angle + Math.PI/2) * 2,
                size: 3,
                opacity: 0.8,
                hue: 220, // Blue
                type: 'factual',
                originalAngle: angle
            });
        }
        this.currentPattern = 'factual';
    }

    createCreativePattern() {
        this.particles = [];
        for (let i = 0; i < 80; i++) {
            this.particles.push({
                x: Math.random() * this.canvas.width,
                y: Math.random() * this.canvas.height,
                vx: (Math.random() - 0.5) * 3,
                vy: (Math.random() - 0.5) * 3,
                size: Math.random() * 4 + 2,
                opacity: Math.random() * 0.8 + 0.4,
                hue: Math.random() * 120 + 280, // Purple to pink
                type: 'creative',
                life: Math.random() * 300 + 200,
                maxLife: Math.random() * 300 + 200
            });
        }
        this.currentPattern = 'creative';
    }

    createHumorousPattern() {
        this.particles = [];
        const centerX = this.canvas.width / 2;
        const centerY = this.canvas.height / 2;

        for (let i = 0; i < 60; i++) {
            const angle = Math.random() * Math.PI * 2;
            const distance = Math.random() * 100 + 50;

            this.particles.push({
                x: centerX + Math.cos(angle) * distance,
                y: centerY + Math.sin(angle) * distance,
                vx: (Math.random() - 0.5) * 4,
                vy: (Math.random() - 0.5) * 4,
                size: Math.random() * 3 + 1,
                opacity: 1,
                hue: Math.random() * 60 + 40, // Yellow to orange
                type: 'humorous',
                bounceCount: 0
            });
        }
        this.currentPattern = 'humorous';
    }

    createHelpfulPattern() {
        this.particles = [];
        for (let i = 0; i < 70; i++) {
            this.particles.push({
                x: Math.random() * this.canvas.width,
                y: Math.random() * this.canvas.height,
                vx: 0,
                vy: 0,
                targetX: Math.random() * this.canvas.width,
                targetY: Math.random() * this.canvas.height,
                size: 2,
                opacity: 0.6,
                hue: 120, // Green
                type: 'helpful',
                speed: Math.random() * 2 + 1
            });
        }
        this.currentPattern = 'helpful';
    }

    createTruthPattern() {
        this.particles = [];
        const cols = 20;
        const rows = 10;
        const cellWidth = this.canvas.width / cols;
        const cellHeight = this.canvas.height / rows;

        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                if (Math.random() > 0.7) {
                    this.particles.push({
                        x: col * cellWidth + cellWidth / 2,
                        y: row * cellHeight + cellHeight / 2,
                        vx: 0,
                        vy: 0,
                        size: cellWidth * 0.8,
                        opacity: Math.random() * 0.5 + 0.3,
                        hue: Math.random() > 0.5 ? 240 : 300, // Blue or magenta
                        type: 'truth',
                        phase: Math.random() * Math.PI * 2
                    });
                }
            }
        }
        this.currentPattern = 'truth';
    }

    createMysteriousPattern() {
        this.particles = [];
        for (let i = 0; i < 40; i++) {
            this.particles.push({
                x: Math.random() * this.canvas.width,
                y: Math.random() * this.canvas.height,
                vx: (Math.random() - 0.5) * 1,
                vy: (Math.random() - 0.5) * 1,
                size: Math.random() * 5 + 3,
                opacity: Math.random() * 0.4 + 0.2,
                hue: Math.random() * 30 + 180, // Teal to blue
                type: 'mysterious',
                rotation: 0,
                rotationSpeed: (Math.random() - 0.5) * 0.1
            });
        }
        this.currentPattern = 'mysterious';
    }

    updateParticles() {
        this.particles.forEach((particle, index) => {
            switch (particle.type) {
                case 'idle':
                    particle.x += particle.vx;
                    particle.y += particle.vy;

                    // Wrap around edges
                    if (particle.x < 0) particle.x = this.canvas.width;
                    if (particle.x > this.canvas.width) particle.x = 0;
                    if (particle.y < 0) particle.y = this.canvas.height;
                    if (particle.y > this.canvas.height) particle.y = 0;
                    break;

                case 'factual':
                    const time = Date.now() * 0.001;
                    const radius = Math.min(this.canvas.width, this.canvas.height) * 0.3;
                    const centerX = this.canvas.width / 2;
                    const centerY = this.canvas.height / 2;

                    particle.x = centerX + Math.cos(particle.originalAngle + time) * radius;
                    particle.y = centerY + Math.sin(particle.originalAngle + time) * radius;
                    break;

                case 'creative':
                    particle.x += particle.vx;
                    particle.y += particle.vy;
                    particle.life--;

                    if (particle.life <= 0) {
                        particle.x = Math.random() * this.canvas.width;
                        particle.y = Math.random() * this.canvas.height;
                        particle.life = particle.maxLife;
                        particle.vx = (Math.random() - 0.5) * 3;
                        particle.vy = (Math.random() - 0.5) * 3;
                    }

                    // Bounce off edges
                    if (particle.x < 0 || particle.x > this.canvas.width) particle.vx *= -1;
                    if (particle.y < 0 || particle.y > this.canvas.height) particle.vy *= -1;
                    break;

                case 'humorous':
                    particle.x += particle.vx;
                    particle.y += particle.vy;

                    // Bounce off edges with some energy loss
                    if (particle.x < 0 || particle.x > this.canvas.width) {
                        particle.vx *= -0.8;
                        particle.bounceCount++;
                    }
                    if (particle.y < 0 || particle.y > this.canvas.height) {
                        particle.vy *= -0.8;
                        particle.bounceCount++;
                    }

                    // Fade out after too many bounces
                    if (particle.bounceCount > 5) {
                        particle.opacity *= 0.95;
                        if (particle.opacity < 0.1) {
                            this.particles.splice(index, 1);
                        }
                    }
                    break;

                case 'helpful':
                    const dx = particle.targetX - particle.x;
                    const dy = particle.targetY - particle.y;
                    const distance = Math.sqrt(dx * dx + dy * dy);

                    if (distance > 5) {
                        particle.vx = (dx / distance) * particle.speed;
                        particle.vy = (dy / distance) * particle.speed;
                        particle.x += particle.vx;
                        particle.y += particle.vy;
                    } else {
                        particle.targetX = Math.random() * this.canvas.width;
                        particle.targetY = Math.random() * this.canvas.height;
                    }
                    break;

                case 'truth':
                    particle.phase += 0.02;
                    particle.opacity = Math.sin(particle.phase) * 0.3 + 0.5;
                    break;

                case 'mysterious':
                    particle.rotation += particle.rotationSpeed;
                    particle.x += particle.vx;
                    particle.y += particle.vy;

                    // Slowly change direction
                    particle.vx += (Math.random() - 0.5) * 0.1;
                    particle.vy += (Math.random() - 0.5) * 0.1;

                    // Keep speed reasonable
                    const speed = Math.sqrt(particle.vx * particle.vx + particle.vy * particle.vy);
                    if (speed > 2) {
                        particle.vx = (particle.vx / speed) * 2;
                        particle.vy = (particle.vy / speed) * 2;
                    }
                    break;
            }
        });

        // Respawn particles if needed
        if (this.currentPattern === 'humorous' && this.particles.length < 20) {
            this.createHumorousPattern();
        }
    }

    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        this.particles.forEach(particle => {
            this.ctx.save();
            this.ctx.globalAlpha = particle.opacity;
            this.ctx.fillStyle = `hsl(${particle.hue}, 70%, 60%)`;

            this.ctx.translate(particle.x, particle.y);

            if (particle.type === 'mysterious') {
                this.ctx.rotate(particle.rotation);
            }

            if (particle.type === 'truth') {
                this.ctx.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size);
            } else {
                this.ctx.beginPath();
                this.ctx.arc(0, 0, particle.size, 0, Math.PI * 2);
                this.ctx.fill();
            }

            this.ctx.restore();
        });
    }

    animate() {
        this.updateParticles();
        this.draw();
        this.animationId = requestAnimationFrame(() => this.animate());
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new TruthPatterns();
});