#!/usr/bin/env python3
"""Render the original Melodock live packs and their catalog. Requires FFmpeg."""

from array import array
from dataclasses import dataclass
from functools import lru_cache
import json
import math
from pathlib import Path
from random import Random
import subprocess
import sys
import wave

ROOT = Path(__file__).resolve().parents[1]
RATE = 32_000
TAU = 2 * math.pi
ROLES = ("drums", "bass", "harmony", "melody", "percussion", "texture", "fill")
CATEGORIES = ("Drums", "Bass", "Keys", "Melody", "Percussion", "Texture", "Fill")
PEAKS = (.49, .185, .18, .102, .095, .062, .25)


@dataclass(frozen=True)
class Pack:
    slug: str
    name: str
    style: str
    bpm: int
    key: str
    roots: tuple
    chords: tuple
    kick: tuple
    second_kick: tuple
    backbeat: tuple
    bass: tuple
    swing: float
    harmony: str
    lead: str
    names: tuple
    description: str


PACKS = (
    Pack("night-signal", "Night Signal", "Downtempo", 108, "D minor",
         (38, 34, 41, 36), ((53, 57, 60, 64), (53, 57, 62, 65),
                             (52, 55, 57, 60), (52, 55, 57, 62)),
         (0, 1.72, 2.54), (0, 1.52, 2.73, 3.72), (1, 3),
         ((.07, .58, 0), (.84, .23, 12), (1.55, .36, 0), (2.08, .41, 7), (2.86, .67, 0)),
         .032, "electric", "bell",
         ("Pocket groove", "Low current", "Violet chords", "Afterglow", "Signal shakers",
          "Distant hiss", "Pocket turnaround"),
         "A loping beat, rounded low end and FM keys with a sparse chime answer."),
    Pack("pulse-grid", "Pulse Grid", "House", 124, "C minor",
         (36, 32, 39, 34), ((51, 55, 58, 62), (48, 51, 55, 58),
                             (50, 55, 58, 63), (48, 50, 53, 60)),
         (0, 1, 2, 3), (0, 1, 2, 3), (1, 3),
         ((.46, .42, 0), (1.46, .40, 0), (2.44, .38, 12), (3.44, .42, 0)),
         .008, "organ", "pluck",
         ("Floor driver", "Offbeat pulse", "Junction stabs", "Glass reply", "Lift hats",
          "Filter air", "Club turnaround"),
         "Four-on-the-floor kick and offbeat bass with compact organ stabs."),
    Pack("dusk-tape", "Dusk Tape", "Lo-fi hip-hop", 86, "A minor",
         (33, 29, 36, 31), ((55, 59, 60, 64), (53, 57, 60, 64),
                             (55, 59, 62, 64), (53, 57, 59, 62)),
         (0, .77, 2.55), (0, 1.64, 2.59, 3.72), (1, 3),
         ((.06, .95, 0), (1.5, .41, 7), (2.54, .72, 0), (3.62, .25, 12)),
         .075, "concert-upright", "bell",
         ("Brushed break", "Soft pocket", "Amber keys", "Window bells", "Loose shaker",
          "Tape room", "Brush pickup"),
         "Soft upright, brushed drums and deliberate space between bell phrases."),
    Pack("low-orbit", "Low Orbit", "Trap", 142, "F minor",
         (29, 25, 32, 27), ((53, 56, 60, 67), (53, 56, 60, 68),
                             (51, 55, 60, 68), (53, 55, 58, 63)),
         (0, .74, 2.56, 3.47), (0, 1.40, 2.76), (2,),
         ((.03, .61, 0), (.76, 1.64, 0), (2.57, .64, 0), (3.47, .43, 12)),
         .012, "electric", "pluck",
         ("Half-time kit", "Orbit 808", "Shadow chords", "Air pluck", "Triplet hats",
          "Hollow air", "Triplet pickup"),
         "Long 808 notes, a half-time snare and short plucks over dark voiced chords."),
    Pack("voltage-bloom", "Voltage Bloom", "Dubstep", 140, "E minor",
         (28, 24, 31, 26), ((52, 55, 59, 66), (52, 55, 59, 64),
                             (50, 54, 59, 67), (52, 54, 57, 62)),
         (0, 1.5, 2.74), (0, 1.72, 3.25), (2,),
         ((.08, 1.34, 0), (1.57, .34, 12), (2.58, .56, 0), (3.31, .61, 7)),
         .017, "pad", "pulse",
         ("Break impact", "Modulated sub", "Glass pad", "Circuit answer", "Stepped hats",
          "Voltage swell", "Break fill"),
         "Half-time drums, modulated bass and a high answer with a restrained swell."),
    Pack("blue-hour", "Blue Hour", "Soul / R&B", 94, "E♭ major",
         (39, 36, 32, 34), ((53, 55, 58, 62), (51, 55, 58, 62),
                             (55, 58, 60, 63), (53, 56, 60, 63)),
         (0, 1.68, 2.52), (0, .66, 2.25, 3.65), (1, 3),
         ((.03, .81, 0), (1.08, .35, 7), (1.72, .43, 0), (2.55, .68, 0), (3.52, .29, 12)),
         .057, "concert-upright", "electric",
         ("Late backbeat", "Round bass", "Ninth voicings", "Tine answers", "Pocket tambourine",
          "Room breath", "Rim pickup"),
         "Upright ninth chords and a round bass line with late backbeats and tines."),
    Pack("glass-avenue", "Glass Avenue", "Pop", 112, "G major",
         (31, 38, 40, 36), ((55, 59, 62, 69), (54, 57, 62, 69),
                             (55, 59, 64, 67), (55, 60, 64, 67)),
         (0, .98, 2.03, 2.86), (0, 1.51, 2.06, 3.48), (1, 3),
         ((.03, .82, 0), (1.01, .65, 0), (2.02, .79, 0), (3.08, .75, 12)),
         .012, "pad", "pluck",
         ("Clap drive", "Octave bass", "Wide chords", "Avenue hook", "Bright tops",
          "Air wash", "Clap pickup"),
         "Bright synth pop with a steady bass, open chords and a compact hook."),
    Pack("cedar-room", "Cedar Room", "Indie folk", 92, "G major",
         (31, 36, 40, 38), ((55, 59, 62, 67), (55, 60, 64, 67),
                             (55, 59, 64, 69), (54, 57, 62, 69)),
         (0, 2.13), (0, 2.48, 3.58), (1.02, 3.05),
         ((.04, 1.51, 0), (1.76, .38, 7), (2.28, 1.29, 0)),
         .038, "classical-nylon", "concert-upright",
         ("Soft footboard", "Pizzicato roots", "Cedar picking", "Upright replies", "Brush taps",
          "Open room", "Wood pickup"),
         "Sampled nylon, pizzicato bass and upright replies with restrained percussion."),
)


class Stem:
    def __init__(self, beat, bars, stereo):
        self.beat = beat
        self.frames = round(bars * 4 * beat * RATE)
        self.channels = [array("f", [0]) * self.frames for _ in range(2 if stereo else 1)]

    def mix(self, tick, samples, volume=1., pan=0.):
        start = round(tick * self.beat * RATE) % self.frames
        for channel, side in enumerate(self.channels):
            gain = volume * (1 if len(self.channels) == 1 else math.sqrt((1 + (-1 + 2 * channel) * pan) / 2))
            frame = start
            for sample in samples:
                side[frame] += sample * gain
                frame += 1
                if frame == self.frames:
                    frame = 0

    def level(self, peak):
        scale = peak / max(max(map(abs, side)) for side in self.channels)
        self.channels = [array("f", (sample * scale for sample in side)) for side in self.channels]

    def write(self, path, scale):
        path.parent.mkdir(parents=True, exist_ok=True)
        pcm = array("h", (round(sample * scale * 32767) for frame in zip(*self.channels) for sample in frame))
        if sys.byteorder != "little":
            pcm.byteswap()
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(RATE),
                        "-ac", str(len(self.channels)), "-i", "-", "-c:a", "flac",
                        "-compression_level", "8", str(path)], input=pcm.tobytes(), check=True)


def env(t, length, attack=.008, release=.06):
    return min(1, t / attack, max(0, length - t) / release)


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def times(length):
    return (sample / RATE for sample in range(round(length * RATE)))


@lru_cache
def bank(name):
    zones = json.loads((ROOT / "src/project/sample-zones.json").read_text())[name]
    with wave.open(str(ROOT / f"public/instruments/{name}.wav"), "rb") as audio:
        pcm = array("h", audio.readframes(audio.getnframes()))
        if sys.byteorder != "little":
            pcm.byteswap()
        return pcm, audio.getframerate(), zones


def sampled(name, note, length):
    pcm, rate, zones = bank(name)
    zone = min(zones, key=lambda item: (abs(item["pitch"] - note), -item["layer"]))
    start = round(zone["start"] * rate)
    speed = 2 ** ((note - zone["pitch"]) / 12)
    size = min(length, zone["duration"] / speed - 2 / rate)
    samples = []
    for t in times(size):
        index = start + t * rate * speed
        i = int(index)
        value = pcm[i] + (pcm[i + 1] - pcm[i]) * (index - i)
        samples.append(value / 32768 * env(t, size, .004, .075))
    return samples


@lru_cache(maxsize=192)
def note_voice(kind, note, length):
    if kind in ("concert-upright", "classical-nylon", "pizzicato-bass"):
        return sampled(kind, note, length)
    angular = TAU * hz(note)
    result = []
    for t in times(length):
        phase = angular * t
        if kind == "pad":
            value = (.58 * math.sin(phase) + .20 * math.sin(phase * 1.003)
                     + .12 * math.sin(2.004 * phase)) * env(t, length, .081, .19)
        elif kind == "organ":
            value = (math.sin(phase) + .25 * math.sin(2 * phase)
                     + .17 * math.sin(3 * phase)) * env(t, length, .011, .04)
        elif kind == "808":
            value = math.tanh(1.45 * math.sin(phase + 4 * (1 - math.exp(-35 * t))))
            value *= env(t, length, .004, .036) * math.exp(-1.6 * t)
        elif kind == "wobble":
            drive = .25 + .35 * (1 + math.sin(TAU * 4.7 * t))
            value = (math.sin(phase) + drive * (.40 * math.sin(3 * phase) + .17 * math.sin(5 * phase)))
            value *= env(t, length, .012, .04)
        elif kind == "bass":
            value = math.tanh(math.sin(phase) + .26 * math.sin(2 * phase)
                              + .18 * math.sin(3 * phase) * math.exp(-7 * t))
            value *= env(t, length, .01, .054) * math.exp(-1.7 * t)
        else:
            decay = {"electric": 2.0, "bell": 5.4, "pluck": 7.0, "pulse": 3.7}[kind]
            strike = {"electric": 1.3, "bell": .67, "pluck": .45, "pulse": 1.07}[kind]
            partial = strike * math.exp(-10 * t) * math.sin(phase * (3 if kind == "bell" else 2))
            value = (.88 * math.sin(phase + partial) + .12 * math.sin(2.004 * phase))
            value *= env(t, length, .011, .09) * math.exp(-decay * t)
        result.append(value)
    return result


def kick(frequency, length):
    return [
        (math.tanh(1.28 * math.sin(TAU * (frequency * t + 2.7 * (1 - math.exp(-42 * t)))))
         * math.exp(-13 * t) + .13 * math.sin(TAU * 1280 * t) * math.exp(-155 * t))
        * env(t, length, .0017, .025) for t in times(length)
    ]


def noise_hit(seed, length, shell, bright):
    rng = Random(seed)
    low = 0.
    samples = []
    for t in times(length):
        white = rng.uniform(-1, 1)
        low += (.37 if bright else .19) * (white - low)
        wire = (white - low) * math.exp(-4.4 * t / length)
        tone = .29 * math.sin(TAU * shell * t) * math.exp(-31 * t) if shell else 0
        samples.append((wire + tone) * env(t, length, .0025, .018))
    return samples


def atmosphere(stem, seed):
    rng = Random(seed)
    left = right = previous_left = previous_right = 0.
    for index in range(stem.frames):
        left += .045 * (rng.uniform(-1, 1) - left)
        right += .051 * (rng.uniform(-1, 1) - right)
        phase = TAU * index / stem.frames
        movement = (.46 + .31 * math.sin(phase * 2 - .7) + .18 * math.cos(phase * 4))
        edge = min(1, index / 410, (stem.frames - 1 - index) / 410)
        stem.channels[0][index] = edge * movement * (left + .39 * right - .55 * previous_left)
        stem.channels[1][index] = edge * movement * (right + .39 * left - .55 * previous_right)
        previous_left, previous_right = left, right


def verify_harmony(pack):
    tonic = ("C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B").index(pack.key.split()[0])
    intervals = (0, 2, 3, 5, 7, 8, 10) if pack.key.endswith("minor") else (0, 2, 4, 5, 7, 9, 11)
    scale = {(tonic + interval) % 12 for interval in intervals}
    for root, chord in zip(pack.roots, pack.chords):
        notes = (*chord, *(root + interval for _, _, interval in pack.bass))
        # Some progressions have a degree whose fifth is diminished in the declared scale.
        assert all(note % 12 in scale for note in notes), (pack.name, root, notes)
        assert root % 12 in scale
    assert pack.roots[0] % 12 == tonic


def render(pack, number):
    verify_harmony(pack)
    beat = 60 / pack.bpm
    drums, bass, keys, melody, percussion, texture, fill = stems = [
        Stem(beat, 1 if role == "fill" else 4, role in ("harmony", "melody", "percussion", "texture"))
        for role in ROLES
    ]
    seed = 7100 + 281 * number
    deep = pack.slug in ("low-orbit", "voltage-bloom")
    organic = pack.slug in ("dusk-tape", "blue-hour", "cedar-room")
    kick_hit = kick((47, 51, 48, 43, 47, 51, 49, 61)[number], .21 if organic else .26)
    snare_length = .14 if organic else .19
    bass_voice = {"low-orbit": "808", "voltage-bloom": "wobble", "cedar-room": "pizzicato-bass"}.get(pack.slug, "bass")
    for bar, (root, chord) in enumerate(zip(pack.roots, pack.chords)):
        at = bar * 4
        for index, tick in enumerate(pack.second_kick if bar % 2 else pack.kick):
            drums.mix(at + tick, kick_hit, .92 if index == 0 else .77)
        for tick in pack.backbeat:
            drums.mix(at + tick + (.016 if organic else .005),
                      noise_hit(seed + bar * 11 + int(tick), snare_length, 174 + number * 15, not organic),
                      .63 if deep else .48)
        for tick, length, interval in pack.bass:
            bass.mix(at + tick, note_voice(bass_voice, root + interval, length * beat),
                     1 if interval == 0 else .79)

        if pack.harmony == "classical-nylon":
            for step, pitch_index in enumerate((0, 2, 3, 1, 0, 2, 1, 3)):
                keys.mix(at + step / 2 + .035 * (step % 2),
                         note_voice(pack.harmony, chord[pitch_index], .72 * beat),
                         .86 if step in (0, 4) else .68, (-.31, .34)[step % 2])
        else:
            rhythm = ((.22, .37), (1.71, .55), (3.18, .48)) if pack.harmony == "organ" else (
                ((.04, 2.0), (2.58, 1.18)) if organic else
                ((.04, 3.36),) if pack.harmony == "pad" else ((.08, 1.24), (2.3, 1.23))
            )
            for index, (tick, length) in enumerate(rhythm):
                for voice, note in enumerate(chord):
                    keys.mix(at + tick + voice * (.016 if organic else .008),
                             note_voice(pack.harmony, note, length * beat),
                             (1 - .16 * index) * (.92 if voice < 2 else .83), (-.38, .25, -.15, .36)[voice])

        contour = ((2, 3), (1, 2), (3, 2), (1, 0))[bar]
        replies = ((1.44, .57), (3.22, .53)) if organic else ((.78, .45), (2.64, .52), (3.4, .4))
        for index, ((tick, length), voice) in enumerate(zip(replies, (*contour, contour[0]))):
            pitch = chord[voice] + (12 if chord[voice] < 64 else 0)
            sound = note_voice(pack.lead, pitch, length * beat + .12)
            melody.mix(at + tick, sound, (1, .74, .58)[index], (-.18, .22, -.09)[index])
            melody.mix(at + tick + .74, sound, .18, (.29, -.27, .35)[index])

        for step in range(8):
            if pack.slug == "cedar-room" and step in (0, 3, 4):
                continue
            tick = step * .5 + (step % 2) * pack.swing
            length = (.065, .111)[step % 2] if not organic else (.053, .079)[step % 2]
            percussion.mix(at + tick, noise_hit(seed + 120 + bar * 19 + step, length, 0, not organic),
                           (.43, .94, .64, .77)[step % 4], (-.48, .48)[(step + bar) % 2])
        if deep and bar % 2:
            for index in range(3):
                percussion.mix(at + 3.5 + index / 6, noise_hit(seed + 430 + index, .042, 0, True),
                               .67 - index * .12, .18)

    atmosphere(texture, seed + 900)
    if deep:
        ticks = (1.5, 2., 2.66, 3., 3.40, 3.68, 3.83)
    elif pack.slug == "pulse-grid":
        ticks = (0., 1., 2., 2.5, 3., 3.27, 3.56, 3.78)
    else:
        ticks = (1.04, 2.42, 2.78, 3.07, 3.58, 3.79)
    for index, tick in enumerate(ticks):
        hit = kick_hit if tick == 0 else noise_hit(seed + 980 + index, .10, 203 + number * 14, not organic)
        fill.mix(tick, hit, .6 if index < len(ticks) - 2 else .83)
    for stem, peak in zip(stems, PEAKS):
        stem.level(peak)
        rms = math.sqrt(sum(sample ** 2 for sample in stem.channels[0]) / stem.frames)
        assert rms > .003, (pack.name, rms)

    mix_peak = max(
        max(abs(sum(frame)) for frame in zip(*(stem.channels[min(channel, len(stem.channels) - 1)] for stem in stems[:-1])))
        for channel in (0, 1)
    )
    scale = min(1., .69 / mix_peak)
    loops = []
    for role, category, title, stem in zip(ROLES, CATEGORIES, pack.names, stems):
        relative = f"loops/v2/{pack.slug}/{role}.flac"
        stem.write(ROOT / "public" / relative, scale)
        loops.append({"name": title, "category": "Guitar" if role == "harmony" and pack.harmony == "classical-nylon" else category,
                      "file": relative, "tonal": role in ("bass", "harmony", "melody"),
                      **({"bars": 1} if role == "fill" else {})})
    print(f"{pack.name}: {20 * math.log10(mix_peak * scale):.1f} dBFS peak (six stems)", flush=True)
    return {"id": pack.slug, "name": pack.name, "bpm": pack.bpm, "key": pack.key, "bars": 4,
            "style": pack.style, "description": pack.description, "loops": loops}


if __name__ == "__main__":
    catalog = [render(pack, index) for index, pack in enumerate(PACKS)]
    (ROOT / "src/project/loop-catalog.json").write_text(
        json.dumps(catalog, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
