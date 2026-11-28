# Original audio assets

**Night Signal** is an original four-bar electronic groove at 108 BPM in 4/4. The harmony moves through Dm9, B♭maj7, Fmaj9, and C6/9. Each mono PCM WAV has 196,000 frames at 22,050 Hz and 16 bits per sample. One file spans exactly sixteen quarter notes. The 392,044-byte files keep the initial demo small.

| File in `public/demo/` | Sound source                                                                    |
| ---------------------- | ------------------------------------------------------------------------------- |
| `drums.wav`            | Pitch-swept kick, synthesized snare and clap, deterministic filtered-noise hats |
| `bass.wav`             | Additive, softly saturated monophonic bass                                      |
| `keys.wav`             | Four-voice FM electric keys with short delay taps                               |
| `texture.wav`          | High-register sine chimes with dotted-eighth echoes                             |
| `preview.wav`          | One four-bar sum of the four audio stems for the public page                    |

All parts use oscillator synthesis or seeded noise. No recordings, third-party samples, sound fonts, or external instruments are required. Release and delay tails wrap to the start of the loop. The preview contains the four printed stems. The studio arrangement can layer editable MIDI over them.

Circuit Kit, Warehouse Kit, Tape Break Kit and Trap Machine Kit are synthesized percussion in `src/audio/drums.ts`. The one-shot samples are generated from deterministic noise, oscillator bursts and decay envelopes under the repository license. [Drum machine](drum-machine.md)

Thirty pitched factory sounds are original synthesis definitions in `src/project/instruments.ts` and `src/project/genre-synths.ts` and use the repository license. The browser generates their audio locally from oscillators, filters and gain envelopes. [Instrument library](instrument-library.md)

Concert Upright, Classical Nylon and Acoustic Steel use CC0 1.0 recordings from Meta Open Sound's Piano, Nylon Guitar and Steel Guitar collections. `scripts/pack-instruments.py` fetches a pinned revision, selects two velocity layers from the upstream SFZ maps, converts the Ogg recordings to mono 32 kHz PCM, trims and fades the ends, and normalizes each bank as a unit to retain relative dynamics. `src/project/sample-zones.json` identifies each source file and its position. The CC0 text ships with the banks and in the production notices. [Meta Open Sound instruments](https://github.com/facebookincubator/Meta-open-sound/tree/514c926efecdb3c7812bf00eedf8e5c8d61dd681/systems/instruments) · [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/)

Solo Violin, Cello Ensemble, Concert Harp, Concert Flute, Chamber Clarinet, Studio Trumpet, Pizzicato Bass and Rosewood Marimba use **VSCO 2 Community Edition** recordings by Sam Gossner and Simon Dalzell, with sample editing by Elan Hickler. Run `python3 scripts/pack-instruments.py --orchestra` to rebuild them from the pinned raw WAVs and the official 1.1.0 SFZ root maps. The build uses the same mono 32 kHz format and retains recorded velocity layers where available. Banks load on demand and `VSCO-CC0.txt` ships alongside them. [Pinned VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e)

The seven genre banks also use CC0 recordings. Fingered and Picked Electric Bass use Andrea Biasior's Bass Guitar YR. Clean Electric Guitar uses the amplified bridge-pickup jazz edition from FreePats. The Versilian Community Sample Library supplies the tenor sax, chromatic harmonica, hardware FM piano and the Garage Room kit's handclap. The other Garage Room pads come from Big Rusty Drums by Karoryfer Samples. Run `python3 scripts/pack-instruments.py --genres` with `curl`, `ffmpeg` and `bsdtar` to rebuild these mono WAV banks from the pinned source revisions and verified archive checksums. They load on demand and total about 16 MiB. [FreePats bass](https://freepats.zenvoid.org/ElectricGuitar/clean-electric-bass.html) · [FreePats guitar](https://freepats.zenvoid.org/ElectricGuitar/clean-electric-guitar.html) · [Pinned VCSL](https://github.com/sgossner/VCSL/tree/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e) · [Pinned Big Rusty Drums](https://github.com/sfzinstruments/karoryfer.big-rusty-drums/tree/f07ce00df34a46b6b08375be56fe116cf15782bc)

The project starters are original MIDI arrangements in `src/project/starters.ts` and use the repository license. They reference the existing factory banks and generate no additional bundled audio files. [Project starters](project-starters.md)

Run `python3 scripts/generate-demo.py` from the repository root to regenerate every file using the Python standard library. The generator, composition, and bundled recordings are provided under the project's GNU Affero General Public License, version 3. See [LICENSE](../LICENSE).

## Loop packs

The loop library reuses the four **Night Signal** stems and adds **Pulse Grid** and **Dusk Tape** from `public/loops/`. Each new pack has separately synthesized drums, bass, keys and texture. The new arrangements use the same generator, with four-on-the-floor or swung rhythms, their own chord voicings and bell phrases. The files use mono 22,050 Hz 16-bit PCM and total about 3.2 MiB. `src/project/loop-catalog.json` defines the musical duration and maps the displayed loops to WAV files. Regenerate them with `python3 scripts/generate-demo.py`. The new compositions and audio share the repository's GNU AGPL-3.0 license. [Loop library](loop-library.md)

## Visual assets and typography

The square mark combines an M-shaped signal with a coral fader. The upright Melodock wordmark and display headings use Space Grotesk. Manrope sets interface text and IBM Plex Mono sets musical positions and numeric controls. The variable sans-serif fonts are served locally with a single normal-style Latin file per family. Lucide icons and SIL Open Font License texts are included in `third-party-notices.txt`. The favicon and maskable app icon use the same mark, with the install version inside the manifest icon safe zone. The Night Signal cover and studio capture share the repository license. [Space Grotesk](https://floriankarsten.github.io/space-grotesk/) · [Manrope](https://github.com/googlefonts/manrope) · [IBM Plex](https://github.com/IBM/plex) · [Web Application Manifest icon masks](https://www.w3.org/TR/appmanifest/#icon-masks)

The landing page, studio toolbar, transport and instrument browser were inspected at 1440, 390 and 360 pixels wide. The studio was also checked in its light theme.

`public/brand/social-preview.jpg` uses the wordmark and the Night Signal studio capture in a 1200 × 630 image. Both public entry points reference it for Open Graph and X link cards.
