#!/usr/bin/env python3
"""Render the original Melodock Night Signal demo with Python's standard library."""
from array import array
import math
from pathlib import Path
from random import Random
import sys
import wave

RATE = 22_050
BPM = 108
BEAT = 60 / BPM
TAU = 2 * math.pi
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "demo"


class Stem:
    """Mono circular tape. Release tails wrap so the last bar joins the first."""

    def __init__(self, beat=BEAT, bars=4):
        self.beat = beat
        self.frames = round(bars * 4 * beat * RATE)
        self.samples = array("d", [0]) * self.frames

    def mix(self, beat, samples, gain=1.0):
        frame = round(beat * self.beat * RATE) % self.frames
        for sample in samples:
            self.samples[frame] += gain * sample
            frame = (frame + 1) % self.frames

    def write(self, file):
        peak = max(map(abs, self.samples))
        if peak >= 1:
            raise ValueError(f"{file} clips at {peak:.3f}")
        data = array("h", (round(s * 32767) for s in self.samples))
        if sys.byteorder != "little":
            data.byteswap()
        file.parent.mkdir(parents=True, exist_ok=True)
        with wave.open(str(file), "wb") as wav:
            wav.setparams((1, 2, RATE, self.frames, "NONE", "not compressed"))
            wav.writeframes(data.tobytes())


def times(duration):
    return (n / RATE for n in range(round(duration * RATE)))


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def edge(t, duration, attack, release):
    return min(1, t / attack) * max(0, min(1, (duration - t) / release))


def kick():
    duration = 0.36
    for t in times(duration):
        # The integrated pitch envelope settles on F1.
        phase = TAU * (43.65 * t + 3.35 * (1 - math.exp(-t * 33)))
        body = math.tanh(1.6 * math.sin(phase)) * math.exp(-t * 14)
        beater = 0.1 * math.sin(TAU * 1180 * t) * math.exp(-t * 190)
        yield edge(t, duration, 0.0014, 0.018) * (body + beater)


def snare(seed):
    rng = Random(seed)
    slow = 0.0
    duration = 0.22
    for t in times(duration):
        noise = rng.uniform(-1, 1)
        slow += 0.21 * (noise - slow)
        # Three close impulses give the backbeat a clapped attack.
        burst = sum(math.exp(-110 * (t - delay)) for delay in (0, 0.011, 0.022) if t >= delay)
        shell = math.sin(TAU * (174 * t + 0.4 * (1 - math.exp(-32 * t))))
        body = 0.51 * shell * math.exp(-32 * t)
        wire = (noise - slow) * (0.45 * burst + 0.45 * math.exp(-22 * t))
        yield edge(t, duration, 0.001, 0.012) * (body + wire)


def hat(seed, duration):
    rng = Random(seed)
    previous = 0.0
    for t in times(duration):
        noise = rng.uniform(-1, 1)
        high = 0.48 * (noise - previous)
        previous = noise
        metal = math.sin(TAU * 2951 * t) * math.sin(TAU * 4313 * t)
        yield edge(t, duration, 0.0015, 0.009) * (high + 0.16 * metal) * math.exp(-4.8 * t / duration)


def drums():
    stem = Stem()
    thump = list(kick())
    for bar, kicks in enumerate(((0, 1.75, 2.5), (0, 1.5, 2.75, 3.75),
                                 (0, 1.75, 2.5), (0, 1.5, 2.75))):
        start = bar * 4
        for idx, beat in enumerate(kicks):
            stem.mix(start + beat, thump, 0.46 if idx == 0 else 0.37)
        for beat in (1.012, 3.014):
            stem.mix(start + beat, snare(700 + round((start + beat) * 8)), 0.23)
        if bar % 2 == 1:
            stem.mix(start + 2.79, snare(900 + bar), 0.075)
        for step, volume in enumerate((0.05, 0.095, 0.046, 0.12, 0.052, 0.09, 0.042, 0.1)):
            duration = 0.16 if step == 3 else 0.065
            stem.mix(start + step * 0.5 + (step % 2) * 0.012,
                     hat(300 + bar * 8 + step, duration), volume)
        stem.mix(start + 3.785, hat(400 + bar, 0.048), 0.058)
    return stem


def bass_voice(note, beats, beat=BEAT, bright=False):
    duration = beats * beat
    freq = hz(note)
    for t in times(duration):
        phase = TAU * freq * t
        pluck = math.exp(-13 * t)
        body = math.sin(phase) + 0.31 * math.sin(2 * phase)
        buzz = pluck * (0.32 * math.sin(3 * phase) + 0.19 * math.sin(5 * phase))
        if bright:
            buzz += 0.23 * math.sin(5 * phase) + 0.13 * math.sin(7 * phase)
        yield edge(t, duration, 0.008, 0.045) * (0.68 + 0.32 * pluck) * math.tanh(body + buzz)


def bass():
    stem = Stem()
    for bar, root in enumerate((38, 34, 41, 36)):
        pattern = ((0, 0, 0.68), (0.78, 12, 0.2), (1.52, 0, 0.37),
                   (2.02, 7, 0.44), (2.77, 0, 0.58), (3.52, 12 if bar % 2 else 7, 0.29))
        for pos, interval, length in pattern:
            stem.mix(bar * 4 + pos, bass_voice(root + interval, length), 0.235)
    return stem


def electric_key(note, length, beat=BEAT):
    freq = hz(note)
    duration = length * beat
    for t in times(duration):
        phase = TAU * freq * t
        tine = math.sin(phase * 2.002) * (0.23 + 1.4 * math.exp(-t * 7))
        bell = math.sin(phase + tine)
        reed = math.sin(phase * 1.0027 + 0.19 * math.sin(phase * 3))
        yield edge(t, duration, 0.014, 0.2) * math.exp(-1.22 * t) * (0.72 * bell + 0.28 * reed)


def keys():
    stem = Stem()
    chords = ((53, 57, 60, 64), (53, 57, 62, 65),
              (52, 55, 57, 60), (52, 55, 57, 62))
    for bar, chord in enumerate(chords):
        for beat, length, accent in ((0.04, 1.63, 1), (1.78, 0.68, 0.63), (2.54, 1.35, 0.81)):
            for voice, note in enumerate(chord):
                onset = bar * 4 + beat + voice * 0.012
                samples = list(electric_key(note, length))
                stem.mix(onset, samples, 0.048 * accent)
                stem.mix(onset + 0.75, samples, 0.009 * accent)
    return stem


def glint(note):
    freq = hz(note)
    duration = 0.84
    for t in times(duration):
        phase = TAU * freq * t
        partial = 0.24 * math.sin(phase * 3.005) * math.exp(-t * 8)
        yield edge(t, duration, 0.019, 0.12) * math.exp(-5.5 * t) * (math.sin(phase) + partial)


def texture():
    stem = Stem()
    for bar, pitches in enumerate(((76, 81, 77), (77, 81, 74), (76, 79, 81), (74, 79, 76))):
        for beat, pitch in zip((0.52, 2.27, 3.52), pitches):
            chime = list(glint(pitch))
            for delay, gain in ((0, 0.056), (0.75, 0.022), (1.5, 0.009)):
                stem.mix(bar * 4 + beat + delay, chime, gain)
    return stem


if __name__ == "__main__":
    preview = Stem()
    for render in (drums, bass, keys, texture):
        stem = render()
        stem.write(OUT / f"{render.__name__}.wav")
        preview.mix(0, stem.samples)
    preview.write(OUT / "preview.wav")
