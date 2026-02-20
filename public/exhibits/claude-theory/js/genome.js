// Gene indices for physical traits
var GENE = {
  SIZE: 0,
  SPEED: 1,
  SENSE: 2,
  DIET: 3,
  AGGRESSION: 4,
  EFFICIENCY: 5,
  REPRO_THRESHOLD: 6,
  MUTATION_RATE: 7,
  HUE: 8,
  SATURATION: 9,
  TURN_RATE: 10,
  SOCIABILITY: 11,
};

var TRAIT_COUNT = Object.keys(GENE).length; // 12
var GENOME_LENGTH = TRAIT_COUNT + Config.BRAIN_WEIGHTS; // 12 + 92 = 104

class Genome {
  constructor(genes) {
    if (genes) {
      this.genes = genes.slice();
    } else {
      this.genes = new Array(GENOME_LENGTH);
      for (var i = 0; i < GENOME_LENGTH; i++) {
        this.genes[i] = Math.random();
      }
    }
  }

  get(index) {
    return this.genes[index];
  }

  // Map a 0-1 gene value to a trait range
  express(index, min, max) {
    return min + this.genes[index] * (max - min);
  }

  // Extract brain weights, scaled from 0-1 to [-scale/2, +scale/2]
  getBrainWeights() {
    var weights = new Array(Config.BRAIN_WEIGHTS);
    var scale = Config.BRAIN_WEIGHT_SCALE;
    for (var i = 0; i < Config.BRAIN_WEIGHTS; i++) {
      weights[i] = this.genes[TRAIT_COUNT + i] * scale - scale / 2;
    }
    return weights;
  }

  // Asexual mutation — perturb genes
  mutate(rate, strength) {
    var child = new Array(GENOME_LENGTH);
    for (var i = 0; i < GENOME_LENGTH; i++) {
      if (Math.random() < rate) {
        child[i] = Math.max(0, Math.min(1,
          this.genes[i] + (Math.random() - 0.5) * strength * 2
        ));
      } else {
        child[i] = this.genes[i];
      }
    }
    return new Genome(child);
  }

  // Sexual reproduction — crossover two genomes then mutate
  // Uses uniform crossover: each gene randomly picked from either parent
  // with occasional contiguous block inheritance for brain weights
  crossover(other, mutationRate, mutationStrength) {
    var child = new Array(GENOME_LENGTH);

    // Trait genes: uniform crossover (each gene from random parent)
    for (var i = 0; i < TRAIT_COUNT; i++) {
      child[i] = Math.random() < 0.5 ? this.genes[i] : other.genes[i];
    }

    // Brain weights: block crossover
    // Pick 1-3 crossover points and alternate between parents
    // This keeps connected weight groups together, preserving learned circuits
    var numCuts = 1 + Math.floor(Math.random() * 3);
    var cuts = [TRAIT_COUNT];
    for (var c = 0; c < numCuts; c++) {
      cuts.push(TRAIT_COUNT + Math.floor(Math.random() * Config.BRAIN_WEIGHTS));
    }
    cuts.push(GENOME_LENGTH);
    cuts.sort(function (a, b) { return a - b; });

    var useFirst = Math.random() < 0.5;
    for (var c = 0; c < cuts.length - 1; c++) {
      var src = useFirst ? this.genes : other.genes;
      for (var i = cuts[c]; i < cuts[c + 1]; i++) {
        child[i] = src[i];
      }
      useFirst = !useFirst;
    }

    // Mutation pass
    for (var i = 0; i < GENOME_LENGTH; i++) {
      if (Math.random() < mutationRate) {
        child[i] = Math.max(0, Math.min(1,
          child[i] + (Math.random() - 0.5) * mutationStrength * 2
        ));
      }
    }

    return new Genome(child);
  }

  // Genetic distance — only compares physical traits, not brain weights
  distanceTo(other) {
    var sum = 0;
    for (var i = 0; i < TRAIT_COUNT; i++) {
      var d = this.genes[i] - other.genes[i];
      sum += d * d;
    }
    return Math.sqrt(sum / TRAIT_COUNT);
  }
}
