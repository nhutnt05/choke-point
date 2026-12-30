# /// script
# requires-python = ">=3.10,<3.13"
# dependencies = ["kokoro-onnx==0.4.9", "soundfile>=0.13", "numpy"]
# ///
"""Makes the sound of a crowd: many Kokoro voices talking over each other, in a loop without a seam.

Usage: uv run scripts/murmur.py kokoro-v1.0.onnx voices-v1.0.bin
"""
import pathlib
import sys

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

RATE, SECONDS, EXTRA, VOICES = 24000, 12, 0.5, 90
PHRASES = [
    "Which way do we go?", "Hold my hand, stay close to me.", "Wait, wait for me!", "Is the gate open on that side?",
    "I can't see anything from here.", "Where is she? She was right behind us.", "Keep moving, please, keep moving.",
    "It's this way, I think.", "Everybody is getting wet.", "Don't push, there are children here.", "What did they say?",
    "I couldn't hear it. Say that again?", "Let's go back to the car.", "My phone is soaked.", "Come on, come on, quickly.",
]
rng = np.random.default_rng(7)
kokoro = Kokoro(sys.argv[1], sys.argv[2])
names = [v for v in kokoro.get_voices() if v[0] in "ab"]
length = RATE * SECONDS
mix = np.zeros(length)
for k in range(VOICES):
    sound, _ = kokoro.create(PHRASES[k % len(PHRASES)], voice=names[k % len(names)], speed=float(rng.uniform(0.95, 1.25)), lang="en-gb")
    # The clip wraps round the end of the loop, so there is no seam to hear.
    at = (int(rng.integers(length)) + np.arange(len(sound))) % length
    np.add.at(mix, at, sound / np.abs(sound).max() * rng.uniform(0.25, 1.0))
# People at a distance lose their high notes: a gentle low-pass, done in a circle for the same reason.
spectrum = np.fft.rfft(mix)
freq = np.fft.rfftfreq(length, 1 / RATE)
mix = np.fft.irfft(spectrum / np.sqrt(1 + (freq / 1800) ** 4), length)
mix = mix / np.abs(mix).max() * 0.9
# A little more than one turn, because an MP3 adds silence at its ends. The page loops the middle.
out = pathlib.Path(__file__).parent.parent / "public" / "crowd.mp3"
sf.write(out, np.concatenate([mix, mix[: int(EXTRA * RATE)]]), RATE, format="MP3")
print(out, out.stat().st_size, "bytes")
