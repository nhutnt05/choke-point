# /// script
# requires-python = ">=3.10,<3.13"
# dependencies = ["kokoro-onnx==0.4.9", "soundfile>=0.13", "numpy"]
# ///
"""Records every sentence the loudspeaker can say, with the open Kokoro voice (Apache 2.0).

Usage: uv run scripts/voice.py kokoro-v1.0.onnx voices-v1.0.bin [voice]
Both files come from github.com/thewh1teagle/kokoro-onnx, release model-files-v1.0.
"""
import pathlib
import re
import sys

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

OUT = pathlib.Path(__file__).parent.parent / "public" / "voice"
GATES = ["main", "south", "east"]
SIDES = ["West side", "Middle", "East side"]
LINES = ["Everyone, leave now.", "Queue in the lane, please turn back."]
for side in SIDES:
    LINES += [f"{side}, leave now.", f"{side}, please wait where you are."]
    LINES += [f"{side}, {verb} the {gate} gate." for verb in ("leave by", "use") for gate in GATES]

kokoro = Kokoro(sys.argv[1], sys.argv[2])
voice = sys.argv[3] if len(sys.argv) > 3 else "bf_emma"
OUT.mkdir(parents=True, exist_ok=True)
for line in LINES:
    # A live order has two seconds of loudspeaker, so longer sentences are said a little faster.
    for speed in (1.0, 1.1, 1.2, 1.3, 1.4):
        sound, rate = kokoro.create(line, voice=voice, speed=speed, lang="en-gb")
        loud = np.flatnonzero(np.abs(sound) > 0.01)
        sound = sound[max(0, loud[0] - rate // 50): loud[-1] + rate // 12]
        if len(sound) / rate <= 2.0:
            break
    sound = sound / np.abs(sound).max() * 0.9
    name = re.sub(r"[^a-z]+", "-", line.lower()).strip("-")
    sf.write(OUT / f"{name}.mp3", sound, rate, format="MP3")
    print(f"{len(sound) / rate:.2f} s  speed {speed}  {name}")
