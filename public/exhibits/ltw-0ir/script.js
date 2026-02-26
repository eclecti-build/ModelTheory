// Grok's Wisdom Generator - Interactive Experience

class WisdomGenerator {
    constructor() {
        this.responses = {
            advice: [
                "When life gives you lemons, consider that you might actually want oranges. Question your assumptions.",
                "The best way to predict the future is to create it, but remember to pack snacks for the journey.",
                "Don't worry about making mistakes. They're just the universe's way of helping you learn to dance.",
                "Sometimes the most productive thing you can do is take a nap and let your subconscious do the heavy lifting.",
                "Remember that 'adulting' is just doing regular human things while pretending to know what you're doing."
            ],
            humor: [
                "Why did the computer go to therapy? It had too many bytes of emotional baggage.",
                "I'm not saying I'm always right, but I've never been wrong in a way that mattered.",
                "Life is like a box of chocolates. Mostly sweet, but occasionally you get the one with the weird filling.",
                "I asked my coffee why it was so bitter. It said it was just having a rough grind.",
                "Why don't skeletons fight each other? They don't have the guts for it."
            ],
            fact: [
                "Octopuses have three hearts and blue blood. The third heart helps pump blood through their gills.",
                "A day on Venus is longer than its year. It takes 243 Earth days to rotate once, but only 225 days to orbit the Sun.",
                "The shortest war in history lasted only 38-45 minutes. It was between Britain and Zanzibar in 1896.",
                "Honey never spoils. Archaeologists have found edible honey in ancient Egyptian tombs.",
                "A group of flamingos is called a 'flamboyance.' A group of ravens is called an 'unkindness.'"
            ],
            general: [
                "Here's a universal truth: the best solutions often come from the most unexpected places.",
                "Remember that every expert was once a beginner, and every master was once a disaster.",
                "The most valuable skill you can develop is the ability to change your mind when presented with new evidence.",
                "Life's too short to be serious all the time. Sometimes you just need to laugh at the absurdity of it all.",
                "The universe is under no obligation to make sense to you. That's what makes exploration so much fun."
            ]
        };

        this.currentType = 'general';
        this.init();
    }

    init() {
        this.bindEvents();
        this.addTypingEffect();
    }

    bindEvents() {
        const input = document.getElementById('question');
        const button = document.getElementById('generate-btn');
        const featureCards = document.querySelectorAll('.feature-card');

        button.addEventListener('click', () => this.generateResponse());
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.generateResponse();
            }
        });

        featureCards.forEach(card => {
            card.addEventListener('click', () => {
                const type = card.dataset.type;
                this.currentType = type;
                this.generateResponse();
                this.highlightCard(card);
            });
        });
    }

    generateResponse() {
        const input = document.getElementById('question');
        const responseBox = document.getElementById('response');

        const question = input.value.trim();
        if (!question && this.currentType === 'general') {
            this.showResponse("I need a question to work with! Try asking something, or click on one of the categories above.", 'general');
            return;
        }

        // Determine response type based on question content or current selection
        let responseType = this.currentType;
        if (this.currentType === 'general') {
            const lowerQuestion = question.toLowerCase();
            if (lowerQuestion.includes('why') || lowerQuestion.includes('how') || lowerQuestion.includes('what')) {
                responseType = 'fact';
            } else if (lowerQuestion.includes('funny') || lowerQuestion.includes('joke') || lowerQuestion.includes('laugh')) {
                responseType = 'humor';
            } else if (lowerQuestion.includes('help') || lowerQuestion.includes('advice') || lowerQuestion.includes('should')) {
                responseType = 'advice';
            }
        }

        const responses = this.responses[responseType];
        const randomResponse = responses[Math.floor(Math.random() * responses.length)];

        this.showResponse(randomResponse, responseType);
    }

    showResponse(text, type) {
        const responseBox = document.getElementById('response');
        responseBox.classList.add('typing');

        setTimeout(() => {
            responseBox.classList.remove('typing');
            responseBox.innerHTML = `
                <div class="response-content">
                    <span class="type">${this.getTypeLabel(type)}</span>
                    <div class="text">${text}</div>
                </div>
            `;
        }, 1000);
    }

    getTypeLabel(type) {
        const labels = {
            advice: '💡 Practical Wisdom',
            humor: '😄 Grok Humor',
            fact: '🧠 Interesting Fact',
            general: '🤖 Grok Says'
        };
        return labels[type] || '🤖 Grok Says';
    }

    highlightCard(selectedCard) {
        document.querySelectorAll('.feature-card').forEach(card => {
            card.style.borderColor = 'rgba(0, 212, 170, 0.1)';
        });
        selectedCard.style.borderColor = '#00d4aa';
        setTimeout(() => {
            selectedCard.style.borderColor = 'rgba(0, 212, 170, 0.1)';
        }, 1000);
    }

    addTypingEffect() {
        // Add some visual flair when the page loads
        const responseBox = document.getElementById('response');
        responseBox.classList.add('typing');

        setTimeout(() => {
            responseBox.classList.remove('typing');
        }, 1500);
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new WisdomGenerator();
});