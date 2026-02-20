class Simulation {
  constructor(canvas, timelineCanvas, statsCallback) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.timeline = new Timeline(timelineCanvas);
    this.world = new World(canvas.width, canvas.height);
    this.events = new EventSystem(this.world);
    this.god = new GodMode(this.world, this.events);
    this.speciesTracker = new SpeciesTracker();
    this.analytics = new Analytics();
    this.running = false;
    this.speed = 1;
    this.statsCallback = statsCallback;
    this.frameCount = 0;
    this.lastFpsTime = performance.now();
    this.fps = 0;
    this.selectedCreature = null;
    this.flashMessage = '';
    this.flashTimer = 0;
    this.flashColor = 'rgba(255, 255, 255, 0.8)';
  }

  init() {
    this.renderer.resize(this.canvas.width, this.canvas.height);
    this.timeline.resize(this.canvas.width, this.canvas.height);
    this.world.init();
    this.world.onDeath = (creature) => this.analytics.recordDeath(creature);
  }

  start() {
    this.running = true;
    this.loop();
  }

  stop() {
    this.running = false;
  }

  toggle() {
    if (this.running) this.stop();
    else this.start();
  }

  selectCreatureAt(x, y) {
    var best = null;
    var bestDist = Infinity;

    for (var i = 0; i < this.world.creatures.length; i++) {
      var c = this.world.creatures[i];
      var dx = c.x - x;
      var dy = c.y - y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var hitRadius = Math.max(c.size * 2, 20);
      if (dist < hitRadius && dist < bestDist) {
        bestDist = dist;
        best = c;
      }
    }

    this.selectedCreature = best;
    this.renderer.selectedCreature = best;
    return best;
  }

  handleClick(x, y) {
    // God mode tools take priority
    if (this.god.active && this.god.currentToolKey !== 'NONE') {
      return this.god.use(x, y);
    }
    // Default: select creature
    return this.selectCreatureAt(x, y);
  }

  loop() {
    if (!this.running) return;

    // Simulation steps per frame
    for (var i = 0; i < this.speed; i++) {
      this.world.update();
      this.events.update();
    }

    // Update species tracking
    this.speciesTracker.update(this.world.creatures);

    // Update god mode ripples
    this.god.updateRipples();

    // If selected creature died, clear selection
    if (this.selectedCreature && !this.selectedCreature.alive) {
      this.selectedCreature = null;
      this.renderer.selectedCreature = null;
    }

    // Render world (skip some frames at high speed for performance)
    this.renderSkip = (this.renderSkip || 0) + 1;
    var renderEvery = this.speed > 20 ? 3 : 1;
    if (this.renderSkip >= renderEvery) {
      this.renderSkip = 0;
      this.renderer.render(this.world);

      // Render god mode effects on main canvas
      var ctx = this.renderer.ctx;
      this.god.renderRipples(ctx);
      this.god.renderToolbar(ctx, this.canvas.width, this.canvas.height);

      // Render event banner on main canvas
      this.events.renderBanner(ctx, this.canvas.width);

      // Render analytics overlay
      this.analytics.render(ctx, this.canvas.width, this.canvas.height);

      // Flash notification
      if (this.flashTimer > 0) {
        this.flashTimer--;
        var fa = Math.min(1, this.flashTimer / 30);
        ctx.globalAlpha = fa;
        ctx.fillStyle = this.flashColor;
        ctx.font = 'bold 14px Courier New';
        ctx.textAlign = 'center';
        ctx.fillText(this.flashMessage, this.canvas.width / 2, 110);
        ctx.globalAlpha = 1;
        ctx.textAlign = 'left';
      }

      // Render timeline overlay
      this.timeline.render();
    } // end render skip

    // FPS + stats (once per second)
    this.frameCount++;
    var now = performance.now();
    if (now - this.lastFpsTime >= 1000) {
      this.fps = this.frameCount;
      this.frameCount = 0;
      this.lastFpsTime = now;

      var stats = this.world.getStats();
      stats.fps = this.fps;
      stats.species = this.speciesTracker.getStats();

      // Analytics sampling
      this.analytics.sample(this.world);
      if (this.analytics.history.length > 0) {
        var latest = this.analytics.history[this.analytics.history.length - 1];
        stats.analytics = {
          foodSeek: latest.foodSeek,
          lifespan: latest.lifespan,
        };
      }

      // Record to timeline
      this.timeline.record(stats);

      if (this.statsCallback) {
        this.statsCallback(stats);
      }
    }

    requestAnimationFrame(() => this.loop());
  }

  flash(message, color) {
    this.flashMessage = message;
    this.flashColor = color || 'rgba(255, 255, 255, 0.8)';
    this.flashTimer = 120;
  }

  saveWorld() {
    var data = {
      version: 1,
      tick: this.world.tick,
      totalBorn: this.world.totalBorn,
      totalDied: this.world.totalDied,
      maxGeneration: this.world.maxGeneration,
      nextId: nextCreatureId,
      creatures: [],
      food: [],
    };

    for (var i = 0; i < this.world.creatures.length; i++) {
      var c = this.world.creatures[i];
      data.creatures.push({
        x: c.x, y: c.y, angle: c.angle,
        genes: c.genome.genes,
        energy: c.energy, age: c.age,
        generation: c.generation,
        foodEaten: c.foodEaten,
        preyKilled: c.preyKilled,
      });
    }

    for (var i = 0; i < this.world.food.length; i++) {
      var f = this.world.food[i];
      if (f.alive) data.food.push({ x: f.x, y: f.y, energy: f.energy });
    }

    try {
      localStorage.setItem('claude-theory-save', JSON.stringify(data));
      this.flash('WORLD SAVED  (' + data.creatures.length + ' creatures, tick ' + data.tick.toLocaleString() + ')', '#50dc64');
      return true;
    } catch (e) {
      this.flash('SAVE FAILED — storage full?', '#ff6b6b');
      return false;
    }
  }

  loadWorld() {
    var json = localStorage.getItem('claude-theory-save');
    if (!json) {
      this.flash('NO SAVE FOUND', '#ff6b6b');
      return false;
    }

    var data;
    try {
      data = JSON.parse(json);
    } catch (e) {
      this.flash('CORRUPT SAVE DATA', '#ff6b6b');
      return false;
    }

    // Restore world state
    this.world.creatures = [];
    this.world.food = [];
    this.world.tick = data.tick || 0;
    this.world.totalBorn = data.totalBorn || 0;
    this.world.totalDied = data.totalDied || 0;
    this.world.maxGeneration = data.maxGeneration || 0;
    if (data.nextId) nextCreatureId = data.nextId;

    // Reset event multipliers
    this.world.foodSpawnMultiplier = 1;
    this.world.plagueDamage = 0;
    this.world.mutationMultiplier = 1;
    this.world.metabolismMultiplier = 1;

    // Recreate creatures from saved genomes
    for (var i = 0; i < data.creatures.length; i++) {
      var cd = data.creatures[i];
      var genome = new Genome(cd.genes);
      var creature = new Creature(cd.x, cd.y, genome, cd.energy);
      creature.angle = cd.angle;
      creature.targetAngle = cd.angle;
      creature.age = cd.age || 0;
      creature.generation = cd.generation || 0;
      creature.foodEaten = cd.foodEaten || 0;
      creature.preyKilled = cd.preyKilled || 0;
      this.world.creatures.push(creature);
    }

    // Recreate food
    for (var i = 0; i < data.food.length; i++) {
      var fd = data.food[i];
      var food = new Food(fd.x, fd.y);
      food.energy = fd.energy;
      this.world.food.push(food);
    }

    // Reset tracking systems (start fresh with loaded population)
    this.timeline.history = [];
    this.analytics.history = [];
    this.analytics.deathLog = [];
    this.speciesTracker.species = [];
    this.speciesTracker.creatureSpeciesMap = {};
    this.speciesTracker.extinctSpecies = [];
    this.selectedCreature = null;
    this.renderer.selectedCreature = null;

    // Reset events
    this.events.activeEvent = null;
    this.events.eventTimer = 0;
    this.events.cooldown = 0;
    this.events.banner = null;
    this.events.bannerOpacity = 0;

    this.flash('LOADED  (' + data.creatures.length + ' creatures, tick ' + data.tick.toLocaleString() + ')', '#66d9e8');
    return true;
  }
}
