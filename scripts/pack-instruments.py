"""Rebuild the factory sample banks from pinned CC0 recordings (Python 3, curl, ffmpeg)."""

from array import array
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import re
import shutil
import subprocess
import sys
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


def main():
    target = ROOT / "public/instruments"
    target.mkdir(parents=True, exist_ok=True)
    index = {}
    license_text = None
    with TemporaryDirectory() as out, ThreadPoolExecutor(max_workers=8) as pool:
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
                for layer in layers:
                    candidates = [
                        filename for key, filename in regions
                        if int(key) == pitch and "_" + layer + "_" in filename
                    ]
                    if not candidates:
                        raise RuntimeError(f"Missing {instrument} pitch {pitch}, {layer}")
                    zones.append((pitch, candidates[0]))
            files = list(pool.map(decode, ((base + "/ogg/" + name, limit) for _, name in zones)))
            peak = max(abs(sample) for pcm in files for sample in pcm)
            gain = 27000 / peak
            cursor = 0
            positions = []
            with wave.open(str(Path(out, ident + ".wav")), "wb") as bank:
                bank.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
                for number, ((pitch, source), pcm) in enumerate(zip(zones, files, strict=True)):
                    output = array("h", (round(sample * gain) for sample in pcm))
                    if sys.byteorder != "little":
                        output.byteswap()
                    bank.writeframes(output.tobytes())
                    positions.append({
                        "pitch": pitch, "layer": number % len(layers),
                        "start": cursor / RATE, "duration": len(pcm) / RATE, "source": source,
                    })
                    cursor += len(pcm)
            index[ident] = positions
        for path in Path(out).iterdir():
            shutil.copyfile(path, target / path.name)
    (target / "CC0.txt").write_bytes(license_text)
    (ROOT / "src/project/sample-zones.json").write_text(json.dumps(index, indent=2) + "\n")


if __name__ == "__main__":
    main()
