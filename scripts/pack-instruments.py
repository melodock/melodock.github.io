"""Rebuild factory sample banks from pinned CC0 recordings (Python 3, curl, ffmpeg)."""

import argparse
from array import array
from concurrent.futures import ThreadPoolExecutor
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
    url, limit = job
    raw = subprocess.check_output(
        ["ffmpeg", "-v", "error", "-i", "pipe:0", "-ac", "1", "-ar", str(RATE),
         "-f", "s16le", "pipe:1"],
        input=fetch(url),
    )
    pcm = array("h")
    pcm.frombytes(raw)
    if sys.byteorder != "little":
        pcm.byteswap()
    first = next((i for i, sample in enumerate(pcm) if abs(sample) > 120), 0)
    pcm = pcm[max(0, first - RATE // 250):][:round(limit * RATE)]
    if not pcm:
        raise RuntimeError(f"Empty audio in {url}")
    tail = min(len(pcm), RATE // 7)
    for i in range(tail):
        index = len(pcm) - tail + i
        pcm[index] = round(pcm[index] * (tail - i - 1) / tail)
    return pcm


def write_bank(path, zones, files):
    peak = max(abs(sample) for pcm in files for sample in pcm)
    if not peak:
        raise RuntimeError(f"Silent audio in {path}")
    gain = 27000 / peak
    cursor = 0
    positions = []
    with wave.open(str(path), "wb") as bank:
        bank.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        for (pitch, layer, source), pcm in zip(zones, files, strict=True):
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--orchestra", action="store_true", help="rebuild the eight orchestral banks")
    args = parser.parse_args()
    target = ROOT / "public/instruments"
    target.mkdir(parents=True, exist_ok=True)
    manifest = ROOT / "src/project/sample-zones.json"
    index = json.loads(manifest.read_text()) if manifest.exists() else {}
    with TemporaryDirectory() as out, ThreadPoolExecutor(max_workers=8) as pool:
        build = build_orchestra if args.orchestra else build_meta
        build(Path(out), index, pool)
        for path in Path(out).iterdir():
            shutil.copyfile(path, target / path.name)
    manifest.write_text(json.dumps(index, indent=2) + "\n")


if __name__ == "__main__":
    main()
