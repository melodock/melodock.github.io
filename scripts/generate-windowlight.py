#!/usr/bin/env python3
"""Build the three original PCM sources used by the Windowlight arrangement."""

from array import array
from math import ceil, exp, pi, sin, tanh
from pathlib import Path
from random import Random
import sys
import wave

RATE = 22_050
BEAT = 60 / 76
FRAMES = ceil(16 * BEAT * RATE) + 2
TAU = 2 * pi
OUT = Path(__file__).resolve().parents[1] / "public" / "demo" / "windowlight"


def channel():
    return array("d", [0]) * FRAMES


def write(name, *channels):
    peak = max(max(map(abs, samples)) for samples in channels)
    if peak >= 1:
        raise ValueError(f"{name} clips at {peak}")
    pcm = array("h", (round(sample * 32767) for frame in zip(*channels) for sample in frame))
    if sys.byteorder != "little":
        pcm.byteswap()
    OUT.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT / f"{name}.wav"), "wb") as file:
        file.setparams((len(channels), 2, RATE, FRAMES, "NONE", "not compressed"))
        file.writeframes(pcm.tobytes())


def drum():
    output = channel()
    rhythms = (
        ((0.0, 1), (1.76, 0.79), (2.53, 0.78)),
        ((0.02, 0.96), (1.51, 0.74), (2.77, 0.85), (3.64, 0.59)),
        ((0.0, 1), (1.78, 0.75), (2.32, 0.68)),
        ((0.014, 0.95), (1.57, 0.76), (2.75, 0.87)),
    )
    for bar, hits in enumerate(rhythms):
        for beat, level in hits:
            onset = round((bar * 4 + beat) * BEAT * RATE)
            for frame in range(round(0.31 * RATE)):
                t = frame / RATE
                phase = TAU * (49 * t + 2.65 * (1 - exp(-36 * t)))
                attack = min(1, t * 690)
                tail = min(1, (0.31 - t) * 65)
                body = tanh(1.5 * sin(phase)) * exp(-18 * t)
                knock = 0.105 * sin(TAU * 382 * t) * exp(-77 * t)
                output[(onset + frame) % FRAMES] += 0.75 * level * attack * tail * (body + knock)
    return output


def ambience():
    channels = (channel(), channel())
    rng = Random(76)
    common, left, right, click = 0, 0, 0, 0
    for i in range(FRAMES):
        common += 0.065 * (rng.uniform(-1, 1) - common)
        left += 0.24 * (rng.uniform(-1, 1) - left)
        right += 0.24 * (rng.uniform(-1, 1) - right)
        if rng.random() < 0.0045:
            click += rng.uniform(-0.07, 0.07)
        click *= -0.67
        edge = min(1, i / 190, (FRAMES - i) / 190)
        slow = 0.8 + 0.2 * sin(TAU * i / FRAMES)
        channels[0][i] = edge * (slow * common * 0.092 + left * 0.024 + click * 0.56)
        channels[1][i] = edge * (slow * common * 0.084 + right * 0.028 + click * 0.35)
    return channels


def electric_keys():
    channels = (channel(), channel())
    chords = ([56, 60, 63, 67], [53, 56, 60, 63], [55, 60, 68, 70], [52, 58, 61, 68])
    for bar, notes in enumerate(chords):
        for beat, length, accent in [(0.006, 1.61, 1), (1.73, 0.52, 0.55), (2.58, 1.28, 0.72)]:
            duration = length * BEAT
            for voice, pitch in enumerate(notes):
                freq = 440 * 2 ** ((pitch - 69) / 12)
                onset = round((bar * 4 + beat + voice * 0.025) * BEAT * RATE)
                pan = (0.34, 0.51, 0.61, 0.47)[voice]
                for frame in range(round(duration * RATE)):
                    t = frame / RATE
                    tremolo = 0.93 + 0.07 * sin(TAU * 4.25 * t + voice)
                    wow = 0.19 * sin(TAU * 0.57 * t + bar)
                    phase = TAU * freq * t + wow
                    modulation = (0.17 + 1.3 * exp(-7 * t)) * sin(phase * 2.002)
                    value = 0.16 * accent * exp(-2.3 * t) * tremolo
                    value *= min(1, t * 130, (duration - t) / 0.135)
                    value *= 0.73 * sin(phase + modulation) + 0.27 * sin(phase * 0.9975)
                    i = (onset + frame) % FRAMES
                    channels[0][i] += (1 - pan) * value
                    channels[1][i] += pan * value
                    channels[0][(i + 1113) % FRAMES] += pan * value * 0.13
                    channels[1][(i + 1561) % FRAMES] += (1 - pan) * value * 0.14
    return channels


if __name__ == "__main__":
    write("kick", drum())
    write("room", *ambience())
    write("chords", *electric_keys())
