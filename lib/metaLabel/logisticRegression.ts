// Hand-rolled to match this codebase's existing style (lib/backtest/deflatedSharpe.ts
// hand-rolls its own normal-CDF rather than pulling in a stats library) — no ML
// dependency exists in package.json, and one small classifier doesn't warrant adding one.

export interface Scaler {
  mean: number[];
  stdDev: number[];
}

export function fitScaler(X: number[][]): Scaler {
  const n = X.length;
  const dims = X[0]?.length ?? 0;
  const mean = new Array(dims).fill(0);
  for (const row of X) for (let d = 0; d < dims; d++) mean[d] += row[d] / n;

  const stdDev = new Array(dims).fill(0);
  for (const row of X) for (let d = 0; d < dims; d++) stdDev[d] += (row[d] - mean[d]) ** 2 / n;
  for (let d = 0; d < dims; d++) stdDev[d] = Math.sqrt(stdDev[d]) || 1; // avoid div-by-zero on a constant feature

  return { mean, stdDev };
}

export function applyScaler(scaler: Scaler, x: number[]): number[] {
  return x.map((v, d) => (v - scaler.mean[d]) / scaler.stdDev[d]);
}

export interface LogisticModel {
  weights: number[];
  bias: number;
}

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

export function trainLogisticRegression(
  X: number[][],
  y: number[],
  { epochs = 500, learningRate = 0.1, l2 = 0.01 }: { epochs?: number; learningRate?: number; l2?: number } = {}
): LogisticModel {
  const n = X.length;
  const dims = X[0]?.length ?? 0;
  const weights = new Array(dims).fill(0);
  let bias = 0;

  for (let epoch = 0; epoch < epochs; epoch++) {
    const gradW = new Array(dims).fill(0);
    let gradB = 0;

    for (let i = 0; i < n; i++) {
      const z = X[i].reduce((sum, v, d) => sum + v * weights[d], bias);
      const pred = sigmoid(z);
      const error = pred - y[i];
      for (let d = 0; d < dims; d++) gradW[d] += (error * X[i][d]) / n;
      gradB += error / n;
    }

    // L2 penalty keeps weights small — with training sets this size (a few dozen to a
    // couple hundred labeled entries), an unregularized fit can chase noise easily.
    for (let d = 0; d < dims; d++) weights[d] -= learningRate * (gradW[d] + l2 * weights[d]);
    bias -= learningRate * gradB;
  }

  return { weights, bias };
}

export function predictProb(model: LogisticModel, x: number[]): number {
  const z = x.reduce((sum, v, d) => sum + v * model.weights[d], model.bias);
  return sigmoid(z);
}
