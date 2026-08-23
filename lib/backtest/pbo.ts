// Probability of Backtest Overfitting via Combinatorially Symmetric Cross-Validation
// (Bailey, Borwein, López de Prado & Zhu — see literature/optimization-techniques.md).
// Complementary to deflatedSharpe.ts, not a replacement: DSR asks "is this Sharpe
// distinguishable from the best of N noisy trials," which assumes a trial-Sharpe
// distribution. CSCV instead resamples the data actually available — split it into S
// contiguous slices, form every combinatorially-symmetric in-sample/out-of-sample
// partition, and ask "does the candidate that ranked best in-sample also rank in the
// bottom half out-of-sample?" PBO is the fraction of partitions where that happens. It
// reuses the same finalist candidates (optimize.ts's topCandidates) already backtested on
// validation — no new search runs.

function combinations(pool: number[], k: number): number[][] {
  if (k === 0) return [[]];
  if (pool.length < k) return [];
  const [head, ...rest] = pool;
  const withHead = combinations(rest, k - 1).map((c) => [head, ...c]);
  const withoutHead = combinations(rest, k);
  return [...withHead, ...withoutHead];
}

function sharpeOf(returns: number[]): number {
  if (returns.length < 2) return 0;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / returns.length;
  const stdDev = Math.sqrt(variance);
  return stdDev === 0 ? 0 : mean / stdDev;
}

function sliceIntoBlocks(returns: number[], numSlices: number): number[][] {
  const blockSize = Math.floor(returns.length / numSlices);
  const blocks: number[][] = [];
  for (let i = 0; i < numSlices; i++) {
    const start = i * blockSize;
    const end = i === numSlices - 1 ? returns.length : start + blockSize;
    blocks.push(returns.slice(start, end));
  }
  return blocks;
}

export interface PboInput {
  // One per finalist candidate compared on validation (optimize.ts's topCandidates) —
  // each candidate's own per-period return series over that same validation window.
  candidateReturns: number[][];
  numSlices?: number; // S, must be even — literature recommends 10-16
}

// Fraction of in-sample/out-of-sample combinatorial splits where the candidate that
// looked best in-sample ranked at or below the out-of-sample median — i.e. how often "the
// winner" would have been the wrong pick under a different, equally valid slicing of the
// same data. Standard reading: > 0.5 means the selection is more likely overfit than not.
// Returns null when there isn't enough data or enough candidates to run the test
// meaningfully (need >= 2 candidates and >= numSlices*2 return observations each).
export function probabilityOfBacktestOverfitting({
  candidateReturns,
  numSlices = 10,
}: PboInput): number | null {
  const n = candidateReturns.length;
  if (n < 2) return null;

  const s = numSlices - (numSlices % 2);
  if (s < 4) return null;

  const minLength = Math.min(...candidateReturns.map((r) => r.length));
  if (minLength < s * 2) return null;

  const blocksByCandidate = candidateReturns.map((r) => sliceIntoBlocks(r, s));
  const sliceIndices = Array.from({ length: s }, (_, i) => i);
  const trainCombos = combinations(sliceIndices, s / 2);
  if (trainCombos.length === 0) return null;

  let belowMedianCount = 0;

  for (const trainIdx of trainCombos) {
    const trainSet = new Set(trainIdx);
    const testIdx = sliceIndices.filter((i) => !trainSet.has(i));

    const trainSharpes = blocksByCandidate.map((blocks) =>
      sharpeOf(trainIdx.flatMap((i) => blocks[i]))
    );
    const testSharpes = blocksByCandidate.map((blocks) =>
      sharpeOf(testIdx.flatMap((i) => blocks[i]))
    );

    let bestTrainCandidate = 0;
    for (let c = 1; c < n; c++) {
      if (trainSharpes[c] > trainSharpes[bestTrainCandidate]) bestTrainCandidate = c;
    }

    // Relative rank (percentile) of the in-sample winner's out-of-sample Sharpe among all
    // candidates — 1.0 = also the best out-of-sample, 0.0 = the worst.
    const sortedTest = [...testSharpes].sort((a, b) => a - b);
    const rank = sortedTest.indexOf(testSharpes[bestTrainCandidate]);
    const relativeRank = rank / (n - 1);

    if (relativeRank <= 0.5) belowMedianCount++;
  }

  return belowMedianCount / trainCombos.length;
}
