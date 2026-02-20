var nextCreatureId = 0;

class Creature {
  constructor(x, y, genome, energy) {
    this.id = nextCreatureId++;
    this.genome = genome;
    this.x = x;
    this.y = y;
    this.angle = Math.random() * Math.PI * 2;
    this.age = 0;
    this.alive = true;
    this.generation = 0;

    // Lifetime stats
    this.foodEaten = 0;
    this.preyKilled = 0;

    // Trail (ring buffer — Float32Array for zero GC pressure)
    this.trailBuf = new Float32Array(80); // 40 positions * 2 coords
    this.trailLen = 0;
    this.trailIdx = 0;

    // Express trait genes
    this.size = genome.express(GENE.SIZE, ...Config.SIZE_RANGE);
    this.maxSpeed = genome.express(GENE.SPEED, ...Config.SPEED_RANGE);
    this.senseRadius = genome.express(GENE.SENSE, ...Config.SENSE_RANGE);
    this.diet = genome.get(GENE.DIET);
    this.aggression = genome.get(GENE.AGGRESSION);
    this.efficiency = genome.express(GENE.EFFICIENCY, 0.6, 1.4);
    this.reproThreshold = genome.express(GENE.REPRO_THRESHOLD, 0.5, 0.85);
    this.mutationRate = genome.express(GENE.MUTATION_RATE, 0.01, 0.15);
    this.turnRate = genome.express(GENE.TURN_RATE, ...Config.TURN_RANGE);
    this.sociability = genome.get(GENE.SOCIABILITY) - 0.5;

    // Color
    this.hue = genome.get(GENE.HUE) * 360;
    this.saturation = genome.express(GENE.SATURATION, 50, 100);

    // Energy
    this.maxEnergy = this.size * 100;
    this.energy = energy !== undefined ? energy : this.maxEnergy * 0.7;

    // Brain — neural network built from genome weights
    this.brain = new Brain(genome.getBrainWeights());

    // Movement state
    this.targetAngle = this.angle;
    this.speedFactor = 0.5;

    // Brain I/O (stored for inspect panel visualization)
    this.lastInputs = new Array(Config.BRAIN_INPUTS).fill(0);
    this.lastOutputs = [0, 0];
  }

  get energyRatio() {
    return this.energy / this.maxEnergy;
  }

  update(nearbyCreatures, nearbyFood, world) {
    if (!this.alive) return;
    this.age++;

    // --- Brain-based decision ---
    this.think(nearbyCreatures, nearbyFood, world);

    // Apply turn rate — smoothly rotate toward target
    var angleDiff = this.targetAngle - this.angle;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

    if (Math.abs(angleDiff) > this.turnRate) {
      this.angle += Math.sign(angleDiff) * this.turnRate;
    } else {
      this.angle = this.targetAngle;
    }

    // Move
    var speed = this.maxSpeed * this.speedFactor * Math.min(1, this.energyRatio + 0.3);
    this.x += Math.cos(this.angle) * speed;
    this.y += Math.sin(this.angle) * speed;

    // Bounce off boundaries
    if (this.x <= this.size) {
      this.x = this.size;
      this.angle = Math.PI - this.angle;
      this.targetAngle = this.angle;
    } else if (this.x >= world.width - this.size) {
      this.x = world.width - this.size;
      this.angle = Math.PI - this.angle;
      this.targetAngle = this.angle;
    }

    if (this.y <= this.size) {
      this.y = this.size;
      this.angle = -this.angle;
      this.targetAngle = this.angle;
    } else if (this.y >= world.height - this.size) {
      this.y = world.height - this.size;
      this.angle = -this.angle;
      this.targetAngle = this.angle;
    }

    // Record trail position
    if (this.age % 5 === 0) {
      this.trailBuf[this.trailIdx] = this.x;
      this.trailBuf[this.trailIdx + 1] = this.y;
      this.trailIdx = (this.trailIdx + 2) % 80;
      if (this.trailLen < 40) this.trailLen++;
    }

    // Energy cost
    var movementCost = speed * speed * this.size * Config.MOVEMENT_COST;
    var metabolismCost = this.size * Config.BASE_METABOLISM * world.metabolismMultiplier;
    this.energy -= (movementCost + metabolismCost) / this.efficiency;

    if (this.energy <= 0) {
      this.alive = false;
    }
  }

  // ===== NEURAL BRAIN =====
  // No hardcoded behavior. The brain receives raw sensory data
  // and outputs movement commands. All behavior is emergent.

  think(nearbyCreatures, nearbyFood, world) {
    var inputs = this.gatherInputs(nearbyCreatures, nearbyFood, world);
    var outputs = this.brain.forward(inputs);

    this.lastInputs = inputs;
    this.lastOutputs = outputs;

    // Output 0: turn (-1 to 1) → how much to turn
    this.targetAngle = this.angle + outputs[0] * this.turnRate * 4;

    // Output 1: speed (-1 to 1) → mapped to 0.1..1.0
    this.speedFactor = 0.1 + (outputs[1] + 1) / 2 * 0.9;
  }

  gatherInputs(nearbyCreatures, nearbyFood, world) {
    var inputs = new Array(Config.BRAIN_INPUTS);

    // 0: own energy level
    inputs[0] = this.energyRatio;

    // 1-2: nearest food (distance + angle)
    var bestFoodDist = Infinity;
    var bestFood = null;
    for (var i = 0; i < nearbyFood.length; i++) {
      var d = this.distTo(nearbyFood[i].x, nearbyFood[i].y);
      if (d < bestFoodDist) {
        bestFoodDist = d;
        bestFood = nearbyFood[i];
      }
    }
    if (bestFood) {
      inputs[1] = Math.min(1, bestFoodDist / this.senseRadius);
      inputs[2] = this.relativeAngle(bestFood.x, bestFood.y) / Math.PI;
    } else {
      inputs[1] = 1;
      inputs[2] = 0;
    }

    // 3-8: two nearest creatures (distance, angle, relative size each)
    var c1Dist = Infinity, c1 = null;
    var c2Dist = Infinity, c2 = null;
    for (var i = 0; i < nearbyCreatures.length; i++) {
      var c = nearbyCreatures[i];
      if (c.id === this.id || !c.alive) continue;
      var d = this.distTo(c.x, c.y);
      if (d < c1Dist) {
        c2Dist = c1Dist; c2 = c1;
        c1Dist = d; c1 = c;
      } else if (d < c2Dist) {
        c2Dist = d; c2 = c;
      }
    }

    if (c1) {
      inputs[3] = Math.min(1, c1Dist / this.senseRadius);
      inputs[4] = this.relativeAngle(c1.x, c1.y) / Math.PI;
      inputs[5] = Math.max(-1, Math.min(1, (c1.size - this.size) / 6));
    } else {
      inputs[3] = 1; inputs[4] = 0; inputs[5] = 0;
    }

    if (c2) {
      inputs[6] = Math.min(1, c2Dist / this.senseRadius);
      inputs[7] = this.relativeAngle(c2.x, c2.y) / Math.PI;
      inputs[8] = Math.max(-1, Math.min(1, (c2.size - this.size) / 6));
    } else {
      inputs[6] = 1; inputs[7] = 0; inputs[8] = 0;
    }

    // 9: crowding — how many creatures nearby
    var crowd = 0;
    var halfSense = this.senseRadius * 0.5;
    for (var i = 0; i < nearbyCreatures.length; i++) {
      if (nearbyCreatures[i].id !== this.id &&
          this.distTo(nearbyCreatures[i].x, nearbyCreatures[i].y) < halfSense) {
        crowd++;
      }
    }
    inputs[9] = Math.min(1, crowd / 8);

    // 10: wall proximity
    var wallDist = Math.min(this.x, this.y,
      world.width - this.x, world.height - this.y);
    inputs[10] = Math.min(1, wallDist / this.senseRadius);

    // 11: constant bias
    inputs[11] = 1.0;

    return inputs;
  }

  relativeAngle(tx, ty) {
    var abs = Math.atan2(ty - this.y, tx - this.x);
    var rel = abs - this.angle;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    return rel;
  }

  // ===== EATING & HUNTING =====
  // These are automatic — if you're close enough, you eat.
  // The brain's job is to navigate, not decide to chew.

  tryEat(food) {
    if (!this.alive || this.diet > 0.8) return false;
    var dist = this.distTo(food.x, food.y);
    if (dist < this.size + food.radius) {
      this.energy = Math.min(this.maxEnergy,
        this.energy + food.energy * this.efficiency
      );
      this.foodEaten++;
      return true;
    }
    return false;
  }

  tryHunt(other) {
    if (!this.alive || !other.alive) return false;
    if (this.diet < 0.3) return false;
    if (other.size >= this.size * 0.9) return false;

    var dist = this.distTo(other.x, other.y);
    if (dist < this.size + other.size) {
      this.energy = Math.min(this.maxEnergy,
        this.energy + other.energy * Config.PREDATION_EFFICIENCY
      );
      other.alive = false;
      this.preyKilled++;
      return true;
    }
    return false;
  }

  // ===== REPRODUCTION =====

  canReproduce() {
    return this.alive &&
      this.age > Config.MIN_REPRODUCTION_AGE &&
      this.energyRatio > this.reproThreshold;
  }

  reproduce(mutationMultiplier, mate) {
    var childEnergy = this.energy * Config.REPRODUCTION_ENERGY_SPLIT;
    this.energy -= childEnergy;

    var rate = (this.mutationRate + Config.BASE_MUTATION_RATE) * (mutationMultiplier || 1);
    var childGenome;

    if (mate) {
      // Sexual reproduction — crossover + mutation
      childGenome = this.genome.crossover(mate.genome, rate, Config.MUTATION_STRENGTH);
      // Mate also pays energy
      mate.energy -= mate.energy * Config.REPRODUCTION_ENERGY_SPLIT * 0.3;
    } else {
      // Asexual fallback — mutation only
      childGenome = this.genome.mutate(rate, Config.MUTATION_STRENGTH);
    }

    var offset = this.size * 3;
    var cx = this.x + (Math.random() - 0.5) * offset;
    var cy = this.y + (Math.random() - 0.5) * offset;

    var child = new Creature(cx, cy, childGenome, childEnergy);
    child.generation = Math.max(this.generation, mate ? mate.generation : 0) + 1;
    return child;
  }

  distTo(x, y) {
    var dx = this.x - x;
    var dy = this.y - y;
    return Math.sqrt(dx * dx + dy * dy);
  }
}
