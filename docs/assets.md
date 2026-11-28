# Original audio assets

**Night Signal** is an original four-bar electronic groove at 108 BPM in 4/4. The harmony moves through Dm9, B♭maj7, Fmaj9, and C6/9. Each mono PCM WAV has 196,000 frames at 22,050 Hz and 16 bits per sample. One file spans exactly sixteen quarter notes. The 392,044-byte files keep the initial demo small.

| File in `public/demo/` | Sound source |
| --- | --- |
| `drums.wav` | Pitch-swept kick, synthesized snare and clap, deterministic filtered-noise hats |
| `bass.wav` | Additive, softly saturated monophonic bass |
| `keys.wav` | Four-voice FM electric keys with short delay taps |
| `texture.wav` | High-register sine chimes with dotted-eighth echoes |
| `preview.wav` | One four-bar sum of the four audio stems for the public page |

All parts use oscillator synthesis or seeded noise. No recordings, third-party samples, sound fonts, or external instruments are required. Release and delay tails wrap to the start of the loop. The preview contains the four printed stems. The studio arrangement can layer editable MIDI over them.

Circuit Kit and Warehouse Kit are synthesized percussion in `src/audio/drums.ts`. The one-shot samples are generated from deterministic noise, oscillator bursts and decay envelopes under the repository license. [Drum machine](drum-machine.md)

Eighteen pitched factory sounds are original synthesis definitions in `src/project/instruments.ts` and use the repository license. The browser generates their audio locally from oscillators, filters and gain envelopes. [Instrument library](instrument-library.md)

Concert Upright, Classical Nylon and Acoustic Steel use CC0 1.0 recordings from Meta Open Sound's Piano, Nylon Guitar and Steel Guitar collections. `scripts/pack-instruments.py` fetches a pinned revision, selects two velocity layers from the upstream SFZ maps, converts the Ogg recordings to mono 32 kHz PCM, trims and fades the ends, and normalizes each bank as a unit to retain relative dynamics. `src/project/sample-zones.json` identifies each source file and its position. The CC0 text ships with the banks and in the production notices. [Meta Open Sound instruments](https://github.com/facebookincubator/Meta-open-sound/tree/514c926efecdb3c7812bf00eedf8e5c8d61dd681/systems/instruments) · [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/)

Run `python3 scripts/generate-demo.py` from the repository root to regenerate every file using the Python standard library. The generator, composition, and bundled recordings are provided under the project's GNU Affero General Public License, version 3. See [LICENSE](../LICENSE).

## Loop packs

The loop library reuses the four **Night Signal** stems and adds **Pulse Grid** and **Dusk Tape** from `public/loops/`. Each new pack has separately synthesized drums, bass, keys and texture. The new arrangements use the same generator, with four-on-the-floor or swung rhythms, their own chord voicings and bell phrases. The files use mono 22,050 Hz 16-bit PCM and total about 3.2 MiB. `src/project/loop-catalog.json` defines the musical duration and maps the displayed loops to WAV files. Regenerate them with `python3 scripts/generate-demo.py`. The new compositions and audio share the repository's GNU AGPL-3.0 license. [Loop library](loop-library.md)

## Visual assets and typography

The mark combines an M-shaped signal with a D-shaped enclosure. The coral stroke represents a playhead. The transparent SVG adapts to light and dark surfaces. The favicon and maskable install icon use the same geometry on a solid background. The install version keeps the mark inside the manifest icon safe zone. The Night Signal cover is original project artwork, and the landing-page studio image is a capture of the app with the same branding. These assets share the repository license. UI icons come from Lucide, including its Feather-derived subset. DM Sans and Space Mono are served locally under the SIL Open Font License. Production builds include the upstream licenses in `third-party-notices.txt`. [Web Application Manifest icon masks](https://www.w3.org/TR/appmanifest/#icon-masks)
