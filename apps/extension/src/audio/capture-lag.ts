/** Samples per block the capture worklet posts (keep equal to `public/capture-worklet.js`). */
export const WORKLET_BLOCK_SAMPLES = 2048;

/**
 * How long before the report was sent the last reported frame ended: the worklet only posts a
 * full block (so the block's audio is that old when it arrives), and the detector still holds the
 * samples of a frame it has not completed. Both come from the real sizes and rates.
 */
export function captureLagMs(sizes: {
  contextRate: number;
  detectorRate: number;
  pendingDetectorSamples: number;
  blockSamples?: number;
}): number {
  const block = ((sizes.blockSamples ?? WORKLET_BLOCK_SAMPLES) / sizes.contextRate) * 1000;
  const pending = (sizes.pendingDetectorSamples / sizes.detectorRate) * 1000;
  return block + pending;
}
