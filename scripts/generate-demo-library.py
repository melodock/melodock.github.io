#!/usr/bin/env python3
"""Generate the original four-bar audio beds for three Melodock demo projects."""

from array import array
from math import ceil, exp, pi, sin
from pathlib import Path
from random import Random
import sys
import wave

RATE = 22_050
TAU = 2 * pi
OUT = Path(__file__).resolve().parents[1] / "public" / "demo" / "library"


def syllables(beat, time, noise, state):
    bar = int(beat / 4)
    within = beat % 4
    notes = ((72, 68), (68, 72), (75, 72), (70, 68))
    voice = 0
    echo = 0
    for index, onset in enumerate((1.23, 3.24)):
        age = within - onset
        if 0 <= age < 0.37:
            envelope = sin(pi * age / 0.37) ** 1.8
            frequency = 440 * 2 ** ((notes[bar][index] - 69) / 12)
            phase = TAU * (frequency * time + 0.25 * sin(TAU * 6 * time))
            formant = sin(phase + 0.83 * sin(2 * phase)) + 0.31 * sin(3 * phase)
            voice += envelope * (0.19 * formant + 0.014 * noise)
        if 0.15 <= age < 0.45:
            echo += 0.015 * sin(pi * (age - 0.15) / 0.30) * sin(TAU * 658 * time)
    return voice - echo * 0.25, voice * 0.82 + echo


def room_grain(beat, time, noise, state):
    state[0] += 0.029 * (noise - state[0])
    state[1] += 0.19 * (noise - state[1])
    age = (beat - 3.32) % 4
    brush = 0.12 * state[1] * sin(pi * age / 0.59) ** 2 if age < 0.59 else 0
    grain = (0.09 + 0.024 * sin(TAU * beat / 8)) * state[0]
    return grain + brush, 0.76 * grain - 0.45 * brush


def air_and_wood(beat, time, noise, state):
    state[0] += 0.012 * (noise - state[0])
    state[1] += 0.078 * (noise - state[1])
    breath = (0.64 + 0.36 * sin(TAU * beat / 9)) * (0.13 * state[0] + 0.037 * state[1])
    age = ((beat - 2.93) % 8) * 60 / 96
    creak = 0
    if age < 0.24:
        creak = 0.034 * sin(TAU * (222 * age + 3 * (1 - exp(-24 * age)))) * exp(-19 * age)
        creak *= min(1, age * 240, (0.24 - age) * 70)
    return breath + creak, breath * 0.78 - 0.5 * creak


def write(name, bpm, sound):
    frames = ceil(RATE * 16 * 60 / bpm)
    rng = Random(bpm)
    state = [0, 0]
    pcm = array("h")
    for i in range(frames):
        time = i / RATE
        edge = min(1, i / 180, (frames - 1 - i) / 180)
        pcm.extend(round(32767 * edge * value) for value in
                   sound(time * bpm / 60, time, rng.uniform(-1, 1), state))
    pcm.extend((0, 0, 0, 0))
    if sys.byteorder != "little":
        pcm.byteswap()
    OUT.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT / f"{name}.wav"), "wb") as file:
        file.setparams((2, 2, RATE, frames + 2, "NONE", "not compressed"))
        file.writeframes(pcm.tobytes())


if __name__ == "__main__":
    write("neon-relay", 132, syllables)
    write("amber-hours", 88, room_grain)
    write("over-the-pines", 96, air_and_wood)
