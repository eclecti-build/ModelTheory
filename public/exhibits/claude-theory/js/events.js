var EventTypes = {
  DROUGHT: {
    name: 'DROUGHT',
    description: 'Food becomes scarce',
    color: '#ff922b',
    duration: [300, 600],
    apply: function (world) {
      world.foodSpawnMultiplier = 0.15;
    },
    revert: function (world) {
      world.foodSpawnMultiplier = 1;
    },
  },
  BLOOM: {
    name: 'BLOOM',
    description: 'Vegetation explosion',
    color: '#51cf66',
    duration: [200, 400],
    apply: function (world) {
      world.foodSpawnMultiplier = 4;
      // Immediate burst
      for (var i = 0; i < 80; i++) {
        world.spawnFood();
      }
    },
    revert: function (world) {
      world.foodSpawnMultiplier = 1;
    },
  },
  PLAGUE: {
    name: 'PLAGUE',
    description: 'Disease sweeps the population',
    color: '#be4bdb',
    duration: [150, 350],
    apply: function (world) {
      world.plagueDamage = 0.3;
    },
    revert: function (world) {
      world.plagueDamage = 0;
    },
  },
  MUTATION_STORM: {
    name: 'MUTATION STORM',
    description: 'Cosmic rays increase mutations',
    color: '#e599f7',
    duration: [200, 500],
    apply: function (world) {
      world.mutationMultiplier = 5;
    },
    revert: function (world) {
      world.mutationMultiplier = 1;
    },
  },
  ICE_AGE: {
    name: 'ICE AGE',
    description: 'Metabolism costs increase',
    color: '#74c0fc',
    duration: [300, 500],
    apply: function (world) {
      world.metabolismMultiplier = 2.5;
    },
    revert: function (world) {
      world.metabolismMultiplier = 1;
    },
  },
};

var EventTypeKeys = Object.keys(EventTypes);

class EventSystem {
  constructor(world) {
    this.world = world;
    this.activeEvent = null;
    this.eventTimer = 0;
    this.cooldown = 0;
    this.banner = null;
    this.bannerOpacity = 0;
    this.eventLog = [];

    // World modifier defaults
    world.foodSpawnMultiplier = 1;
    world.plagueDamage = 0;
    world.mutationMultiplier = 1;
    world.metabolismMultiplier = 1;
  }

  update() {
    // Cooldown between events
    if (this.cooldown > 0) {
      this.cooldown--;
    }

    // Active event countdown
    if (this.activeEvent) {
      this.eventTimer--;
      if (this.eventTimer <= 0) {
        this.endEvent();
      }
    }

    // Random event trigger
    if (!this.activeEvent && this.cooldown <= 0 && this.world.tick > 300) {
      // ~0.15% chance per tick ≈ one event every ~11 seconds at 60fps
      if (Math.random() < 0.0015) {
        this.triggerRandom();
      }
    }

    // Apply plague damage
    if (this.world.plagueDamage > 0) {
      for (var i = 0; i < this.world.creatures.length; i++) {
        var c = this.world.creatures[i];
        if (c.alive && Math.random() < 0.02) {
          c.energy -= c.maxEnergy * this.world.plagueDamage;
        }
      }
    }

    // Fade banner
    if (this.activeEvent) {
      if (this.bannerOpacity < 1) this.bannerOpacity = Math.min(1, this.bannerOpacity + 0.03);
    } else {
      if (this.bannerOpacity > 0) this.bannerOpacity = Math.max(0, this.bannerOpacity - 0.02);
    }
  }

  triggerRandom() {
    var key = EventTypeKeys[Math.floor(Math.random() * EventTypeKeys.length)];
    this.trigger(EventTypes[key]);
  }

  trigger(eventType) {
    if (this.activeEvent) return;

    this.activeEvent = eventType;
    var dur = eventType.duration;
    this.eventTimer = dur[0] + Math.floor(Math.random() * (dur[1] - dur[0]));
    this.banner = eventType;
    this.bannerOpacity = 0;

    eventType.apply(this.world);
    this.eventLog.push({ type: eventType.name, tick: this.world.tick });
  }

  endEvent() {
    if (this.activeEvent) {
      this.activeEvent.revert(this.world);
      this.activeEvent = null;
      this.cooldown = 300 + Math.floor(Math.random() * 300); // 5-10 sec cooldown
    }
  }

  renderBanner(ctx, canvasWidth) {
    if (this.bannerOpacity <= 0 || !this.banner) return;

    var alpha = this.bannerOpacity;
    var y = 60;

    // Event name
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 16px Courier New';
    ctx.textAlign = 'center';
    ctx.fillStyle = this.banner.color;
    ctx.fillText(this.banner.name, canvasWidth / 2, y);

    // Description
    ctx.font = '11px Courier New';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillText(this.banner.description, canvasWidth / 2, y + 18);

    // Timer bar
    if (this.activeEvent && this.eventTimer > 0) {
      var dur = this.activeEvent.duration;
      var maxDur = dur[1]; // approximate
      var pct = Math.min(1, this.eventTimer / maxDur);
      var barW = 120;
      var barH = 2;
      var barX = canvasWidth / 2 - barW / 2;
      var barY = y + 26;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = this.banner.color;
      ctx.globalAlpha = alpha * 0.6;
      ctx.fillRect(barX, barY, barW * pct, barH);
    }

    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }
}
