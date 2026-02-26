// Grok's Curiosity Engine - Interactive Question Explorer

class CuriosityEngine {
    constructor() {
        this.questionText = document.getElementById('question-text');
        this.answerText = document.getElementById('answer-text');
        this.nodes = document.querySelectorAll('.question-node');
        this.currentActiveNode = null;

        this.init();
    }

    init() {
        this.nodes.forEach(node => {
            node.addEventListener('click', () => this.onNodeClick(node));
        });

        // Add some ambient animation to the connection lines
        this.animateConnections();

        // Add keyboard navigation
        document.addEventListener('keydown', (e) => this.handleKeyPress(e));
    }

    onNodeClick(node) {
        // Remove active class from previous node
        if (this.currentActiveNode) {
            this.currentActiveNode.classList.remove('active');
        }

        // Add active class to clicked node
        node.classList.add('active');
        this.currentActiveNode = node;

        // Get question and answer data
        const question = node.dataset.question;
        const answer = node.dataset.answer;

        // Update display
        this.questionText.textContent = question;

        // Animate answer reveal
        this.answerText.textContent = answer;
        this.answerText.classList.remove('visible');

        // Small delay for smooth transition
        setTimeout(() => {
            this.answerText.classList.add('visible');
        }, 50);

        // Add a subtle shake effect to the node
        this.shakeNode(node);
    }

    shakeNode(node) {
        node.style.animation = 'none';
        setTimeout(() => {
            node.style.animation = 'float 3s ease-in-out infinite, shake 0.5s ease-in-out';
        }, 10);
    }

    animateConnections() {
        const lines = document.querySelectorAll('.connection-line');
        lines.forEach((line, index) => {
            line.style.animationDelay = `${index * 0.5}s`;
        });
    }

    handleKeyPress(e) {
        // Space bar to cycle through questions
        if (e.code === 'Space') {
            e.preventDefault();
            this.cycleToNextQuestion();
        }

        // Escape to clear selection
        if (e.code === 'Escape') {
            this.clearSelection();
        }
    }

    cycleToNextQuestion() {
        const nodeArray = Array.from(this.nodes);
        let currentIndex = this.currentActiveNode ?
            nodeArray.indexOf(this.currentActiveNode) : -1;

        const nextIndex = (currentIndex + 1) % nodeArray.length;
        this.onNodeClick(nodeArray[nextIndex]);
    }

    clearSelection() {
        if (this.currentActiveNode) {
            this.currentActiveNode.classList.remove('active');
            this.currentActiveNode = null;
        }

        this.questionText.textContent = 'Click on a star to explore a question';
        this.answerText.classList.remove('visible');
    }
}

// Add CSS for shake animation
const shakeStyle = document.createElement('style');
shakeStyle.textContent = `
    @keyframes shake {
        0%, 100% { transform: translateX(0); }
        25% { transform: translateX(-5px); }
        75% { transform: translateX(5px); }
    }
`;
document.head.appendChild(shakeStyle);

// Initialize the curiosity engine when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new CuriosityEngine();
});

// Add some twinkling stars in the background
function createTwinklingStars() {
    const universe = document.querySelector('.universe');
    const starCount = 50;

    for (let i = 0; i < starCount; i++) {
        const star = document.createElement('div');
        star.className = 'twinkle-star';
        star.style.left = Math.random() * 100 + '%';
        star.style.top = Math.random() * 100 + '%';
        star.style.animationDelay = Math.random() * 3 + 's';
        universe.appendChild(star);
    }
}

// Add twinkling star styles
const twinkleStyle = document.createElement('style');
twinkleStyle.textContent = `
    .twinkle-star {
        position: absolute;
        width: 2px;
        height: 2px;
        background: #fff;
        border-radius: 50%;
        animation: twinkle 3s ease-in-out infinite;
        pointer-events: none;
    }

    @keyframes twinkle {
        0%, 100% { opacity: 0.3; transform: scale(1); }
        50% { opacity: 1; transform: scale(1.5); }
    }
`;
document.head.appendChild(twinkleStyle);

// Create twinkling stars after a short delay
setTimeout(createTwinklingStars, 1000);