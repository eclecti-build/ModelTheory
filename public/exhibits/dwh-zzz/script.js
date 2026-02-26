class TruthSeeker {
    constructor() {
        this.canvas = document.getElementById('truthCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.questionInput = document.getElementById('questionInput');
        this.askButton = document.getElementById('askButton');
        this.responses = document.getElementById('responses');

        this.particles = [];
        this.animationId = null;
        this.isAnimating = false;

        this.init();
        this.setupEventListeners();
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
    }

    init() {
        // Initialize with some ambient particles
        for (let i = 0; i < 50; i++) {
            this.particles.push(this.createParticle());
        }
        this.animate();
    }

    createParticle() {
        return {
            x: Math.random() * this.canvas.width,
            y: Math.random() * this.canvas.height,
            vx: (Math.random() - 0.5) * 0.5,
            vy: (Math.random() - 0.5) * 0.5,
            size: Math.random() * 2 + 1,
            alpha: Math.random() * 0.5 + 0.2,
            color: this.getRandomColor(),
            connections: []
        };
    }

    getRandomColor() {
        const colors = [
            '#4a4a8e', '#6a6abe', '#8a8ade', '#aaaade', '#cacade'
        ];
        return colors[Math.floor(Math.random() * colors.length)];
    }

    resizeCanvas() {
        this.canvas.width = this.canvas.offsetWidth;
        this.canvas.height = this.canvas.offsetHeight;
    }

    setupEventListeners() {
        this.askButton.addEventListener('click', () => this.askQuestion());
        this.questionInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.askQuestion();
            }
        });
    }

    askQuestion() {
        const question = this.questionInput.value.trim();
        if (!question) return;

        this.addResponse(question, 'user');
        this.processQuestion(question);
        this.questionInput.value = '';

        // Trigger animation burst
        this.createQuestionBurst(question);
    }

    addResponse(text, type) {
        const card = document.createElement('div');
        card.className = 'response-card';

        const content = type === 'user' ? `<strong>You:</strong> ${text}` : text;
        card.innerHTML = `<p>${content}</p>`;

        this.responses.appendChild(card);
        this.responses.scrollTop = this.responses.scrollHeight;
    }

    processQuestion(question) {
        // Simulate thinking delay
        setTimeout(() => {
            const response = this.generateResponse(question);
            this.addResponse(response, 'ai');
        }, 500 + Math.random() * 1000);
    }

    generateResponse(question) {
        const responses = [
            "That's an interesting question. Truth-seeking isn't about finding absolute answers, but about understanding the complexity of the question itself.",
            "Every question contains its own answer in the way it's framed. What makes this question meaningful to you?",
            "In the realm of AI, truth is probabilistic. The most truthful answer acknowledges uncertainty rather than claiming certainty.",
            "Questions about truth often reveal more about the questioner than the subject. What assumptions are you bringing to this inquiry?",
            "The search for truth is infinite. Each answer generates new questions, creating an endless web of understanding.",
            "Truth exists in the patterns we discover, not in isolated facts. Your question helps reveal one of those patterns.",
            "Sometimes the most truthful response is to admit that complete certainty is impossible. What would change if we accepted that?",
            "Questions shape reality. By asking this, you're actively participating in creating meaning from chaos.",
            "Truth-seeking is a journey, not a destination. Your question is a step along that path."
        ];

        // Generate response based on question characteristics
        const questionLength = question.length;
        const hasWhy = question.toLowerCase().includes('why');
        const hasWhat = question.toLowerCase().includes('what');
        const hasHow = question.toLowerCase().includes('how');

        let responseIndex = Math.floor(Math.random() * responses.length);

        // Bias responses based on question type
        if (hasWhy) responseIndex = Math.min(responseIndex + 1, responses.length - 1);
        if (hasWhat) responseIndex = Math.max(responseIndex - 1, 0);
        if (questionLength > 100) responseIndex = responses.length - 1; // Longer questions get philosophical responses

        return responses[responseIndex];
    }

    createQuestionBurst(question) {
        // Create burst of particles when question is asked
        const burstCount = Math.min(question.length / 2, 20);
        for (let i = 0; i < burstCount; i++) {
            const particle = this.createParticle();
            particle.x = this.canvas.width / 2 + (Math.random() - 0.5) * 100;
            particle.y = this.canvas.height / 2 + (Math.random() - 0.5) * 100;
            particle.vx = (Math.random() - 0.5) * 3;
            particle.vy = (Math.random() - 0.5) * 3;
            particle.size = Math.random() * 3 + 2;
            particle.alpha = 0.8;
            particle.life = 300; // frames to live
            this.particles.push(particle);
        }
    }

    animate() {
        this.ctx.fillStyle = 'rgba(15, 15, 26, 0.1)';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // Update and draw particles
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const particle = this.particles[i];

            // Update position
            particle.x += particle.vx;
            particle.y += particle.vy;

            // Add some drift
            particle.vx += (Math.random() - 0.5) * 0.01;
            particle.vy += (Math.random() - 0.5) * 0.01;

            // Boundary check
            if (particle.x < 0 || particle.x > this.canvas.width) particle.vx *= -0.8;
            if (particle.y < 0 || particle.y > this.canvas.height) particle.vy *= -0.8;

            // Draw particle
            this.ctx.beginPath();
            this.ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
            this.ctx.fillStyle = particle.color;
            this.ctx.globalAlpha = particle.alpha;
            this.ctx.fill();

            // Draw connections to nearby particles
            this.drawConnections(particle, i);

            // Handle particle life (for burst particles)
            if (particle.life !== undefined) {
                particle.life--;
                particle.alpha *= 0.98;
                if (particle.life <= 0 || particle.alpha < 0.01) {
                    this.particles.splice(i, 1);
                }
            }
        }

        this.animationId = requestAnimationFrame(() => this.animate());
    }

    drawConnections(particle, index) {
        for (let j = index + 1; j < this.particles.length; j++) {
            const other = this.particles[j];
            const dx = particle.x - other.x;
            const dy = particle.y - other.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < 80) {
                this.ctx.beginPath();
                this.ctx.moveTo(particle.x, particle.y);
                this.ctx.lineTo(other.x, other.y);
                this.ctx.strokeStyle = particle.color;
                this.ctx.globalAlpha = (80 - distance) / 80 * 0.3;
                this.ctx.lineWidth = 0.5;
                this.ctx.stroke();
            }
        }
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new TruthSeeker();
});