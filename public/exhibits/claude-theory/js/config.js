var Config = {
  // Population — more creatures = more evolutionary throughput
  INITIAL_CREATURES: 80,
  INITIAL_FOOD: 300,
  FOOD_SPAWN_RATE: 3,
  MAX_FOOD: 600,

  // Gene expression ranges
  SIZE_RANGE: [2, 8],
  SPEED_RANGE: [0.5, 3.5],
  SENSE_RANGE: [30, 200],
  TURN_RANGE: [0.05, 0.3],

  // Energy — slightly forgiving to let brains bootstrap
  BASE_METABOLISM: 0.02,
  MOVEMENT_COST: 0.006,
  FOOD_ENERGY: [15, 35],
  PREDATION_EFFICIENCY: 0.6,
  REPRODUCTION_ENERGY_SPLIT: 0.45,
  MIN_REPRODUCTION_AGE: 60,

  // Mutation
  BASE_MUTATION_RATE: 0.05,
  MUTATION_STRENGTH: 0.1,

  // Population safety
  MIN_POPULATION: 3,
  REPOPULATION_COUNT: 15,
  EMERGENCY_FOOD_THRESHOLD: 15,
  EMERGENCY_FOOD_BURST: 8,

  // Brain architecture
  BRAIN_INPUTS: 12,
  BRAIN_HIDDEN: 6,
  BRAIN_OUTPUTS: 2,
  // Weight count: (12*6) + 6 + (6*2) + 2 = 92
  BRAIN_WEIGHTS: 12 * 6 + 6 + 6 * 2 + 2,
  BRAIN_WEIGHT_SCALE: 4, // genome 0-1 maps to -2..+2
};
