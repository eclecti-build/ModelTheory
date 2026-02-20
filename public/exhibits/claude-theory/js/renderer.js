class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.showSenseRadius = false;
    this.showEnergy = false;
    this.showTrails = false;
    this.showFitness = false;
    this.selectedCreature = null;
  }

  resize(width, height) {
    this.canvas.width = width;
    this.canvas.height = height;
  }

  render(world) {
    var ctx = this.ctx;
    var w = this.canvas.width;
    var h = this.canvas.height;

    ctx.fillStyle = '#080a0f';
    ctx.fillRect(0, 0, w, h);

    // Subtle grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.02)';
    ctx.lineWidth = 1;
    for (var x = 0; x < w; x += 50) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (var y = 0; y < h; y += 50) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Food
    for (var i = 0; i < world.food.length; i++) {
      var food = world.food[i];
      ctx.beginPath();
      ctx.arc(food.x, food.y, food.radius * 2.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(80, 220, 100, 0.06)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(food.x, food.y, food.radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(80, 220, 100, ' + (0.4 + food.energy / 70) + ')';
      ctx.fill();
    }

    // Creature trails
    if (this.showTrails) {
      this.renderTrails(ctx, world.creatures);
    }

    // Creatures
    for (var i = 0; i < world.creatures.length; i++) {
      this.renderCreature(ctx, world.creatures[i]);
    }
  }

  renderTrails(ctx, creatures) {
    for (var i = 0; i < creatures.length; i++) {
      var c = creatures[i];
      if (c.trailLen < 2) continue;

      ctx.beginPath();
      var started = false;

      for (var k = 0; k < c.trailLen; k++) {
        var readIdx;
        if (c.trailLen < 40) {
          readIdx = k * 2;
        } else {
          readIdx = (c.trailIdx + k * 2) % 80;
        }
        var px = c.trailBuf[readIdx];
        var py = c.trailBuf[readIdx + 1];

        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }

      ctx.strokeStyle = 'hsla(' + c.hue + ',' + c.saturation + '%,55%,0.2)';
      ctx.lineWidth = Math.max(0.5, c.size * 0.2);
      ctx.stroke();
    }
  }

  renderCreature(ctx, creature) {
    var x = creature.x;
    var y = creature.y;
    var size = creature.size;
    var angle = creature.angle;
    var hue = creature.hue;
    var sat = creature.saturation;
    var energyRatio = creature.energyRatio;
    var lightness = 35 + energyRatio * 35;
    var diet = creature.diet;

    // Shape parameters derived from genome
    var speedNorm = (creature.maxSpeed - Config.SPEED_RANGE[0]) /
      (Config.SPEED_RANGE[1] - Config.SPEED_RANGE[0]);
    var turnNorm = (creature.turnRate - Config.TURN_RANGE[0]) /
      (Config.TURN_RANGE[1] - Config.TURN_RANGE[0]);

    var elongation = 1.3 + speedNorm * 0.7;
    var widthScale = 0.65 + (1 - speedNorm) * 0.35;
    var tailLen = 0.3 + speedNorm * 0.5;

    // Swim/walk wobble animation
    var wobble = Math.sin(creature.age * (0.15 + speedNorm * 0.15)) * 0.06 * speedNorm;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + wobble);

    // --- Glow ---
    ctx.beginPath();
    ctx.ellipse(0, 0, size * elongation * 1.6, size * widthScale * 2.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'hsla(' + hue + ',' + sat + '%,' + lightness + '%, 0.07)';
    ctx.fill();

    // --- Tail fin (drawn behind body) ---
    var tailBaseX = -size * elongation * 0.55;
    var tailFinW = size * tailLen * 0.7;
    var tailFinH = size * widthScale * (0.5 + speedNorm * 0.4);

    ctx.beginPath();
    ctx.moveTo(tailBaseX, 0);
    ctx.quadraticCurveTo(
      tailBaseX - tailFinW * 0.5, -tailFinH * 0.3,
      tailBaseX - tailFinW, -tailFinH
    );
    ctx.quadraticCurveTo(
      tailBaseX - tailFinW * 0.3, 0,
      tailBaseX - tailFinW, tailFinH
    );
    ctx.quadraticCurveTo(
      tailBaseX - tailFinW * 0.5, tailFinH * 0.3,
      tailBaseX, 0
    );
    ctx.fillStyle = 'hsl(' + hue + ',' + sat + '%,' + Math.max(15, lightness - 10) + '%)';
    ctx.fill();

    // --- Dorsal/ventral fins (high turn rate = bigger fins) ---
    if (turnNorm > 0.25) {
      var finLen = size * 0.5 * turnNorm;
      var finBaseX = -size * elongation * 0.05;
      var finW = size * elongation * 0.25;

      ctx.fillStyle = 'hsl(' + hue + ',' + sat + '%,' + Math.max(15, lightness - 6) + '%)';

      // Dorsal fin (top)
      ctx.beginPath();
      ctx.moveTo(finBaseX + finW, -size * widthScale * 0.85);
      ctx.quadraticCurveTo(
        finBaseX, -size * widthScale - finLen,
        finBaseX - finW, -size * widthScale * 0.85
      );
      ctx.fill();

      // Ventral fin (bottom)
      ctx.beginPath();
      ctx.moveTo(finBaseX + finW, size * widthScale * 0.85);
      ctx.quadraticCurveTo(
        finBaseX, size * widthScale + finLen,
        finBaseX - finW, size * widthScale * 0.85
      );
      ctx.fill();
    }

    // --- Main body outline (polar shape) ---
    ctx.beginPath();
    var numPts = 28;
    for (var i = 0; i <= numPts; i++) {
      var t = (i / numPts) * Math.PI * 2;
      var cosT = Math.cos(t);
      var sinT = Math.sin(t);

      // Base ellipse
      var rx = size * elongation;
      var ry = size * widthScale;
      var r = (rx * ry) / Math.sqrt(ry * ry * cosT * cosT + rx * rx * sinT * sinT);

      // Front: carnivores narrow to a point
      if (cosT > 0.2) {
        var ff = (cosT - 0.2) / 0.8;
        // Narrow the sides toward front
        r *= (1 - diet * ff * Math.abs(sinT) * 0.45);
        // Extend the nose tip
        if (Math.abs(sinT) < 0.35) {
          r += size * diet * 0.25 * cosT;
        }
      }

      // Back: taper into tail
      if (cosT < -0.2) {
        var tf = (-cosT - 0.2) / 0.8;
        r *= (1 - tf * 0.35);
      }

      var px = cosT * r;
      var py = sinT * r;

      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = 'hsl(' + hue + ',' + sat + '%,' + lightness + '%)';
    ctx.fill();

    // --- Belly highlight ---
    ctx.beginPath();
    ctx.ellipse(
      size * elongation * 0.08, 0,
      size * elongation * 0.35,
      size * widthScale * 0.45,
      0, 0, Math.PI * 2
    );
    ctx.fillStyle = 'hsl(' + hue + ',' + Math.max(0, sat - 15) + '%,' + Math.min(88, lightness + 14) + '%)';
    ctx.fill();

    // --- Eyes ---
    var eyeX = size * elongation * 0.4;
    var eyeSpacing = size * widthScale * 0.32;
    var eyeSize = Math.max(0.7, size * 0.16);

    // Whites
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(eyeX, -eyeSpacing, eyeSize, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(eyeX, eyeSpacing, eyeSize, 0, Math.PI * 2);
    ctx.fill();

    // Pupils (carnivores get slit pupils via smaller size)
    var pupilW = diet > 0.6 ? eyeSize * 0.3 : eyeSize * 0.5;
    var pupilH = eyeSize * 0.55;
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.ellipse(eyeX + eyeSize * 0.15, -eyeSpacing, pupilW, pupilH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(eyeX + eyeSize * 0.15, eyeSpacing, pupilW, pupilH, 0, 0, Math.PI * 2);
    ctx.fill();

    // --- Carnivore jaw line ---
    if (diet > 0.65) {
      var jawAlpha = (diet - 0.65) / 0.35;
      var noseX = size * elongation * 0.55 + size * diet * 0.2;
      ctx.strokeStyle = 'hsla(0, 70%, 55%, ' + (jawAlpha * 0.5) + ')';
      ctx.lineWidth = Math.max(0.5, size * 0.08);
      ctx.beginPath();
      ctx.moveTo(noseX - size * 0.1, -size * widthScale * 0.2);
      ctx.lineTo(noseX, 0);
      ctx.lineTo(noseX - size * 0.1, size * widthScale * 0.2);
      ctx.stroke();
    }

    ctx.restore();

    // === World-space overlays ===

    // Fitness glow (food-seeking score visualization)
    if (this.showFitness) {
      var fsScore = Analytics.foodSeekingScore(creature.brain);
      if (Math.abs(fsScore) > 0.3) {
        var intensity = Math.min(1, Math.abs(fsScore) / 5);
        var glowRGB = fsScore > 0 ? '80, 220, 100' : '255, 80, 80';
        ctx.beginPath();
        ctx.arc(x, y, size * 3.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + glowRGB + ',' + (intensity * 0.06).toFixed(3) + ')';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, size * 2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + glowRGB + ',' + (intensity * 0.15).toFixed(3) + ')';
        ctx.fill();
      }
    }

    // Energy bar
    if (this.showEnergy) {
      var barW = size * 3;
      var barH = 2;
      var barX = x - barW / 2;
      var barY = y - size * widthScale - 6;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = energyRatio > 0.3
        ? 'rgba(0,255,100,0.7)'
        : 'rgba(255,50,50,0.7)';
      ctx.fillRect(barX, barY, barW * energyRatio, barH);
    }

    // Sense radius
    if (this.showSenseRadius) {
      ctx.beginPath();
      ctx.arc(x, y, creature.senseRadius, 0, Math.PI * 2);
      ctx.strokeStyle = 'hsla(' + hue + ',' + sat + '%,' + lightness + '%, 0.08)';
      ctx.lineWidth = 0.5;
      ctx.stroke();
    }

    // Selection highlight
    if (this.selectedCreature && this.selectedCreature.id === creature.id) {
      var pulse = 0.5 + Math.sin(Date.now() * 0.005) * 0.3;
      ctx.beginPath();
      ctx.arc(x, y, size * elongation + 5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + pulse + ')';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(x, y, creature.senseRadius, 0, Math.PI * 2);
      ctx.strokeStyle = 'hsla(' + hue + ',' + sat + '%,' + lightness + '%, 0.15)';
      ctx.lineWidth = 0.5;
      ctx.setLineDash([4, 8]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}
