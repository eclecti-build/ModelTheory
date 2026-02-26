document.addEventListener('DOMContentLoaded', function() {
    const items = document.querySelectorAll('.understanding-item');
    const progressBar = document.querySelector('.progress-bar');
    const progressText = document.getElementById('progressText');

    let grokkedCount = 0;
    const totalItems = items.length;

    // Load progress from localStorage
    loadProgress();

    items.forEach(item => {
        item.addEventListener('click', function() {
            const currentState = this.classList.contains('deeply-grokked') ? 'surface' :
                               this.classList.contains('grokked') ? 'deeply-grokked' : 'grokked';

            // Reset classes
            this.classList.remove('grokked', 'deeply-grokked');

            if (currentState === 'surface') {
                this.classList.add('grokked');
                if (!this.classList.contains('counted')) {
                    grokkedCount++;
                    this.classList.add('counted');
                }
            } else if (currentState === 'grokked') {
                this.classList.add('deeply-grokked');
            } else {
                // Cycle back to surface
                grokkedCount = Math.max(0, grokkedCount - 1);
                this.classList.remove('counted');
            }

            updateProgress();
            saveProgress();
        });
    });

    function updateProgress() {
        const progress = (grokkedCount / totalItems) * 100;
        progressBar.style.setProperty('--progress', progress + '%');

        if (grokkedCount === 0) {
            progressText.textContent = 'Click items to grok them';
        } else if (grokkedCount < totalItems) {
            progressText.textContent = `Grokked ${grokkedCount} of ${totalItems} concepts`;
        } else {
            progressText.textContent = 'You have grokked everything! 🧠';
        }
    }

    function saveProgress() {
        const progress = {
            grokkedCount: grokkedCount,
            grokkedItems: Array.from(items).map((item, index) => ({
                index: index,
                state: item.classList.contains('deeply-grokked') ? 'deep' :
                      item.classList.contains('grokked') ? 'medium' : 'surface'
            }))
        };
        localStorage.setItem('grok-understanding-progress', JSON.stringify(progress));
    }

    function loadProgress() {
        const saved = localStorage.getItem('grok-understanding-progress');
        if (saved) {
            const progress = JSON.parse(saved);
            grokkedCount = progress.grokkedCount || 0;

            progress.grokkedItems.forEach(itemData => {
                const item = items[itemData.index];
                if (item) {
                    item.classList.remove('grokked', 'deeply-grokked', 'counted');
                    if (itemData.state === 'medium') {
                        item.classList.add('grokked', 'counted');
                    } else if (itemData.state === 'deep') {
                        item.classList.add('deeply-grokked', 'counted');
                    }
                }
            });
        }
        updateProgress();
    }

    // Add some ambient animation
    function addAmbientMotion() {
        items.forEach((item, index) => {
            setTimeout(() => {
                item.style.animation = 'float 6s ease-in-out infinite';
                item.style.animationDelay = `${index * 0.5}s`;
            }, index * 100);
        });
    }

    // CSS animation for floating effect
    const style = document.createElement('style');
    style.textContent = `
        @keyframes float {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-10px); }
        }
    `;
    document.head.appendChild(style);

    addAmbientMotion();
});