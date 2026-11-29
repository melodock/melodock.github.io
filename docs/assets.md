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

The PWA ships 192 and 512 pixel PNGs rendered from `public/brand/favicon.svg`. The 512 pixel maskable icon and 180 pixel Apple touch icon are raster exports of `public/brand/icon-maskable.svg`.

`public/brand/social-preview.jpg` uses the wordmark and the Night Signal studio capture in a 1200 × 630 image. Both public entry points reference it for Open Graph and X link cards.

### Library artwork

The instrument and effects browsers use three original sheets created with the built-in OpenAI image generation tool. They depict illustrative instruments and effects hardware. Different patches can share artwork when they represent the same type of instrument. Each effect has its own tile. The sheets are compressed WebP files at 1152 × 768 under [`src/assets/library`](../src/assets/library/), total about 300 kB. The studio fetches them when those rows are rendered and includes them in its offline cache. They are distributed under the repository license.

<details>
<summary>Image generation prompts</summary>

**Effects** (`effects.webp`)

> Use case: product-mockup. Asset: a production sprite sheet of 16 photographic background thumbnails for an original audio effects browser. Generate a single 1536x1024 landscape sheet. HARD REQUIREMENT exactly FOUR equally wide columns and FOUR equally high rows, edge-to-edge, straight grid on quarter boundaries, no separators, gutters, borders or margins. Sixteen independent rectangular photos; no overlap between cells. Each tile shows subject at the center-right with room on the left, full bleed. Macro editorial photography of imaginary vintage studio gear and acoustic environments, high quality, midnight ink shadows, lavender cyan or coral rim lighting, neither bright nor nearly black. No text, no labels, no legible letters/numbers, no people, no trademarks. Tiles, strictly left to right then top to bottom. Row 1: three enamel EQ knobs, compressor with analog needle gauge, magnetic tape reels repeating in depth, empty reverberation chamber. Row 2: amber glowing vacuum tubes, silver cut-off filter controls, five vertical graphic EQ sliders, black acoustic gate mechanism. Row 3: red peak meter under a protective grille, two overlapping offset audio signal traces on an oscilloscope, a metallic coiled spring under blue light, spaced blue concentric oscilloscope loops. Row 4: purple pulsing amber lamp, twin spaced speaker cones, overdriven guitar pedal with jagged orange light, patch cables in a jack panel. Full-bleed quarter grid suitable for deterministic slicing. No headings, no writing, no UI.

**Acoustic instruments** (`acoustic.webp`)

> Use case: product-mockup. Asset: a production sprite sheet for photographic instrument-library row backgrounds. Single 1536x1024 landscape image. Exactly FOUR equal columns and FOUR equal rows, edge-to-edge squares-in-a-grid arranged on straight quarter boundaries, each cell actually a landscape rectangle. No separators, gutters, frames, margins, text or logos, do not combine tiles. In every tile a close-up of the named instrument at center-right, negative space left. Photorealistic premium music gear editorial, tactile black and walnut, midnight background, soft cyan, lavender or warm amber rim light, clear recognizable objects. Row 1 left to right: upright piano ivory keys, copper-tine electric piano with open lid, wooden drawbar organ, classical nylon-string guitar rosette. Row 2: steel-string acoustic guitar bridge and picks, clean vintage electric guitar pickups, fingered electric bass bridge, double bass body and strings. Row 3: violin body with bow, cello bridge and curved body, gold concert harp strings, polished concert flute keys. Row 4: ebony clarinet keys, gold trumpet valves, warm brass tenor saxophone bell, chrome chromatic harmonica. Strict geometry, all 16 tiles, no text, no people, no watermarks.

**Electronic and percussion instruments** (`electronic.webp`)

> Use case: product-mockup. Asset: production sprite sheet of music gear photos for an instrument browser. A single 1536x1024 landscape image. Strict full-bleed grid with EXACTLY FOUR equal columns and FOUR equal rows, edges on quarter boundaries. No borders, separators, whitespace, gutter, lettering, text, logos, or watermarks. Each tile is its own separate horizontal photo with the object in its middle-right and dark negative space left. Photorealistic premium studio gear editorial, close macro, deep midnight ink with restrained lavender, blue and old tungsten lighting, coherent look, high contrast to show the object. For correct grid, row 1 left to right: analog bass synth with red patch cable, FM performance keyboard, compact lead synthesizer with purple LEDs, retro square-wave chiptune module with abstract pixel lights. Row 2: soft purple ambient synth with patch cords, glass bell bars, rosewood marimba bars, steel vibraphone bars and resonators. Row 3: compact drum machine with grouped cream buttons, amber rack drum sequencer, old cassette sampler, deep black trap drum pad controller. Row 4: close acoustic snare and cymbal, eight-pad sampler with square blue lights, small silver modular pluck synthesizer, small bell mallets on cedar bars. Distinct accurate objects, all 16 tiles in the stated grid.

</details>
