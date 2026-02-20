// Species auto-detection via genome clustering
// Uses simple centroid-based clustering with a genetic distance threshold

var SPECIES_NAMES = [
  'Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta',
  'Iota', 'Kappa', 'Lambda', 'Mu', 'Nu', 'Xi', 'Omicron', 'Pi',
  'Rho', 'Sigma', 'Tau', 'Upsilon', 'Phi', 'Chi', 'Psi', 'Omega',
  'Apex', 'Bravo', 'Crux', 'Dawn', 'Echo', 'Flux', 'Gale', 'Helix',
];

var nextSpeciesId = 0;

class Species {
  constructor(centroid, name) {
    this.id = nextSpeciesId++;
    this.name = name;
    this.centroid = centroid; // Genome genes array (averaged)
    this.members = [];
    this.population = 0;
    this.born = 0;
    this.peak = 0;
    this.color = 'hsl(' + (centroid[GENE.HUE] * 360) + ',' +
      (50 + centroid[GENE.SATURATION] * 50) + '%,60%)';
  }
}

class SpeciesTracker {
  constructor() {
    this.species = [];
    this.creatureSpeciesMap = {}; // creature id -> species id
    this.threshold = 0.18; // genetic distance to be "same species"
    this.updateInterval = 60; // re-cluster every N ticks
    this.tickCounter = 0;
    this.nameIndex = 0;
    this.extinctSpecies = [];
  }

  nextName() {
    var name = SPECIES_NAMES[this.nameIndex % SPECIES_NAMES.length];
    if (this.nameIndex >= SPECIES_NAMES.length) {
      name += ' ' + Math.floor(this.nameIndex / SPECIES_NAMES.length + 1);
    }
    this.nameIndex++;
    return name;
  }

  update(creatures) {
    this.tickCounter++;
    if (this.tickCounter % this.updateInterval !== 0) return;

    // Reset member lists
    for (var i = 0; i < this.species.length; i++) {
      this.species[i].members = [];
      this.species[i].population = 0;
    }

    // Assign each creature to nearest species or create new one
    for (var i = 0; i < creatures.length; i++) {
      var c = creatures[i];
      if (!c.alive) continue;

      var bestSpecies = null;
      var bestDist = Infinity;

      for (var j = 0; j < this.species.length; j++) {
        var dist = this.genomeDistToCentroid(c.genome, this.species[j].centroid);
        if (dist < this.threshold && dist < bestDist) {
          bestDist = dist;
          bestSpecies = this.species[j];
        }
      }

      if (bestSpecies) {
        bestSpecies.members.push(c);
        bestSpecies.population++;
        this.creatureSpeciesMap[c.id] = bestSpecies.id;
      } else {
        // New species!
        var newSpecies = new Species(c.genome.genes.slice(0, TRAIT_COUNT), this.nextName());
        newSpecies.members.push(c);
        newSpecies.population = 1;
        newSpecies.born = c.age;
        this.species.push(newSpecies);
        this.creatureSpeciesMap[c.id] = newSpecies.id;
      }
    }

    // Update centroids based on current members
    for (var i = 0; i < this.species.length; i++) {
      var sp = this.species[i];
      if (sp.members.length === 0) continue;

      var newCentroid = new Array(TRAIT_COUNT).fill(0);
      for (var j = 0; j < sp.members.length; j++) {
        var genes = sp.members[j].genome.genes;
        for (var k = 0; k < TRAIT_COUNT; k++) {
          newCentroid[k] += genes[k];
        }
      }
      for (var k = 0; k < TRAIT_COUNT; k++) {
        newCentroid[k] /= sp.members.length;
      }
      sp.centroid = newCentroid;
      sp.color = 'hsl(' + (newCentroid[GENE.HUE] * 360) + ',' +
        (50 + newCentroid[GENE.SATURATION] * 50) + '%,60%)';

      if (sp.population > sp.peak) sp.peak = sp.population;
    }

    // Track extinctions and remove empty species after grace period
    var alive = [];
    for (var i = 0; i < this.species.length; i++) {
      if (this.species[i].population > 0) {
        alive.push(this.species[i]);
      } else {
        this.extinctSpecies.push(this.species[i]);
      }
    }
    this.species = alive;
  }

  genomeDistToCentroid(genome, centroid) {
    var sum = 0;
    // Only compare physical trait genes, not brain weights
    for (var i = 0; i < TRAIT_COUNT; i++) {
      var d = genome.genes[i] - centroid[i];
      sum += d * d;
    }
    return Math.sqrt(sum / TRAIT_COUNT);
  }

  getSpeciesForCreature(creatureId) {
    var spId = this.creatureSpeciesMap[creatureId];
    if (spId === undefined) return null;
    for (var i = 0; i < this.species.length; i++) {
      if (this.species[i].id === spId) return this.species[i];
    }
    return null;
  }

  getStats() {
    // Sort by population descending
    var sorted = this.species.slice().sort(function (a, b) {
      return b.population - a.population;
    });
    return {
      count: this.species.length,
      extinct: this.extinctSpecies.length,
      top: sorted.slice(0, 5),
    };
  }
}
