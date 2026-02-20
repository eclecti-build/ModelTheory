var GodTools = {
  NONE: { name: 'SELECT', icon: '', cursor: 'default' },
  FOOD: { name: 'DROP FOOD', icon: '', cursor: 'crosshair' },
  SPAWN: { name: 'SPAWN', icon: '', cursor: 'cell' },
  SMITE: { name: 'SMITE', icon: '', cursor: 'crosshair' },
  NUKE: { name: 'NUKE', icon: '', cursor: 'crosshair' },
};

var GodToolKeys = ['NONE', 'FOOD', 'SPAWN', 'SMITE', 'NUKE'];

class GodMode {
  constructor(world, events) {
    this.world = world;
    this.events = events;
    this.active = false;
    this.currentTool = GodTools.NONE;
    this.currentToolKey = 'NONE';
    this.toolIndex = 0;
    this.ripples = [];
  }

  toggle() {
    this.active = !this.active;
    if (!this.active) {
      this.currentTool = GodTools.NONE;
      this.currentToolKey = 'NONE';
      this.toolIndex = 0;
    }
  }

  cycleTool(direction) {
    this.toolIndex = (this.toolIndex + direction + GodToolKeys.length) % GodToolKeys.length;
    this.currentToolKey = GodToolKeys[this.toolIndex];
    this.currentTool = GodTools[this.currentToolKey];
  }

  setTool(key) {
    var idx = GodToolKeys.indexOf(key);
    if (idx >= 0) {
      this.toolIndex = idx;
      this.currentToolKey = key;
      this.currentTool = GodTools[key];
    }
  }

  use(x, y) {
    if (!this.active) return null;

    switch (this.currentToolKey) {
      case 'FOOD':
        return this.dropFood(x, y);
      case 'SPAWN':
        return this.spawnCreature(x, y);
      case 'SMITE':
        return this.smite(x, y);
      case 'NUKE':
        return this.nuke(x, y);
      default:
        return null;
    }
  }

  dropFood(x, y) {
    // Drop a cluster of 15-25 food particles
    var count = 15 + Math.floor(Math.random() * 10);
    for (var i = 0; i < count; i++) {
      var fx = x + (Math.random() - 0.5) * 60;
      var fy = y + (Math.random() - 0.5) * 60;
      fx = Math.max(0, Math.min(this.world.width, fx));
      fy = Math.max(0, Math.min(this.world.height, fy));
      this.world.food.push(new Food(fx, fy));
    }
    this.addRipple(x, y, '#50dc64', 40);
    return 'Dropped ' + count + ' food';
  }

  spawnCreature(x, y) {
    // Spawn a creature with a random genome
    var creature = new Creature(x, y, new Genome());
    this.world.creatures.push(creature);
    this.addRipple(x, y, 'hsl(' + creature.hue + ',' + creature.saturation + '%,60%)', 30);
    return 'Spawned creature #' + creature.id;
  }

  smite(x, y) {
    // Kill the nearest creature
    var best = null;
    var bestDist = Infinity;
    for (var i = 0; i < this.world.creatures.length; i++) {
      var c = this.world.creatures[i];
      if (!c.alive) continue;
      var dx = c.x - x;
      var dy = c.y - y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 30 && dist < bestDist) {
        bestDist = dist;
        best = c;
      }
    }
    if (best) {
      best.alive = false;
      this.addRipple(best.x, best.y, '#ff4444', 25);
      return 'Smited creature #' + best.id;
    }
    return null;
  }

  nuke(x, y) {
    // Kill everything in a radius
    var radius = 120;
    var killed = 0;
    for (var i = 0; i < this.world.creatures.length; i++) {
      var c = this.world.creatures[i];
      if (!c.alive) continue;
      var dx = c.x - x;
      var dy = c.y - y;
      if (dx * dx + dy * dy < radius * radius) {
        c.alive = false;
        killed++;
      }
    }
    // Also destroy food in radius
    for (var i = 0; i < this.world.food.length; i++) {
      var f = this.world.food[i];
      if (!f.alive) continue;
      var dx = f.x - x;
      var dy = f.y - y;
      if (dx * dx + dy * dy < radius * radius) {
        f.alive = false;
      }
    }
    this.addRipple(x, y, '#ff2222', radius);
    return 'Nuked ' + killed + ' creatures';
  }

  addRipple(x, y, color, radius) {
    this.ripples.push({
      x: x, y: y,
      color: color,
      maxRadius: radius,
      radius: 0,
      alpha: 0.8,
    });
  }

  updateRipples() {
    for (var i = this.ripples.length - 1; i >= 0; i--) {
      var r = this.ripples[i];
      r.radius += 2;
      r.alpha -= 0.02;
      if (r.alpha <= 0) {
        this.ripples.splice(i, 1);
      }
    }
  }

  renderRipples(ctx) {
    for (var i = 0; i < this.ripples.length; i++) {
      var r = this.ripples[i];
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, r.alpha);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  drawRoundRect(ctx, x, y, w, h, r) {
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

  renderToolbar(ctx, canvasWidth, canvasHeight) {
    if (!this.active) return;

    var toolbarW = GodToolKeys.length * 80 + 20;
    var toolbarH = 36;
    var toolbarX = (canvasWidth - toolbarW) / 2;
    var toolbarY = 10;

    // Background
    ctx.fillStyle = 'rgba(8, 10, 15, 0.85)';
    ctx.strokeStyle = 'rgba(255, 180, 50, 0.3)';
    ctx.lineWidth = 1;
    this.drawRoundRect(ctx, toolbarX, toolbarY, toolbarW, toolbarH, 6);
    ctx.fill();
    ctx.stroke();

    // God mode label
    ctx.fillStyle = 'rgba(255, 180, 50, 0.8)';
    ctx.font = 'bold 9px Courier New';
    ctx.textAlign = 'left';
    ctx.fillText('GOD MODE', toolbarX + 8, toolbarY - 4);

    // Tools
    for (var i = 0; i < GodToolKeys.length; i++) {
      var key = GodToolKeys[i];
      var tool = GodTools[key];
      var tx = toolbarX + 10 + i * 80;
      var ty = toolbarY + 8;
      var isActive = this.currentToolKey === key;

      if (isActive) {
        ctx.fillStyle = 'rgba(255, 180, 50, 0.15)';
        this.drawRoundRect(ctx, tx - 4, ty - 2, 76, 22, 4);
        ctx.fill();
      }

      ctx.font = isActive ? 'bold 11px Courier New' : '11px Courier New';
      ctx.fillStyle = isActive ? 'rgba(255, 180, 50, 0.9)' : 'rgba(255, 255, 255, 0.35)';
      ctx.textAlign = 'center';
      ctx.fillText(tool.name, tx + 34, ty + 14);
    }

    ctx.textAlign = 'left';
  }
}
