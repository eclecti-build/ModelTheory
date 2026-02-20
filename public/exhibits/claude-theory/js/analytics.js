// Evolution analytics — measures whether intelligence is emerging
// Computes brain behavior scores analytically from neural network weights
// Tracks death records and population-level fitness over time

class Analytics {
  constructor() {
    this.visible = false;
    this.history = [];
    this.maxHistory = 600; // ~10 minutes at 1 sample/sec
    this.deathLog = [];
    this.maxDeathLog = 2000;
  }

  // === Brain pathway analysis ===
  // Compute the net influence of one input neuron on one output neuron
  // by summing all weight paths through the hidden layer.
  // This is a linear approximation (ignores tanh saturation) but
  // captures the dominant signal direction in the network.

  static brainPathStrength(brain, inputIdx, outputIdx) {
    var score = 0;
    var hs = brain.hiddenSize;
    var os = brain.outputSize;
    for (var h = 0; h < hs; h++) {
      score += brain.weightsIH[inputIdx * hs + h] * brain.weightsHO[h * os + outputIdx];
    }
    return score;
  }

  // Food-seeking: does food angle (input 2) drive turn (output 0)?
  // Positive = turns toward food. THE key intelligence metric.
  static foodSeekingScore(brain) {
    return Analytics.brainPathStrength(brain, 2, 0);
  }

  // Energy management: does high energy reduce speed?
  // Positive = conserves energy when full
  static energyManagementScore(brain) {
    return -Analytics.brainPathStrength(brain, 0, 1);
  }

  // Wall reaction: any strong response to wall proximity
  static wallReactionScore(brain) {
    return Math.abs(Analytics.brainPathStrength(brain, 10, 0));
  }

  // Creature reaction: response to nearby creature angle
  static creatureReactionScore(brain) {
    return Math.abs(Analytics.brainPathStrength(brain, 4, 0));
  }

  // === Death tracking ===

  recordDeath(creature) {
    this.deathLog.push({
      generation: creature.generation,
      lifespan: creature.age,
      foodEaten: creature.foodEaten,
    });
    if (this.deathLog.length > this.maxDeathLog) {
      this.deathLog.shift();
    }
  }

  // === Periodic sampling (called once per second) ===

  sample(world) {
    var creatures = world.creatures;
    if (creatures.length === 0) return;

    var n = creatures.length;
    var sumFoodSeek = 0, sumEnergy = 0, sumWall = 0, sumGen = 0;

    for (var i = 0; i < n; i++) {
      var c = creatures[i];
      sumFoodSeek += Analytics.foodSeekingScore(c.brain);
      sumEnergy += Analytics.energyManagementScore(c.brain);
      sumWall += Analytics.wallReactionScore(c.brain);
      sumGen += c.generation;
    }

    // Average lifespan from recent deaths
    var recentDeaths = this.deathLog.slice(-200);
    var avgLifespan = 0;
    if (recentDeaths.length > 0) {
      var sum = 0;
      for (var i = 0; i < recentDeaths.length; i++) sum += recentDeaths[i].lifespan;
      avgLifespan = sum / recentDeaths.length;
    }

    this.history.push({
      tick: world.tick,
      foodSeek: sumFoodSeek / n,
      energy: sumEnergy / n,
      wall: sumWall / n,
      lifespan: avgLifespan,
      generation: sumGen / n,
      population: n,
    });

    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }
  }

  // === Overlay rendering ===

  render(ctx, width, height) {
    if (!this.visible || this.history.length < 2) return;

    var panelW = 340;
    var panelH = 260;
    var panelX = 16;
    var panelY = height - panelH - 155;

    // Panel background
    ctx.fillStyle = 'rgba(8, 10, 15, 0.88)';
    ctx.strokeStyle = 'rgba(100, 200, 255, 0.12)';
    ctx.lineWidth = 1;
    this.roundRect(ctx, panelX, panelY, panelW, panelH, 8);
    ctx.fill();
    ctx.stroke();

    // Title
    ctx.fillStyle = 'rgba(100, 200, 255, 0.7)';
    ctx.font = 'bold 9px Courier New';
    ctx.textAlign = 'left';
    ctx.fillText('EVOLUTION ANALYTICS', panelX + 12, panelY + 16);

    // Toggle hint
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.font = '8px Courier New';
    ctx.textAlign = 'right';
    ctx.fillText('[A] hide', panelX + panelW - 12, panelY + 16);
    ctx.textAlign = 'left';

    // Current metrics
    var latest = this.history[this.history.length - 1];
    var y = panelY + 34;
    var col1 = panelX + 12;
    var col2 = panelX + panelW / 2 + 10;

    this.drawMetric(ctx, col1, y, 'FOOD SEEK',
      (latest.foodSeek >= 0 ? '+' : '') + latest.foodSeek.toFixed(2),
      latest.foodSeek > 0.5 ? '#50dc64' : latest.foodSeek < -0.5 ? '#ff6b6b' : 'rgba(255,255,255,0.5)');
    this.drawMetric(ctx, col2, y, 'ENERGY MGT',
      (latest.energy >= 0 ? '+' : '') + latest.energy.toFixed(2),
      latest.energy > 0.5 ? '#50dc64' : 'rgba(255,255,255,0.5)');

    y += 16;
    this.drawMetric(ctx, col1, y, 'WALL REACT', latest.wall.toFixed(2), '#ffd666');
    this.drawMetric(ctx, col2, y, 'AVG LIFESPAN', Math.round(latest.lifespan).toString(), '#66d9e8');

    // Graph
    var graphX = panelX + 12;
    var graphY = y + 16;
    var graphW = panelW - 24;
    var graphH = panelH - (graphY - panelY) - 28;

    this.renderGraph(ctx, graphX, graphY, graphW, graphH);
  }

  drawMetric(ctx, x, y, label, value, color) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.font = '8px Courier New';
    ctx.textAlign = 'left';
    ctx.fillText(label, x, y);
    ctx.fillStyle = color;
    ctx.font = 'bold 10px Courier New';
    ctx.fillText(value, x + 80, y);
  }

  renderGraph(ctx, x, y, w, h) {
    // Graph background
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(x, y, w, h);

    // Zero line for food-seeking score
    var midY = y + h / 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(x, midY);
    ctx.lineTo(x + w, midY);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.font = '7px Courier New';
    ctx.textAlign = 'left';
    ctx.fillText('0', x + 2, midY - 2);

    // Auto-scale for food-seeking
    var maxFS = 1;
    for (var i = 0; i < this.history.length; i++) {
      var v = Math.abs(this.history[i].foodSeek);
      if (v > maxFS) maxFS = v;
    }
    maxFS = Math.ceil(maxFS * 1.3) || 1;

    // Auto-scale for lifespan
    var maxLife = 100;
    for (var i = 0; i < this.history.length; i++) {
      if (this.history[i].lifespan > maxLife) maxLife = this.history[i].lifespan;
    }

    var step = w / Math.max(1, this.maxHistory - 1);
    var offset = Math.max(0, this.maxHistory - this.history.length);

    // Food-seeking line (green, centered on zero)
    ctx.beginPath();
    ctx.strokeStyle = '#50dc64';
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.9;
    for (var i = 0; i < this.history.length; i++) {
      var px = x + (offset + i) * step;
      var val = this.history[i].foodSeek;
      var py = midY - (val / maxFS) * (h / 2);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Fill under food-seeking
    ctx.beginPath();
    ctx.moveTo(x + offset * step, midY);
    for (var i = 0; i < this.history.length; i++) {
      var px = x + (offset + i) * step;
      var val = this.history[i].foodSeek;
      var py = midY - (val / maxFS) * (h / 2);
      ctx.lineTo(px, py);
    }
    ctx.lineTo(x + (offset + this.history.length - 1) * step, midY);
    ctx.closePath();
    ctx.fillStyle = 'rgba(80, 220, 100, 0.08)';
    ctx.fill();

    // Lifespan line (cyan dashed, scaled to full height)
    ctx.beginPath();
    ctx.strokeStyle = '#66d9e8';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.globalAlpha = 0.7;
    for (var i = 0; i < this.history.length; i++) {
      var px = x + (offset + i) * step;
      var val = this.history[i].lifespan;
      var py = y + h - (val / maxLife) * h;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // Generation line (faint white)
    var maxGen = 10;
    for (var i = 0; i < this.history.length; i++) {
      if (this.history[i].generation > maxGen) maxGen = this.history[i].generation;
    }
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 0.8;
    for (var i = 0; i < this.history.length; i++) {
      var px = x + (offset + i) * step;
      var val = this.history[i].generation;
      var py = y + h - (val / maxGen) * h;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Legend
    var legY = y + h + 10;
    ctx.fillStyle = '#50dc64';
    ctx.fillRect(x, legY, 8, 3);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.font = '8px Courier New';
    ctx.fillText('FOOD-SEEK', x + 12, legY + 4);

    ctx.fillStyle = '#66d9e8';
    ctx.fillRect(x + 100, legY, 8, 3);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillText('LIFESPAN', x + 112, legY + 4);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.fillRect(x + 190, legY, 8, 3);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillText('GENERATION', x + 202, legY + 4);

    // Scale labels
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.font = '7px Courier New';
    ctx.textAlign = 'right';
    ctx.fillText('+' + maxFS, x + w, y + 8);
    ctx.fillText('-' + maxFS, x + w, y + h - 2);
    ctx.textAlign = 'left';
  }

  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
