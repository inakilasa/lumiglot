/**
 * How long before the report was sent the last reported frame ended. The worklet posts a block
 * only once its last sample was rendered, so the block itself adds nothing at its end; what lags
 * is the part of the detector's frame in progress (samples heard after the last finished frame).
 */
export function captureLagMs(sizes: {
  detectorRate: number;
  pendingDetectorSamples: number;
}): number {
  return (sizes.pendingDetectorSamples / sizes.detectorRate) * 1000;
}
