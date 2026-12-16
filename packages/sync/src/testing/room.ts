import { Biquad } from "../biquad";
import { between, type Rng } from "./rng";

const dbToGain = (db: number) => 10 ** (db / 20);

/** RMS of the samples that are not (near) silent: the level of the "active" signal. */
export function activeRms(signal: Float32Array): number {
  let sum = 0;
  let count = 0;
  for (const v of signal) {
    if (Math.abs(v) < 1e-4) continue;
    sum += v * v;
    count++;
  }
  return count ? Math.sqrt(sum / count) : 0;
}

/** Scales `signal` in place so its active RMS is `db` dBFS. */
export function setLevel(signal: Float32Array, db: number): Float32Array {
  const rms = activeRms(signal);
  if (rms > 0)
    for (let i = 0; i < signal.length; i++) signal[i] = (signal[i] ?? 0) * (dbToGain(db) / rms);
  return signal;
}

/** Fan / street hum: low-passed white noise with a little high-frequency hiss, at `db` dBFS. */
export function roomNoise(rng: Rng, rate: number, length: number, db: number): Float32Array {
  const rumble = Biquad.lowPass(rate, 400);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++)
    out[i] = 4 * rumble.process(rng() * 2 - 1) + 0.2 * (rng() * 2 - 1);
  return setLevel(out, db);
}

/** Soundtrack-like bed: slow chord changes of harmonic tones (continuous, so harder for a VAD). */
export function musicBed(rng: Rng, rate: number, length: number, db: number): Float32Array {
  const out = new Float32Array(length);
  const chordSamples = Math.round(rate * 2.5);
  for (let start = 0; start < length; start += chordSamples) {
    const root = between(rng, 110, 220);
    const notes = [root, root * 1.26, root * 1.5, root * 2];
    for (let i = start; i < Math.min(length, start + chordSamples); i++) {
      let v = 0;
      for (const f of notes)
        v += Math.sin((2 * Math.PI * f * i) / rate) + 0.3 * Math.sin((4 * Math.PI * f * i) / rate);
      out[i] = v;
    }
  }
  return setLevel(out, db);
}

/** Non-dialogue sound effects (door slams, steps): short noise bursts the subtitles don't cover. */
export function effects(rng: Rng, rate: number, length: number, db: number): Float32Array {
  const out = new Float32Array(length);
  const band = Biquad.bandPass(rate, 1200, 1);
  for (
    let at = Math.round(rate * between(rng, 1, 5));
    at < length;
    at += Math.round(rate * between(rng, 4, 12))
  ) {
    const burst = Math.round(rate * between(rng, 0.08, 0.4));
    for (let i = 0; i < burst && at + i < length; i++)
      out[at + i] = (rng() * 2 - 1) * Math.exp((-4 * i) / burst);
  }
  for (let i = 0; i < length; i++) out[i] = band.process(out[i] ?? 0);
  return setLevel(out, db);
}

/** TV volume / scene loudness changes: a gain step every 5-10 s within ±`rangeDb`. */
export function levelChanges(signal: Float32Array, rng: Rng, rate: number, rangeDb: number): void {
  let gain = 1;
  let next = 0;
  for (let i = 0; i < signal.length; i++) {
    if (i >= next) {
      gain = dbToGain(between(rng, -rangeDb, rangeDb));
      next = i + Math.round(rate * between(rng, 5, 10));
    }
    signal[i] = (signal[i] ?? 0) * gain;
  }
}

/** Cheap room reverb: a few decaying echoes (phone a few metres from the TV). */
export function reverb(signal: Float32Array, rate: number): Float32Array {
  const out = Float32Array.from(signal);
  const taps: [number, number][] = [
    [0.011, 0.35],
    [0.023, 0.25],
    [0.041, 0.18],
    [0.067, 0.12],
    [0.097, 0.08],
  ];
  for (const [seconds, gain] of taps) {
    const delay = Math.round(seconds * rate);
    for (let i = delay; i < out.length; i++)
      out[i] = (out[i] ?? 0) + gain * (signal[i - delay] ?? 0);
  }
  return out;
}
