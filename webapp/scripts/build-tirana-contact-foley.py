"""Rebuild the optional Tirana contact bank from our local CC0 Foley.

Run with Python 3, numpy, scipy, scikit-learn and ffmpeg. This is an offline
authoring tool. No game code, recordings or model weights leave this machine.
"""
import os
from pathlib import Path
import subprocess

for name in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[name] = "1"

import numpy as np
from scipy import signal
from sklearn.decomposition import NMF


ROOT = Path(__file__).resolve().parents[1] / "public/assets/tirana-street-audio"
RATE = 24000
SLOT = round(.36 * RATE)
LENGTH = round(.31 * RATE)
WINDOW = dict(nperseg=512, noverlap=384)
PCM = ["-f", "f32le", "-ar", str(RATE), "-ac", "1"]
FFMPEG = ["ffmpeg", "-loglevel", "error", "-nostdin"]


def spectrum(x):
    return signal.stft(x, **WINDOW)[2].T


def render(clip, seed):
    # Learn per-texture spectral bases. Vary their timing and relative
    # strengths independently so successive contacts have different tails.
    onset = np.flatnonzero(np.abs(clip) > .04 * np.max(np.abs(clip)))[0]
    samples = clip[max(0, onset - 48):][:int(.45 * RATE)]
    frames = np.abs(spectrum(samples))
    model = NMF(n_components=6, init="nndsvda", random_state=seed,
                max_iter=800, tol=.001)
    activation = model.fit_transform(frames / frames.max())
    rng = np.random.default_rng(seed)
    timeline = np.arange(len(activation))
    for speed in (.87, 1.03, 1.17):
        envelope = np.column_stack([
            np.interp(timeline * speed * rng.uniform(.92, 1.08),
                      timeline, a, right=0) for a in activation.T
        ])
        magnitude = (envelope * rng.uniform(.6, 1.4, 6)) @ model.components_
        # Reconstruct phases using alternating STFT projections (Griffin-Lim).
        phase = rng.uniform(-np.pi, np.pi, magnitude.shape)
        for _ in range(10):
            audio = signal.istft((magnitude * np.exp(1j * phase)).T, **WINDOW)[1]
            phase = np.angle(spectrum(audio))
        take = audio[:LENGTH].copy()
        take[:36] *= np.linspace(0, 1, 36)
        take[-1440:] *= np.linspace(1, 0, 1440) ** 2
        take *= .78 / np.max(np.abs(take))
        yield np.pad(take, (0, SLOT - LENGTH))


def main():
    raw = subprocess.check_output(FFMPEG + ["-i", str(ROOT / "v2/game-cues.mp3"), *PCM, "-"])
    recording = np.frombuffer(raw, "<f4").astype(float)
    bank = []
    for family, start in enumerate((1.8, 3.6, 4.2)):  # cloth, metal, glass
        i = round(start * RATE)
        bank.extend(render(recording[i:i+RATE//2], 27 + family))
    if (np.shape(bank) != (9, SLOT) or not np.isfinite(bank).all()
            or len(np.unique(bank, axis=0)) != 9):
        raise ValueError("Invalid Foley bank")
    target = ROOT / "v3/contact-variations.mp3"
    target.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(FFMPEG + ["-y", *PCM, "-i", "-", "-b:a", "56k",
                            "-map_metadata", "-1", str(target)],
                   input=np.asarray(bank, dtype="<f4").tobytes(), check=True)
    print(target, target.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
