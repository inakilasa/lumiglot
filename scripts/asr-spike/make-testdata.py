"""M5-T2 spike: build a short "film" of real speech + subtitles for the Whisper benchmark.

Input: the LibriSpeech dummy parquet (hf-internal-testing/librispeech_asr_dummy, 73 utterances,
LibriSpeech CC BY 4.0, Panayotov et al. 2015). It is downloaded at run time and NEVER committed,
nor is anything generated from it (see README.md).

Output (in OUT_DIR): film.srt, film-{clean,noisy,music}.wav (16 kHz mono PCM16), manifest.json.
Usage: python -I make-testdata.py <parquet> <out_dir>   (needs numpy, pyarrow, soundfile)
"""

import io
import json
import sys

import numpy as np
import pyarrow.parquet as pq
import soundfile as sf

RATE = 16_000
SEED = 20261216
MAX_CUE_WORDS = 12


def load_utterances(parquet_path):
    table = pq.read_table(parquet_path).to_pylist()
    table.sort(key=lambda row: row["id"])
    out = []
    for row in table:
        audio, rate = sf.read(io.BytesIO(row["audio"]["bytes"]), dtype="float32")
        assert rate == RATE, rate
        out.append((audio, row["text"].lower()))
    return out


def split_cues(text, start_ms, end_ms):
    """Split one utterance in <= MAX_CUE_WORDS cues, time proportional to characters."""
    words = text.split()
    groups = [words[i : i + MAX_CUE_WORDS] for i in range(0, len(words), MAX_CUE_WORDS)]
    total = sum(len(" ".join(g)) for g in groups)
    cues, t = [], start_ms
    for group in groups:
        length = (end_ms - start_ms) * len(" ".join(group)) / total
        cues.append((t, t + length, " ".join(group)))
        t += length
    return cues


def build_film(recordings, rng):
    pieces, cues, truth, pos = [], [], [], 0
    for audio, text in recordings:
        gap = int(rng.uniform(0.6, 2.5) * RATE)
        pieces += [np.zeros(gap, np.float32), audio]
        start = (pos + gap) / RATE * 1000
        pos += gap + len(audio)
        truth.append({"startMs": round(start), "endMs": round(pos / RATE * 1000), "text": text})
        for s, e, t in split_cues(text, start, pos / RATE * 1000):
            # Real subtitles are off the voice: start -150..+250 ms, end -100..+500 ms.
            cues.append((s + rng.uniform(-150, 250), e + rng.uniform(-100, 500), t))
    pieces.append(np.zeros(RATE, np.float32))
    return np.concatenate(pieces), cues, truth


def db(x):
    return 10 ** (x / 20)


def rms(x):
    return float(np.sqrt(np.mean(x**2)) + 1e-12)


def room(speech, rng):
    """Direct sound + a short reverb tail (~0.25 s, -10 dB energy), like a phone across a room."""
    n = int(0.25 * RATE)
    tail = rng.normal(0, 1, n) * np.exp(-np.arange(n) / (0.05 * RATE))
    ir = tail * 0.3 / np.sqrt(np.sum(tail**2))
    ir[0] = 1.0
    return np.convolve(speech, ir)[: len(speech)].astype(np.float32)


def fan_noise(n, rng):
    white = rng.normal(0, 1, n)
    return np.convolve(white, np.ones(8) / 8, mode="same").astype(np.float32)


def music_bed(n):
    t = np.arange(n) / RATE
    chords = [(220.0, 277.2, 329.6), (196.0, 246.9, 293.7), (174.6, 220.0, 261.6)]
    out = np.zeros(n, np.float32)
    for i in range(0, n, 4 * RATE):
        seg = slice(i, min(n, i + 4 * RATE))
        for f in chords[(i // (4 * RATE)) % 3]:
            out[seg] += np.sin(2 * np.pi * f * t[seg]) + 0.3 * np.sin(4 * np.pi * f * t[seg])
    return out


def volume_steps(n, rng, span_db):
    gains, i = np.ones(n, np.float32), 0
    while i < n:
        step = int(rng.uniform(5, 10) * RATE)
        gains[i : i + step] = db(rng.uniform(-span_db, span_db))
        i += step
    return gains


def mix(speech, rng, condition):
    wet = room(speech, rng)
    level = rms(speech[np.abs(speech) > 0.01])
    if condition == "clean":
        out = wet + fan_noise(len(wet), rng) * level * db(-30) / rms(fan_noise(RATE, rng))
    elif condition == "noisy":
        noise = fan_noise(len(wet), rng)
        out = wet * volume_steps(len(wet), rng, 8) + noise * level * db(-8) / rms(noise)
    else:
        bed = music_bed(len(wet))
        noise = fan_noise(len(wet), rng)
        out = wet * volume_steps(len(wet), rng, 6)
        out = out + bed * level * db(-5) / rms(bed) + noise * level * db(-10) / rms(noise)
    return (out / np.abs(out).max() * 0.9).astype(np.float32)


def srt_time(ms):
    ms = max(0, int(round(ms)))
    h, ms = divmod(ms, 3_600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"


def main(parquet_path, out_dir):
    rng = np.random.default_rng(SEED)
    speech, cues, utterances = build_film(load_utterances(parquet_path), rng)
    with open(f"{out_dir}/film.srt", "w", encoding="utf-8") as f:
        for i, (s, e, t) in enumerate(cues, 1):
            f.write(f"{i}\n{srt_time(s)} --> {srt_time(e)}\n{t}\n\n")
    for condition in ("clean", "noisy", "music"):
        sf.write(f"{out_dir}/film-{condition}.wav", mix(speech, rng, condition), RATE, "PCM_16")
    manifest = {
        "durationMs": round(len(speech) / RATE * 1000),
        "conditions": ["clean", "noisy", "music"],
        "cues": len(cues),
        "source": "LibriSpeech dummy (CC BY 4.0), local benchmark only",
        "utterances": utterances,
    }
    with open(f"{out_dir}/manifest.json", "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(json.dumps(manifest))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
