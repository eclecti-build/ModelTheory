class Timeline {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.history = [];
    this.maxPoints = 600; // ~10 minutes at 1 sample/sec
    this.visible = true;
  }

  resize(width, height) {
    this.canvas.width = width;
    this.canvas.height = height;
  }

  record(stats) {
    this.history.push({
      tick: stats.tick,
      population: stats.population,
      herbivores: stats.herbivores,
      omnivores: stats.omnivores,
      carnivores: stats.carnivores,
      food: stats.food,
    });

    if (this.history.length > this.maxPoints) {
      this.history.shift();
    }
  }

  render() {
    if (!this.visible || this.history.length < 2) return;

    var ctx = this.ctx;
    var w = this.canvas.width;
    var h = this.canvas.height;
    var graphH = 120;
    var graphY = h - graphH;
    var graphW = w;

    // Background
    ctx.clearRect(0, graphY - 20, w, graphH + 20);
    ctx.fillStyle = 'rgba(8, 10, 15, 0.8)';
    ctx.fillRect(0, graphY - 20, graphW, graphH + 20);

    // Top border line
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, graphY - 20);
    ctx.lineTo(graphW, graphY - 20);
    ctx.stroke();

    // Find max values for scaling
    var maxPop = 10;
    for (var i = 0; i < this.history.length; i++) {
      var entry = this.history[i];
      if (entry.population > maxPop) maxPop = entry.population;
    }
    maxPop = Math.ceil(maxPop * 1.2); // headroom

    // Draw grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 0.5;
    for (var g = 0; g < 4; g++) {
      var gy = graphY + (graphH / 4) * g;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(graphW, gy);
      ctx.stroke();
    }

    // Scale label
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.font = '9px Courier New';
    ctx.fillText(maxPop.toString(), 4, graphY - 6);
    ctx.fillText('0', 4, graphY + graphH - 4);

    // Draw lines
    var step = graphW / Math.max(1, this.maxPoints - 1);
    var offset = Math.max(0, this.maxPoints - this.history.length);

    this.drawLine(ctx, 'herbivores', '#50dc64', 0.8, step, offset, graphY, graphH, maxPop);
    this.drawLine(ctx, 'omnivores', '#dcdc50', 0.8, step, offset, graphY, graphH, maxPop);
    this.drawLine(ctx, 'carnivores', '#dc5050', 0.8, step, offset, graphY, graphH, maxPop);
    this.drawLine(ctx, 'population', 'rgba(255,255,255,0.5)', 0.6, step, offset, graphY, graphH, maxPop);

    // Legend
    var legendX = w - 280;
    var legendY = graphY - 8;
    ctx.font = '9px Courier New';

    this.drawLegendItem(ctx, legendX, legendY, '#50dc64', 'HERB');
    this.drawLegendItem(ctx, legendX + 60, legendY, '#dcdc50', 'OMNI');
    this.drawLegendItem(ctx, legendX + 120, legendY, '#dc5050', 'CARN');
    this.drawLegendItem(ctx, legendX + 180, legendY, 'rgba(255,255,255,0.5)', 'TOTAL');
  }

  drawLine(ctx, field, color, alpha, step, offset, graphY, graphH, maxVal) {
    if (this.history.length < 2) return;

    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = alpha;

    var started = false;
    for (var i = 0; i < this.history.length; i++) {
      var x = (offset + i) * step;
      var val = this.history[i][field];
      var y = graphY + graphH - (val / maxVal) * graphH;

      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Fill under the line with subtle gradient
    ctx.beginPath();
    var firstX = offset * step;
    var lastX = (offset + this.history.length - 1) * step;
    ctx.moveTo(firstX, graphY + graphH);
    for (var i = 0; i < this.history.length; i++) {
      var x = (offset + i) * step;
      var val = this.history[i][field];
      var y = graphY + graphH - (val / maxVal) * graphH;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(lastX, graphY + graphH);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.05;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  drawLegendItem(ctx, x, y, color, label) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y - 4, 8, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillText(label, x + 12, y);
  }
}
