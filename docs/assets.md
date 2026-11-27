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

The 18 factory instruments are original synthesis definitions in `src/project/instruments.ts` and use the repository license. The browser generates their audio locally from oscillators, filters and gain envelopes. [Instrument library](instrument-library.md)

Run `python3 scripts/generate-demo.py` from the repository root to regenerate every file using the Python standard library. The generator, composition, and bundled recordings are provided under the project's GNU Affero General Public License, version 3. See [LICENSE](../LICENSE).

## Visual assets and typography

The mark combines an M-shaped signal with a D-shaped enclosure. The coral stroke represents a playhead. The transparent SVG adapts to light and dark surfaces. The favicon and maskable install icon use the same geometry on a solid background. The install version keeps the mark inside the manifest icon safe zone. The Night Signal cover is original project artwork, and the landing-page studio image is a capture of the app with the same branding. These assets share the repository license. UI icons come from Lucide, including its Feather-derived subset. DM Sans and Space Mono are served locally under the SIL Open Font License. Production builds include the upstream licenses in `third-party-notices.txt`. [Web Application Manifest icon masks](https://www.w3.org/TR/appmanifest/#icon-masks)
