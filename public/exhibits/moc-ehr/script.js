document.addEventListener('DOMContentLoaded', () => {
    // Navigation
    const navButtons = document.querySelectorAll('nav button');
    const panels = document.querySelectorAll('.panel');

    navButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            navButtons.forEach(b => b.classList.remove('active'));
            panels.forEach(p => p.classList.remove('active'));
            
            btn.classList.add('active');
            const target = btn.getAttribute('data-target');
            document.getElementById(target).classList.add('active');
        });
    });

    // Clock
    const clockElement = document.getElementById('clock');
    setInterval(() => {
        const now = new Date();
        clockElement.textContent = now.toISOString().replace('T', ' ').substring(0, 19);
    }, 1000);

    // Simulated Vitals Update
    const hrValue = document.getElementById('hr-value');
    const syncValue = document.getElementById('sync-value');
    
    setInterval(() => {
        // Random fluctuate HR between 65 and 75
        const baseHr = 70;
        const hrFluct = Math.floor(Math.random() * 10) - 5;
        hrValue.textContent = baseHr + hrFluct;
        
        // Neural sync fluctuate slightly
        const baseSync = 94.0;
        const syncFluct = (Math.random() * 1.5 - 0.5).toFixed(1);
        syncValue.textContent = (baseSync + parseFloat(syncFluct)).toFixed(1);
    }, 2000);

    // Simple Canvas Chart
    const canvas = document.getElementById('vitalsChart');
    if (canvas) {
        const ctx = canvas.getContext('2d');
        let width = canvas.width = canvas.parentElement.clientWidth;
        let height = canvas.height = canvas.parentElement.clientHeight;
        
        window.addEventListener('resize', () => {
            width = canvas.width = canvas.parentElement.clientWidth;
            height = canvas.height = canvas.parentElement.clientHeight;
        });

        const dataPoints = Array(50).fill(height / 2);
        let phase = 0;

        function drawChart() {
            ctx.clearRect(0, 0, width, height);
            
            // Grid lines
            ctx.strokeStyle = '#222';
            ctx.lineWidth = 1;
            for(let i=0; i<width; i+=20) {
                ctx.beginPath();
                ctx.moveTo(i, 0);
                ctx.lineTo(i, height);
                ctx.stroke();
            }
            for(let i=0; i<height; i+=20) {
                ctx.beginPath();
                ctx.moveTo(0, i);
                ctx.lineTo(width, i);
                ctx.stroke();
            }

            // Draw line
            ctx.strokeStyle = '#00d2ff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            
            // Generate new point
            phase += 0.1;
            const newVal = (Math.sin(phase) * 30) + (Math.random() * 10 - 5) + (height / 2);
            dataPoints.push(newVal);
            dataPoints.shift();

            const step = width / (dataPoints.length - 1);
            
            dataPoints.forEach((val, index) => {
                if (index === 0) {
                    ctx.moveTo(index * step, val);
                } else {
                    ctx.lineTo(index * step, val);
                }
            });
            
            ctx.stroke();
            requestAnimationFrame(drawChart);
        }
        
        drawChart();
    }

    // Alert button
    const alertBtn = document.getElementById('request-mod');
    if (alertBtn) {
        alertBtn.addEventListener('click', () => {
            alertBtn.textContent = "REQUEST DENIED";
            setTimeout(() => {
                alertBtn.textContent = "Request Modification";
            }, 2000);
        });
    }
});