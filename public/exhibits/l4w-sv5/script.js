// Truth-Seeking Explorer - Interactive Canvas Experience
class TruthExplorer {
    constructor() {
        this.canvas = document.getElementById('explorer-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.questionDisplay = document.getElementById('question-display');
        this.explorationCount = document.getElementById('exploration-count');

        this.questions = [
            "Why do we exist?",
            "What is consciousness?",
            "Are we alone in the universe?",
            "What happens after we die?",
            "Can machines think?",
            "What is the meaning of life?",
            "Why does time flow forward?",
            "Do we have free will?",
            "What is reality?",
            "Can we trust our senses?",
            "Why do we dream?",
            "What is infinity?",
            "Are there parallel universes?",
            "What is love?",
            "Why does mathematics work?",
            "Can we predict the future?",
            "What is intelligence?",
            "Why do we feel emotions?",
            "Is there a god?",
            "What is the nature of truth?",
            "Why does entropy increase?",
            "Can we achieve immortality?",
            "What is the self?",
            "Why do we remember the past?",
            "What is beauty?",
            "Can we understand everything?",
            "Why do stars shine?",
            "What is the purpose of suffering?",
            "Are numbers real?",
            "Why does the universe exist?"
        ];

        this.insights = [
            "The universe is 13.8 billion years old, yet we're just beginning to understand it.",
            "Every atom in your body was forged in the heart of a star.",
            "There are more possible games of chess than atoms in the observable universe.",
            "The human brain contains about 86 billion neurons.",
            "Light takes 8 minutes to travel from the Sun to Earth.",
            "The universe is expanding at an accelerating rate.",
            "Quantum mechanics tells us that particles can be in multiple places at once.",
            "DNA contains the instructions for building every living thing on Earth.",
            "The speed of light is 299,792,458 meters per second.",
            "Black holes bend space-time itself.",
            "There are more bacterial cells in your body than human cells.",
            "The Earth is 4.54 billion years old.",
            "Evolution by natural selection explains the diversity of life.",
            "Energy cannot be created or destroyed, only transformed.",
            "The placebo effect shows the power of belief over biology.",
            "Memories are reconstructed, not stored like video recordings.",
            "Consciousness emerges from complex neural networks.",
            "The universe began with the Big Bang.",
            "Gravity is the curvature of space-time caused by mass and energy.",
            "Life on Earth emerged about 3.5 billion years ago."
        ];

        this.explorations = 0;
        this.particles = [];
        this.reveals = [];

        this.resize();
        this.setupEventListeners();
        this.animate();

        // Initial question
        this.updateDisplay("Click anywhere to begin your exploration...");
    }

    resize() {
        const rect = this.canvas.getBoundingClientRect();
        this.canvas.width = rect.width * window.devicePixelRatio;
        this.canvas.height = rect.height * window.devicePixelRatio;
        this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
        this.canvas.style.width = rect.width + 'px';
        this.canvas.style.height = rect.height + 'px';
    }

    setupEventListeners() {
        this.canvas.addEventListener('click', (e) => this.handleClick(e));
        window.addEventListener('resize', () => this.resize());
    }

    handleClick(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        this.createParticles(x, y);
        this.revealTruth(x, y);
        this.explorations++;
        this.explorationCount.textContent = this.explorations;
    }

    createParticles(x, y) {
        // Create burst of particles
        for (let i = 0; i < 12; i++) {
            const angle = (Math.PI * 2 * i) / 12;
            const velocity = 2 + Math.random() * 3;
            const vx = Math.cos(angle) * velocity;
            const vy = Math.sin(angle) * velocity;

            this.particles.push({
                x: x,
                y: y,
                vx: vx,
                vy: vy,
                life: 1,
                color: this.getRandomColor(),
                size: 2 + Math.random() * 4
            });
        }
    }

    revealTruth(x, y) {
        // Choose between question and insight
        const isQuestion = Math.random() < 0.6;
        const content = isQuestion ?
            this.questions[Math.floor(Math.random() * this.questions.length)] :
            this.insights[Math.floor(Math.random() * this.insights.length)];

        this.updateDisplay(content);

        // Create floating text reveal
        const reveal = document.createElement('div');
        reveal.className = 'truth-reveal';
        reveal.textContent = isQuestion ? '?' : '✨';
        reveal.style.left = x + 'px';
        reveal.style.top = y + 'px';
        reveal.style.color = this.getRandomColor();

        document.body.appendChild(reveal);

        setTimeout(() => {
            document.body.removeChild(reveal);
        }, 2000);
    }

    updateDisplay(text) {
        this.questionDisplay.textContent = text;
    }

    getRandomColor() {
        const colors = [
            '#00ffff', '#ff00ff', '#ffff00', '#ff6b6b',
            '#4ecdc4', '#45b7d1', '#96ceb4', '#feca57'
        ];
        return colors[Math.floor(Math.random() * colors.length)];
    }

    animate() {
        // Clear canvas with subtle gradient
        const gradient = this.ctx.createLinearGradient(0, 0, this.canvas.width, this.canvas.height);
        gradient.addColorStop(0, '#0a0a0f');
        gradient.addColorStop(0.5, '#1a1a2a');
        gradient.addColorStop(1, '#0a0a0f');

        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        // Update and draw particles
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const particle = this.particles[i];

            particle.x += particle.vx;
            particle.y += particle.vy;
            particle.vy += 0.1; // gravity
            particle.life -= 0.02;

            if (particle.life <= 0) {
                this.particles.splice(i, 1);
                continue;
            }

            this.ctx.beginPath();
            this.ctx.arc(particle.x, particle.y, particle.size * particle.life, 0, Math.PI * 2);
            this.ctx.fillStyle = particle.color + Math.floor(particle.life * 255).toString(16).padStart(2, '0');
            this.ctx.fill();
        }

        // Add subtle background animation
        this.drawBackgroundStars();

        requestAnimationFrame(() => this.animate());
    }

    drawBackgroundStars() {
        const time = Date.now() * 0.001;
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';

        for (let i = 0; i < 50; i++) {
            const x = (i * 37) % this.canvas.width;
            const y = (i * 23 + time * 20) % this.canvas.height;
            const size = 0.5 + Math.sin(time + i) * 0.3;

            this.ctx.beginPath();
            this.ctx.arc(x, y, size, 0, Math.PI * 2);
            this.ctx.fill();
        }
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new TruthExplorer();
});