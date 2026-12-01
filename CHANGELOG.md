# Changelog

## Unreleased

- Add Half Speed and Beat Remap with tempo-synced audio processing, frequency focus, editable sixteenth-note patterns and eight stage presets.

- Remake the original loop packs and expand the library to 56 original loops across eight styles.
- Preview a full pack against active pads, match tonal loops to the project key, and queue layers on the next bar during live playback and recording.
- Play two octaves on a computer keyboard and use Z/X to shift the range while playing or recording MIDI.
- Keep Windowlight and the original eight-bar Night Signal in the demo browser. Preserve audio for local sessions created from earlier demo releases.
- Add editable track volume and pan automation to arrangement playback, WAV/MP3 mixes and stems, local saves and project backups.
- Choose a microphone or audio interface and record into a new or existing track with input gain, live metering and optional monitoring.
- Deliver the five sampled demo banks as smaller lossless FLAC files with WAV fallback.
- Refine the four demo mixes with clearer leads, audible percussion, longer nylon phrasing and a softer Night Signal outro.
- Add three static studio guides and generate consistent canonical, social, search and sitemap metadata from a shared page list.
- Serve smaller responsive landing cover images and keep studio descriptions and guide links available before JavaScript loads.
- Rework Neon Relay and Over the Pines, replace the Amber Hours drum performance and room texture, and extend Night Signal to a 32-bar arrangement.
- Detect BPM from an audio clip, choose a tempo range and set the project tempo or fit the clip to the grid with its pitch preserved.
- Show a loading screen while opening the studio, switching sessions or restoring a backup.
- Add a demo browser with three original 16-bar arrangements in UK garage, neo-soul and ambient folk.
- Download a restorable `.melodock` project backup directly from Export, including for empty sessions.
- Add pointer-anchored Arrangement zoom for trackpad pinch, touchscreen pinch and modified wheel, plus keyboard shortcuts and a fit view.
- Introduce Windowlight, an original 20-bar lo-fi demo with editable MIDI, resampled audio, a sidechained upright bass, a prepared loop range and launchable scenes. Update the landing preview, cover and studio capture.
- Add external sidechain input to Compressor for arrangement playback, Loop Launcher, mixdown and isolated stems. Add starting presets for kick and voiceover ducking.
- Expand the factory effects library to 32 editable chains and 48 individual-processor presets. Filter chains by source and search by genre or processor.
- Add an eight-band parametric EQ with seven filter shapes, Butterworth slopes, an editable response graph, live input and output spectra, and an expanded editor.
- Add an install command, platform guidance and app icons for the standalone offline-capable studio.
- Choose WAV, MP3 or MIDI at export. Configure WAV and MP3 sample rates, WAV bit depth and MP3 bitrate for mixes and individual tracks.
- Return the playhead and timeline to the start after natural playback completion. Start with a full-arrangement loop when no range has been set.
- Serve the latest studio on online reloads while keeping a complete offline fallback and preserving open tabs during the cache upgrade.
- Suggest source keys from selected audio clips and match them to a saved project key or its relative major or minor.
- Add original photographic row artwork to the instrument and effects libraries.
- Transpose recordings, imports and factory audio by semitones without changing clip length. Add source and target key controls and preserve pitch when matching library loops to the project tempo.
- Redesign the track FX rack with direct mixer access, a searchable library, whole-chain bypass and reusable presets. Add pass filters, five-band EQ, gate, limiter, chorus, flanger, phaser, tremolo, stereo width and hard distortion.
- Set the Melodock wordmark and headings in upright Space Grotesk and use Manrope for interface text. Update the studio and link previews to match.
- Add eight editable genre starters to the local project browser, with original arrangements, an initial mix and markers.
- Start Loop Launcher audio when the first pad or scene starts an armed take.
- Expand the factory library to 52 sounds with genre filters, tuned 808s, modulated basses, new keys and synths, and seven recorded instruments and kits.
- Play the selected MIDI track from the computer keyboard with any editor open. Use physical key positions across keyboard layouts and double-click outside a loop to clear it.

- Describe the online DAW on the indexable landing page and add distinct search and link-sharing metadata for the landing page and studio.

- Add eight recorded orchestral instruments and filters for recorded sounds, synths and drum kits.

- Refresh Melodock's wordmark and app icon, switch to Barlow and IBM Plex Mono, and refine the studio toolbar, transport and selection states.

- Browse and audition 12 original loops, add individual sounds or import a four-track pack with a launcher scene.

- Record a Loop Launcher performance as editable audio clips on the original tracks, with one undo step for the whole take.

- Capture named scenes in the Loop Launcher, launch their pads together, and keep scenes in local sessions and portable project backups.

- Keep outgoing loops at their set level until the short fade at a scheduled switch.

- Open a Loop Launcher for arrangement audio clips, with bar-aligned starts and stops, simultaneous lanes and tempo-matched repetition.

- Tune each sampler pad in semitones and cents, with the tuned duration shown in the editor and saved in project backups and kit files.

- Download and import self-contained `.melokit` files with original audio and pad settings.
- Keep scheduled source connections stable during offline rendering to prevent intermittent WAV differences in WebKit.

- Save, rename, reuse and delete sampler kits across local projects, with shared audio storage and undoable loading.

- Record microphone audio directly onto a sampler pad with discard, undoable replacement and portable PCM WAV storage.

- Add an eight-pad sampler with local audio drag-and-drop, waveform preview, trim, gain, MIDI recording and portable backups.

- Add clip-local swing, four starter drum grooves and a bar clipboard.

- Add a multi-bar 16-step drum machine, two original electronic kits, pad recording, per-step velocity and MIDI percussion interchange.

- Import Standard MIDI Files as editable tracks and export the arrangement or a single MIDI track.

- Play and record from a Web MIDI controller with device selection, velocity, pedal sustain and hot-plug handling.

- Record keyboard and on-screen piano performances into MIDI clips with held notes, chords, overdubbing and undo. Add three sampled acoustic instruments.
- Add an offline factory library with 18 synthesized sounds, searchable categories, audio previews and assignable MIDI instruments.
- Add named timeline markers with a marker ruler, jump navigation and portable backup support.
- Refresh the Melodock SVG mark, browser favicon, install icon and landing-page studio image.

- Add clip gain, linear fades, peak normalization and reverse playback with non-destructive edits and portable backups.

- Add reorderable per-track EQ, compression, echo, reverb and saturation with bypass and repeatable live and offline processing.
- Export individual track WAV stems and quantize a selected MIDI note or entire region.

- Repeat a draggable arrangement range with audio-clock scheduling, metronome support and saved loop settings.

- Download portable project backups with editable tracks, MIDI notes and original audio sources. Restore offline into a fresh local session.
- Inspect local project audio usage and delete closed sessions while preserving shared audio and checking for open tabs.

## 0.1.0 — Studio foundation (unreleased)

- Original dark studio, optional light theme, static landing page, branding and playable Night Signal arrangement.
- Audio import, drag and drop, non-destructive region moves, trim, split and duplication. Track naming, ordering, colors and duplicate/remove operations.
- Audio-clock playback and seeking, adjustable tempo, sixteenth-note grid and metronome.
- Independent gain and pan, mute/solo, channel meters and master gain. Editable MIDI clips and a playable triangle synth.
- Default-device microphone takes, undo/redo, transactional IndexedDB autosave, project library and production offline cache.
- Offline stereo PCM WAV export at 44.1 kHz and 16 bits. Reference-render, persistence and browser workflow coverage.
- GitHub Actions checks and a Pages deployment job for verified main-branch builds.
