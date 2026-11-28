"""Rebuild factory sample banks from pinned CC0 recordings (Python 3, curl, ffmpeg)."""

import argparse
from array import array
from concurrent.futures import ThreadPoolExecutor
import hashlib
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import re
import shutil
import subprocess
import sys
from urllib.parse import quote
import wave

UPSTREAM = "https://raw.githubusercontent.com/facebookincubator/Meta-open-sound"
REVISION = "514c926efecdb3c7812bf00eedf8e5c8d61dd681"
RATE = 32000
ROOT = Path(__file__).resolve().parents[1]
BANKS = {
    "concert-upright": ("piano", range(21, 109, 6), ("Vel02", "Vel04"), 4.0),
    "classical-nylon": ("nylon-guitar", range(40, 84, 5), ("Vel02Pick", "Vel03Pick"), 3.0),
    "acoustic-steel": ("steel-guitar", range(40, 85, 5), ("Vel01", "Vel03"), 3.2),
}
ORCHESTRA = "https://raw.githubusercontent.com/sgossner/VSCO-2-CE"
ORCHESTRA_REVISION = "440300901dfe9275fd84e0b7763af1f8443ae62e"
ORCHESTRA_MAPS = "28092772094b2d9f1148d84cea97f4545b8c687d"  # Release 1.1.0
VCSL = "https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e"
RUSTY = "https://raw.githubusercontent.com/sfzinstruments/karoryfer.big-rusty-drums/f07ce00df34a46b6b08375be56fe116cf15782bc"
FREEPATS = "https://github.com/freepats"
FREEPATS_BANKS = {
    "finger-electric-bass": (
        "electric-bass-YR", "2019-09-30", "FingerBassYR-SFZ+FLAC-20190930.7z",
        "36f87ec9eb086ef25050312522aacf71213c582f46989e0c5a12681304596587", 3.2,
    ),
    "picked-electric-bass": (
        "electric-bass-YR", "2019-09-30", "PickedBassYR-SFZ+FLAC-20190930.7z",
        "aa7650fc206a7ed83ecafa36a24572e1f4ea041938182b981bf111b99e1b8e85", 2.6,
    ),
    "clean-electric-guitar": (
        "electric-guitar-FSBS-jazz", "2026-08-07", "EGuitarFSBS-jazz-bridge-small-SFZ+FLAC-20260807.7z",
        "750dd41e4273a2717c0260c5b795c912611175dd61aa3b57fb7c5e2d10d8de75", 3.4,
    ),
}
ORCHESTRA_BANKS = {
    "solo-violin": (
        "SViolinVib", "Strings/Solo Violin/Arco Vib",
        (55, 60, 67, 72, 79, 84, 91, 96), (r"_p\.wav", r"_f\.wav"), 4.8,
    ),
    "cello-ensemble": (
        "CelloEnsSusVib", "Strings/Cello Section/susvib",
        (36, 43, 50, 57, 64, 71, 77), (r"_v1_", r"_v3_"), 4.6,
    ),
    "concert-flute": (
        "FluteSusNV", "Woodwinds/Flute/susNV",
        (60, 64, 69, 76, 81, 88, 93), (r"_v1_", r"_v[23]_"), 4.2,
    ),
    "chamber-clarinet": (
        "ClarinetSus", "Woodwinds/Clarinet/susLong",
        (50, 58, 65, 70, 77, 82, 89), (r"_v1_", r"_v3_"), 4.2,
    ),
    "studio-trumpet": (
        "TrumpetSus", "Brass/Trumpet/sus",
        (53, 60, 67, 74, 81, 84), (r"_v1_", r"_v3_"), 3.7,
    ),
    "pizzicato-bass": (
        "ContrabassPizz", "Strings/Solo Contrabass/Pizz",
        (28, 34, 40, 45, 52, 59), (r"_v1_", r"_v3_"), 2.4,
    ),
    "concert-harp": (
        "Harp", "Strings/Harp",
        (28, 35, 41, 48, 55, 62, 69, 76, 83, 89, 95, 101), (r"\.wav",), 2.7,
    ),
    "rosewood-marimba": (
        "Marimba", "Percussion/Marimba",
        (41, 48, 55, 59, 65, 72, 79, 83, 89, 96), (r"\.wav",), 1.7,
    ),
}


def fetch(url):
    return subprocess.check_output(["curl", "-fsSL", "--retry", "2", "--max-time", "40", url])


def decode(job):
    source, limit = job
    raw = subprocess.check_output(
        ["ffmpeg", "-v", "error", "-i", "pipe:0", "-ac", "1", "-ar", str(RATE),
         "-f", "s16le", "pipe:1"],
        input=source.read_bytes() if isinstance(source, Path) else fetch(source),
    )
    pcm = array("h")
    pcm.frombytes(raw)
    if sys.byteorder != "little":
        pcm.byteswap()
    first = next((i for i, sample in enumerate(pcm) if abs(sample) > 120), 0)
    pcm = pcm[max(0, first - RATE // 250):][:round(limit * RATE)]
    if not pcm:
        raise RuntimeError(f"Empty audio in {source}")
    tail = min(len(pcm), RATE // 7)
    for i in range(tail):
        index = len(pcm) - tail + i
        pcm[index] = round(pcm[index] * (tail - i - 1) / tail)
    return pcm


def write_bank(path, zones, files, pad_levels=None):
    peaks = [max(map(abs, pcm)) for pcm in files]
    if not all(peaks):
        raise RuntimeError(f"Silent audio in {path}")
    bank_gain = 27000 / max(peaks)
    pad_gains = {}
    if pad_levels:
        # One gain per pad balances the different microphone sources and preserves velocity layers.
        for (pitch, _, _), peak in zip(zones, peaks, strict=True):
            pad_gains[pitch] = max(pad_gains.get(pitch, 0), peak)
        pad_gains = {pitch: 32767 * level / pad_gains[pitch] for pitch, level in pad_levels.items()}
    cursor = 0
    positions = []
    with wave.open(str(path), "wb") as bank:
        bank.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        for (pitch, layer, source), pcm in zip(zones, files, strict=True):
            gain = pad_gains.get(pitch, bank_gain)
            output = array("h", (round(sample * gain) for sample in pcm))
            if sys.byteorder != "little":
                output.byteswap()
            bank.writeframes(output.tobytes())
            positions.append({
                "pitch": pitch, "layer": layer, "start": cursor / RATE,
                "duration": len(pcm) / RATE, "source": source,
            })
            cursor += len(pcm)
    return positions


def orchestra_regions(map_name):
    sfz = fetch(f"{ORCHESTRA}/{ORCHESTRA_MAPS}/{map_name}.sfz").decode()
    regions = []
    for zone in re.split(r"(?m)^sample=", sfz)[1:]:
        name = zone.splitlines()[0].strip()
        center = re.search(r"pitch_keycenter=(\d+)", zone)
        if center:
            regions.append((int(center[1]), name))
    return regions


def build_orchestra(out, index, pool):
    for ident, (map_name, folder, pitches, layers, limit) in ORCHESTRA_BANKS.items():
        regions = orchestra_regions(map_name)
        zones = []
        for pitch in pitches:
            for layer, pattern in enumerate(layers):
                candidates = [
                    name for key, name in regions if key == pitch and re.search(pattern, name)
                ]
                if candidates:
                    zones.append((pitch, layer, folder + "/" + candidates[0]))
                elif layer == 0:
                    raise RuntimeError(f"Missing {ident} pitch {pitch}")
        jobs = (
            (f"{ORCHESTRA}/{ORCHESTRA_REVISION}/{quote(source)}", limit)
            for _, _, source in zones
        )
        index[ident] = write_bank(out / (ident + ".wav"), zones, list(pool.map(decode, jobs)))
        print(f"Packed {ident} ({len(zones)} samples)", flush=True)
    (out / "VSCO-CC0.txt").write_bytes(fetch(f"{ORCHESTRA}/{ORCHESTRA_REVISION}/LICENSE"))


def build_meta(out, index, pool):
    license_text = None
    for ident, (instrument, pitches, layers, limit) in BANKS.items():
        base = f"{UPSTREAM}/{REVISION}/systems/instruments/meta-{instrument}"
        manifest = json.loads(fetch(base + "/manifest.json"))
        license_code = fetch(base + "/LICENSE")
        if manifest["license"] != "CC0-1.0" or (license_text and license_code != license_text):
            raise RuntimeError("Unexpected source license")
        license_text = license_code
        regions = re.findall(r"\bkey=(\d+) sample=([^\s]+)", fetch(f"{base}/meta-{instrument}.sfz").decode())
        zones = []
        for pitch in pitches:
            for layer, layer_name in enumerate(layers):
                candidates = [name for key, name in regions if int(key) == pitch and "_" + layer_name + "_" in name]
                if not candidates:
                    raise RuntimeError(f"Missing {instrument} pitch {pitch}, {layer_name}")
                zones.append((pitch, layer, candidates[0]))
        jobs = ((base + "/ogg/" + name, limit) for _, _, name in zones)
        index[ident] = write_bank(out / (ident + ".wav"), zones, list(pool.map(decode, jobs)))
    (out / "CC0.txt").write_bytes(license_text)


def build_genres(out, index, pool):
    def pack(ident, zones, jobs, pad_levels=None):
        index[ident] = write_bank(out / (ident + ".wav"), zones, list(pool.map(decode, jobs)), pad_levels)
        print(f"Packed {ident} ({len(zones)} samples)", flush=True)

    for ident, (repo, tag, filename, digest, limit) in FREEPATS_BANKS.items():
        with TemporaryDirectory() as directory:
            directory = Path(directory)
            archive = directory / filename
            content = fetch(f"{FREEPATS}/{repo}/releases/download/{tag}/{quote(filename)}")
            if hashlib.sha256(content).hexdigest() != digest:
                raise RuntimeError(f"Unexpected checksum for {filename}")
            archive.write_bytes(content)
            subprocess.run(["bsdtar", "-xf", str(archive), "-C", str(directory)], check=True)
            sfz, = directory.glob("*/*.sfz")
            zones = []
            for region in sfz.read_text().split("<region>")[1:]:
                root = re.search(r"\b(?:pitch_keycenter|key)=(\d+)", region)
                sample = re.search(r"(?m)^\s*sample=(.+)$", region)
                if root and sample:
                    zones.append((int(root[1]), 0, sample[1].strip()))
            zones.sort()
            pack(ident, zones, ((sfz.parent / source, limit) for _, _, source in zones))

    sax = "Aerophones/Reed Aerophones/Tenor Saxophone/Non-Vibrato"
    harmonica = "Aerophones/Free Aerophones/Harmonica-Hohner-Super64/Sustains"
    fm = "Electrophones/TX81Z/FM Piano"
    banks = {
        "tenor-sax": (3.1, [
            (pitch, layer, f"{sax}/BrettTenor_NV_Main_{note}_vl{velocity}_rr1.wav")
            for pitch, note in [(34, "A#1"), (40, "E2"), (46, "A#2"), (50, "D3"),
                                (56, "G#3"), (62, "D4"), (68, "G#4"), (76, "E5")]
            for layer, velocity in enumerate((2, 3))
        ]),
        "chromatic-harmonica": (2.55, [
            (pitch, layer, f"{harmonica}/{folder}/Hohner-Super64_{stem}_{note}.wav")
            for pitch, note in [(40, "E2"), (48, "C3"), (52, "E3"), (55, "G3"),
                                (60, "C4"), (64, "E4"), (67, "G4"), (72, "C5"), (79, "G5")]
            for layer, (folder, stem) in enumerate((("Normal", "Normal "), ("Accented", "Accented")))
        ]),
        "fm-stage-keys": (2.8, [
            (pitch, layer, f"{fm}/FMPiano_{note}_vl{velocity}.wav")
            for pitch, note in [(36, "C2"), (44, "G#2"), (52, "E3"), (60, "C4"),
                                (68, "G#4"), (76, "E5"), (84, "C6")]
            for layer, velocity in enumerate((1, 3))
        ]),
    }
    for ident, (limit, zones) in banks.items():
        pack(ident, zones, ((f"{VCSL}/{quote(source)}", limit) for _, _, source in zones))

    pads = [
        (36, "kick_24/kick/kick/k", (5, 12), 0.68),
        (38, "snare_14/center/top/sn_center", (3, 9), 0.68),
        (42, "hihat_14/cl/cl/ht_cl", (2, 5), 0.46),
        (45, "tom_15/center/cl/t15", (2, 6), 0.95),
        (46, "hihat_14/open/cl/ht_open", (2, 5), 1.3),
        (49, "crash_17/cr/cl/cr", (2, 5), 1.95),
        (51, "ride_22/rd/cl/rd", (3, 9), 1.65),
    ]
    drums = [
        (pitch, layer, f"Samples/{stem}_vl{velocity}_rr1.flac", RUSTY, limit)
        for pitch, stem, velocities, limit in pads
        for layer, velocity in enumerate(velocities)
    ]
    drums.extend((39, layer, f"Idiophones/Struck Idiophones/Claps/SoloClap_vl{velocity}.wav", VCSL, 0.65)
                 for layer, velocity in enumerate((2, 4)))
    drums.sort()
    pack("garage-kit", [(pitch, layer, source) for pitch, layer, source, _, _ in drums],
         ((f"{base}/{quote(source)}", limit) for _, _, source, base, limit in drums),
         {36: 0.72, 38: 0.62, 39: 0.48, 42: 0.37, 45: 0.5, 46: 0.35, 49: 0.38, 51: 0.41})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--orchestra", action="store_true", help="rebuild the eight orchestral banks")
    group.add_argument("--genres", action="store_true", help="rebuild the electric, wind and drum banks")
    args = parser.parse_args()
    target = ROOT / "public/instruments"
    target.mkdir(parents=True, exist_ok=True)
    manifest = ROOT / "src/project/sample-zones.json"
    index = json.loads(manifest.read_text()) if manifest.exists() else {}
    with TemporaryDirectory() as out, ThreadPoolExecutor(max_workers=8) as pool:
        build = build_genres if args.genres else build_orchestra if args.orchestra else build_meta
        build(Path(out), index, pool)
        for path in Path(out).iterdir():
            shutil.copyfile(path, target / path.name)
    manifest.write_text(json.dumps(index, indent=2) + "\n")


if __name__ == "__main__":
    main()
