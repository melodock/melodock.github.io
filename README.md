# Melodock

Melodock is a free, local-first digital audio workstation for the browser. A fresh studio opens into **Windowlight**, an original 20-bar lo-fi beat with editable MIDI and audio, sampled instruments, effect chains and Loop Launcher scenes. Audio files, microphone takes, edits and mix settings stay on the device. [Explore the demo](docs/windowlight.md)

[Launch the studio](https://melodock.github.io/studio/)

## Run locally

Use Node.js 24 LTS and pnpm 10.23.0 (the package manager is pinned in package.json).

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the address Vite prints. The public page lives at `/` and the studio at `/studio/`. For a production preview with offline support, run `pnpm build` and `pnpm preview`. Serve the entire `dist/` directory over HTTPS or localhost.

## Install Melodock

Choose **Install app** in the studio toolbar. Chrome and Edge can show a native installation prompt. In Safari on Mac, use **File → Add to Dock**. On iPhone and iPad, use **Share → Add to Home Screen** in Safari. Launch the app online once to prepare its offline files. Use a project backup to move a session if the installed app has separate browser storage. [Install a web app with Safari](https://support.apple.com/en-us/104996)

## First session

1. Press **Play** to hear Windowlight. Click the bar ruler to seek or use the arrangement markers to jump to a section. Turn on **Loop playback** to try the saved four-bar range. Double-click outside the range in the arrangement to clear it and seek there.
2. Use **Import audio** to add a recording. Drop a file on an audio lane to place it there. Drag a region to move it, or select it and use the scissors to split at the playhead. Double-click an audio region to edit its start, length and trim in the inspector.
3. Use the mixer to adjust volume and pan. M and S toggle mute and solo. Changes to the project support undo and redo.
4. Choose **Add track → Instrument track** to browse 52 instruments and kits. Filter by genre, family or source and preview a sound before adding it. Play two octaves on the computer keyboard using **A W S E D F T G Y H U J K** and **1 2 3 4 5 6 7 8 9 0 − =**. Use **Z / X** to shift the range down or up. Press **R** or **Record MIDI**, then **Stop** to keep the editable take. [Instrument library](docs/instrument-library.md) · [MIDI recording](docs/midi-recording.md)
5. Press **Record microphone** and grant device access. Press it again to finish the take. **Projects** opens the local library, changes the session name and creates new sessions.
6. Wait for **Saved locally** before closing. Open **Export** to choose WAV, MP3 or MIDI. Clearing browser site data also clears local sessions and imported media.

Use **Zoom out**, **Zoom in** and **Fit arrangement** above the timeline. Click the percentage to return to 100%. With the bar ruler or a clip focused, press **+**, **−** or **0**. Pinch on a trackpad or touchscreen to zoom around the gesture. **Ctrl/⌘ + wheel** zooms at the pointer. Two-finger scrolling (or **Shift + wheel** for horizontal scrolling) moves the view.

Choose **Automation** below the timeline, then choose a track and **Volume** or **Pan**. Click the graph or use **Add at playhead**. Edit a point's beat and value with the fields below. Volume uses linear gain, where 1 is unity, and pan runs from −1 to 1. Points form straight ramps and hold their first and last values outside the curve. The arrangement, WAV/MP3 mixes and stems use the same automation. Edits support undo and travel with backups.

Open **Recording input settings** beside the red record button to choose an input device, adjust software gain, or send the next take to an existing audio track. The input meter shows the recorded level during a take. Turn on **Monitor while recording** if you're wearing headphones and want to hear the live input. Browsers may require recording permission before displaying device names.

Right-click an audio clip or open its Inspector and choose **Detect tempo**. Analyze a BPM range, use the result as the project tempo or fit the clip to the existing tempo while preserving its pitch. [BPM Finder](docs/bpm-finder.md)

## Start by genre

Open **Projects → Browse demos** to play and edit a fresh copy of **Windowlight** (lo-fi) or the original eight-bar **Night Signal** (downtempo). [Demo projects](docs/project-demos.md)

Open **Projects → Browse starters** to create an editable four-bar project for Lo-fi, Trap, Dubstep, Soul / R&B, Hip-hop, Pop, Rock or Folk. Each starter comes with instrument tracks, an initial mix and two arrangement markers. [Project starters](docs/project-starters.md)

## Build a drum pattern

Choose **Add track → Drum machine** to add an editable 16-step bar. Toggle hits, adjust swing or load a starter groove. Copy and paste bars or switch between five electronic and acoustic kits. [Drum machine](docs/drum-machine.md)

## Perform with loops

Choose **Loops** in the studio toolbar to open the Loop Launcher. Play the original Windowlight clips or import your own audio in the arrangement. Pads can run together across tracks. Each track switches on the next bar. **Stop all** or **Esc** ends the performance. [Loop Launcher](docs/loop-launcher.md)

Choose **Save scene** to name the current combination of pads and launch them together on a bar line. Scenes stay with the project and its backups. Windowlight includes **Rain in**, **Pocket** and **Tape break**. [Loop scenes](docs/loop-launcher.md#save-and-launch-scenes)

Choose **Record performance** before launching pads. **Finish take** adds the performance to the end of the arrangement as separate clips on their tracks. [Record to the arrangement](docs/loop-launcher.md#record-a-performance)

Open **Loops → Loop library** to browse 56 original loops in eight packs. Preview a sound or a full pack while pads play. Match tonal loops to the project key and queue a layer on the next bar, including during a launcher take. [Loop library](docs/loop-library.md)

## Build a kit from your own samples

Choose **Add track → Sampler** and open **Samples**. Load an audio file or record from the microphone onto one of eight pads. Trim the sample, adjust its gain and audition it. Sequence the pads on the drum grid or record MIDI notes from the computer keyboard, a controller or the on-screen pads. A project backup carries the audio sources with the settings. [Sampler workflow](docs/sampler.md)

Use **Pitch (semitones)** and **Fine (cents)** to tune the selected pad. **One-shot length** shows how long the tuned trim plays. [Pad tuning](docs/sampler.md#tune-a-pad)

Open **Kits** to save the current pads under a name. Use a saved kit in another sampler track or project. Loading keeps the destination’s MIDI clips and supports undo. The kit library works offline in the same browser.

Download a saved kit as a `.melokit` file and open it with **Import kit** in another Melodock studio. The file contains the original audio and the pad settings. [Portable kits](docs/sampler.md#transfer-a-kit)

## Connect a MIDI controller

Open **MIDI input** from the cable icon in the studio toolbar. Enable devices, choose your input, then select an instrument track. Press **R** to record incoming notes, velocity and sustain. [Hardware MIDI input](docs/midi-input.md)

## Exchange MIDI files

Import a .mid or .midi file with **Add track → Import MIDI**, or drop it onto the arrangement. Use **Projects → Export MIDI** for the arrangement or **Inspector → Export track MIDI** for one track. [Standard MIDI files](docs/midi-files.md)

## Edit clip audio

Select an audio clip and open **Inspector**. **Clip gain** sets that region’s level before track effects. Set fade-in and fade-out durations in seconds. **Normalize to −1 dBFS** measures the selected source span across its channels and adjusts clip gain. Fades, track effects and the master can change the final mix level.

Under **Pitch & key**, transpose an audio clip by up to an octave in either direction without changing its length. Enter the source key if you know it, then choose **Match key** to transpose to another tonic in the same major or minor mode. New tonal clips from the loop library have a source key assigned.

**Suggest source key** analyzes the selected clip span on your device. Confirm the suggestion or choose a key yourself. Set a reference under **Projects → Project key**, then use **Match project key** on any audio clip with a known source key. [Clip tuning](docs/clip-tuning.md)

**Reverse clip** plays the current source span backwards. It switches the playback ends of the fades. Trimming or splitting preserves the fade curve at the new boundary. These edits support undo and are included in project backups.

## Loop the arrangement

When playback reaches the end of the arrangement and its effect tails finish, the playhead returns to the first bar. To keep playing from the start, turn on **Loop playback** in the arrangement toolbar or press **L**. With no saved loop range, the first loop covers the arrangement. Drag across the **Loop** ruler to select a range, then drag either edge to refine it. With an edge focused, the arrow keys move it by a sixteenth note. Hold **Shift** to move it by a bar.

Start playback anywhere inside the range. A cue outside the range starts playback at its left edge. The loop is saved with the session and can be adjusted during playback. WAV export still renders the full arrangement. Microphone and MIDI recording travel along the timeline in one pass.

## Navigate with markers

Press **M** to add a marker at the playhead, or use the flag button in the arrangement toolbar to open **Timeline markers**. You can name markers, move them by entering a beat, and jump to them from the list or the marker ruler. Jumping to a marker outside a playing loop parks the playhead at that marker. Marker changes are undoable and travel with project backups.

## Process and export a track

Open **Effects** or select **FX** on a mixer channel. Search 18 processors, load one of 32 factory chains, or save your own preset for use in other projects. Select any stage to adjust it or choose one of 58 single-effect presets. To duck a track from another track, add **Compressor** and set its **Sidechain source**. Use **Half Speed** or sequence repeats, reverses, stutters and gates in **Beat Remap**. Track settings are saved with the session and included in backups. [Track effects](docs/effects.md)

Choose **Parametric EQ** for eight adjustable bands, seven filter shapes and live spectra before and after the EQ. Drag points on the graph or enter exact frequencies and band settings. [Parametric EQ](docs/parametric-eq.md)

**Export stem** renders the selected track from the project start in WAV or MP3. It includes its effects, gain, pan and the master gain, extends through the arrangement and any audible effect tail, and overrides the track's mute and solo settings. The toolbar **Export** dialog renders the full mix or downloads an editable MIDI file. [Export settings](docs/export.md)

In the **Piano roll**, choose a quantize grid and apply it to the selected note or the entire region. Quantization changes start times and keeps each note's length, pitch and velocity.

## Back up and restore

In **Export**, choose **Download backup** to save the current session as a `.melodock` file. It includes track settings, clips, MIDI notes and the original audio sources. The same command is available in **Projects**. Keep the backup alongside a mixdown to return to the editable session.

Choose **Projects** → **Restore backup** and open the file in another Melodock studio. Restore creates a new local session with the recorded edits and leaves any existing sessions in the library. Once the destination studio has cached its production files, it can restore a backup offline. The destination browser must be able to decode each original recording and have enough space to save the restored copy.

See the [portable backup format](docs/project-backups.md) for details.

## Manage local storage

Open **Projects → Manage storage** to see the recorded size of project audio and your browser's estimate of total site usage. The site estimate also includes the offline studio files. To delete a saved session, first switch away from it and close it in other Melodock tabs. Confirming deletion removes the session and any source audio held by that session alone. Download a backup first if you want to edit it again.

## Verify

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium firefox webkit
pnpm test:e2e
```

Linux CI also installs browser system dependencies with Playwright's `--with-deps` option. The browser suite uses a synthetic microphone. To run against a locally installed Google Chrome in place of bundled Chromium, set `MELODOCK_BROWSER_CHANNEL=chrome`.

## GitHub Pages

Select **GitHub Actions** as the repository's Pages build source. Pull requests run checks. A push to main runs the same suite, then publishes the verified static build. The build targets the organization site at the root of its domain and supports static hosting without credentials or server code. [Pages workflow](.github/workflows/studio.yml)

## Project guide

- [Milestone plan](docs/milestone.md) and [roadmap](docs/roadmap.md)
- [Architecture, decisions and practical limits](docs/architecture.md)
- [DAW and technology research](docs/research.md) and [BandLab capability review](docs/bandlab-gap-analysis.md)
- [Demo assets and attribution](docs/assets.md)
- [Contributing](CONTRIBUTING.md), [security reporting](SECURITY.md) and [changelog](CHANGELOG.md)

Melodock source and original assets are available under the [GNU Affero General Public License v3](LICENSE). Runtime dependency notices accompany the production build.
