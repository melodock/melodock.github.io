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


def swell(beat, start, end):
    return sin(pi * (beat - start) / (end - start)) ** 2 if start < beat < end else 0


def relay_sweeps(beat, time, noise, state):
    state[0] += 0.048 * (noise - state[0])
    state[1] += 0.34 * (noise - state[1])
    mist = state[1] - state[0]
    rise = swell(beat, 10.7, 15.96)
    fall = swell(beat, 0.04, 3.43)
    signal = 0.058 * sin(TAU * (349.23 * time + 0.17 * sin(TAU * 2.4 * time)))
    signal += 0.028 * sin(TAU * (523.25 * time + 0.14 * sin(TAU * 1.7 * time)))
    common = 0.18 * (rise + 0.55 * fall) * mist
    return common + 0.65 * fall * signal, common * 0.68 + 0.7 * rise * signal


def amber_tape(beat, time, noise, state):
    state[0] += 0.028 * (noise - state[0])
    state[1] += 0.24 * (noise - state[1])
    air = state[0] * (0.067 + 0.018 * sin(TAU * beat / 7))
    brush = (state[1] - state[0]) * (
        0.08 * swell(beat, 6.84, 8.04) + 0.115 * swell(beat, 14.6, 15.9)
    )
    return air + 0.68 * brush, air * 0.81 - 0.36 * brush


def pines_air(beat, time, noise, state):
    state[0] += 0.012 * (noise - state[0])
    state[1] += 0.095 * (noise - state[1])
    breeze = (0.41 + 0.4 * swell(beat, 1.8, 11.4)) * (0.12 * state[0] + 0.08 * state[1])
    drift = 0.013 * swell(beat, 4.3, 14.5)
    harmonic = drift * (sin(TAU * 293.665 * time) + 0.61 * sin(TAU * 391.995 * time))
    lean = 0.13 * sin(TAU * beat / 13)
    return (0.86 + lean) * breeze + harmonic, (0.86 - lean) * breeze + 0.67 * harmonic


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
    write("neon-relay-sweeps", 132, relay_sweeps)
    write("amber-hours-tape-room", 88, amber_tape)
    write("over-the-pines-open-air", 90, pines_air)
