class Food {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.energy = Config.FOOD_ENERGY[0] +
      Math.random() * (Config.FOOD_ENERGY[1] - Config.FOOD_ENERGY[0]);
    this.radius = 2 + (this.energy / Config.FOOD_ENERGY[1]) * 2;
    this.alive = true;
  }
}

class World {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.creatures = [];
    this.food = [];
    this.tick = 0;
    this.totalBorn = 0;
    this.totalDied = 0;
    this.maxGeneration = 0;

    // Event system multipliers (modified by EventSystem)
    this.foodSpawnMultiplier = 1;
    this.plagueDamage = 0;
    this.mutationMultiplier = 1;
    this.metabolismMultiplier = 1;

    // Death callback for analytics
    this.onDeath = null;
  }

  init() {
    // Seed creatures with random genomes
    for (let i = 0; i < Config.INITIAL_CREATURES; i++) {
      const x = Math.random() * this.width;
      const y = Math.random() * this.height;
      this.creatures.push(new Creature(x, y, new Genome()));
    }

    // Seed food
    for (let i = 0; i < Config.INITIAL_FOOD; i++) {
      this.spawnFood();
    }
  }

  spawnFood() {
    if (this.food.length >= Config.MAX_FOOD) return;

    let x, y;
    // 60% chance to cluster near existing food (mimics plant growth)
    if (this.food.length > 0 && Math.random() < 0.6) {
      const parent = this.food[Math.floor(Math.random() * this.food.length)];
      x = parent.x + (Math.random() - 0.5) * 80;
      y = parent.y + (Math.random() - 0.5) * 80;
    } else {
      x = Math.random() * this.width;
      y = Math.random() * this.height;
    }

    x = Math.max(0, Math.min(this.width, x));
    y = Math.max(0, Math.min(this.height, y));
    this.food.push(new Food(x, y));
  }

  update() {
    this.tick++;

    // Grow food (affected by events)
    var foodSpawns = Config.FOOD_SPAWN_RATE * this.foodSpawnMultiplier;
    var wholeSpawns = Math.floor(foodSpawns);
    if (Math.random() < foodSpawns - wholeSpawns) wholeSpawns++;
    for (let i = 0; i < wholeSpawns; i++) {
      this.spawnFood();
    }

    // Update each creature
    for (let c = 0; c < this.creatures.length; c++) {
      const creature = this.creatures[c];
      if (!creature.alive) continue;

      // Gather nearby entities (within sense radius)
      const nearby = [];
      const nearbyFood = [];
      const sense = creature.senseRadius;

      for (let j = 0; j < this.creatures.length; j++) {
        const other = this.creatures[j];
        if (other.id === creature.id || !other.alive) continue;
        if (Math.abs(other.x - creature.x) < sense &&
            Math.abs(other.y - creature.y) < sense) {
          nearby.push(other);
        }
      }

      for (let j = 0; j < this.food.length; j++) {
        const f = this.food[j];
        if (!f.alive) continue;
        if (Math.abs(f.x - creature.x) < sense &&
            Math.abs(f.y - creature.y) < sense) {
          nearbyFood.push(f);
        }
      }

      // Think and move
      creature.update(nearby, nearbyFood, this);

      // Try eating food
      for (let j = 0; j < nearbyFood.length; j++) {
        if (nearbyFood[j].alive && creature.tryEat(nearbyFood[j])) {
          nearbyFood[j].alive = false;
        }
      }

      // Try hunting
      for (let j = 0; j < nearby.length; j++) {
        creature.tryHunt(nearby[j]);
      }
    }

    // Reproduction — sexual with nearby mate, asexual as fallback
    const newborns = [];
    var mateRange = 60; // max distance to find a mate
    for (let i = 0; i < this.creatures.length; i++) {
      const creature = this.creatures[i];
      if (!creature.canReproduce()) continue;

      // Look for a nearby mate (any creature with decent energy)
      var mate = null;
      var mateDist = Infinity;
      for (let j = 0; j < this.creatures.length; j++) {
        var other = this.creatures[j];
        if (other.id === creature.id || !other.alive) continue;
        if (other.energyRatio < 0.3) continue; // too weak to mate
        var dx = other.x - creature.x;
        var dy = other.y - creature.y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < mateRange && d < mateDist) {
          mateDist = d;
          mate = other;
        }
      }

      const child = creature.reproduce(this.mutationMultiplier, mate);
      newborns.push(child);
      this.totalBorn++;
      if (child.generation > this.maxGeneration) {
        this.maxGeneration = child.generation;
      }
    }
    for (let i = 0; i < newborns.length; i++) {
      this.creatures.push(newborns[i]);
    }

    // Record deaths for analytics
    if (this.onDeath) {
      for (var i = 0; i < this.creatures.length; i++) {
        if (!this.creatures[i].alive) this.onDeath(this.creatures[i]);
      }
    }

    // Remove the dead
    const prevCount = this.creatures.length;
    this.creatures = this.creatures.filter(c => c.alive);
    this.totalDied += prevCount - this.creatures.length;

    this.food = this.food.filter(f => f.alive);

    // Emergency food if population is struggling
    if (this.creatures.length < Config.EMERGENCY_FOOD_THRESHOLD &&
        this.creatures.length > 0) {
      for (let i = 0; i < Config.EMERGENCY_FOOD_BURST; i++) {
        this.spawnFood();
      }
    }

    // Repopulate if near extinction
    if (this.creatures.length < Config.MIN_POPULATION) {
      for (let i = 0; i < Config.REPOPULATION_COUNT; i++) {
        const x = Math.random() * this.width;
        const y = Math.random() * this.height;
        this.creatures.push(new Creature(x, y, new Genome()));
      }
    }
  }

  getStats() {
    const pop = this.creatures.length;
    if (pop === 0) {
      return {
        tick: this.tick, population: 0, food: this.food.length,
        avgEnergy: '0', avgSize: '0', avgSpeed: '0', avgDiet: '0',
        avgGeneration: '0', maxGeneration: this.maxGeneration,
        herbivores: 0, omnivores: 0, carnivores: 0,
        totalBorn: this.totalBorn, totalDied: this.totalDied,
      };
    }

    let sumEnergy = 0, sumSize = 0, sumSpeed = 0, sumDiet = 0, sumGen = 0;
    let herbivores = 0, omnivores = 0, carnivores = 0;

    for (let i = 0; i < pop; i++) {
      const c = this.creatures[i];
      sumEnergy += c.energyRatio;
      sumSize += c.size;
      sumSpeed += c.maxSpeed;
      sumDiet += c.diet;
      sumGen += c.generation;

      if (c.diet < 0.3) herbivores++;
      else if (c.diet > 0.7) carnivores++;
      else omnivores++;
    }

    return {
      tick: this.tick,
      population: pop,
      food: this.food.length,
      avgEnergy: (sumEnergy / pop).toFixed(2),
      avgSize: (sumSize / pop).toFixed(1),
      avgSpeed: (sumSpeed / pop).toFixed(1),
      avgDiet: (sumDiet / pop).toFixed(2),
      avgGeneration: (sumGen / pop).toFixed(1),
      maxGeneration: this.maxGeneration,
      herbivores, omnivores, carnivores,
      totalBorn: this.totalBorn,
      totalDied: this.totalDied,
    };
  }
}
