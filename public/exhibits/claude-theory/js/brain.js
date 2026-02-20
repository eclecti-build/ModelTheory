// Simple feedforward neural network
// Architecture: inputs → hidden (tanh) → outputs (tanh)
// Weights are stored as a flat array and evolved through the genome

class Brain {
  constructor(weights) {
    this.inputSize = Config.BRAIN_INPUTS;
    this.hiddenSize = Config.BRAIN_HIDDEN;
    this.outputSize = Config.BRAIN_OUTPUTS;

    // Unpack flat weight array into layers
    var idx = 0;
    var ihCount = this.inputSize * this.hiddenSize;
    var hoCount = this.hiddenSize * this.outputSize;

    this.weightsIH = weights.slice(idx, idx + ihCount); idx += ihCount;
    this.biasH = weights.slice(idx, idx + this.hiddenSize); idx += this.hiddenSize;
    this.weightsHO = weights.slice(idx, idx + hoCount); idx += hoCount;
    this.biasO = weights.slice(idx, idx + this.outputSize); idx += this.outputSize;
  }

  forward(inputs) {
    var hidden = new Array(this.hiddenSize);
    var hs = this.hiddenSize;

    // Input → Hidden
    for (var j = 0; j < hs; j++) {
      var sum = this.biasH[j];
      for (var i = 0; i < this.inputSize; i++) {
        sum += inputs[i] * this.weightsIH[i * hs + j];
      }
      hidden[j] = Math.tanh(sum);
    }

    // Hidden → Output
    var output = new Array(this.outputSize);
    var os = this.outputSize;
    for (var j = 0; j < os; j++) {
      var sum = this.biasO[j];
      for (var i = 0; i < hs; i++) {
        sum += hidden[i] * this.weightsHO[i * os + j];
      }
      output[j] = Math.tanh(sum);
    }

    return output;
  }
}
