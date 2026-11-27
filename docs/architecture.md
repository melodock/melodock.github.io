# Architecture

## Entry points and dependencies

Vite produces independent HTML entries. The home page renders meaningful static HTML and loads a small native audio preview on demand. Only the studio imports React and the engine. CSS variables, semantic HTML, native dialogs and Lucide icons implement the controls. Fonts and media ship from the same origin. A local external store is subscribed to with useSyncExternalStore. This keeps transport and audio nodes outside React while supporting immutable undo snapshots. The first release uses plain CSS and IndexedDB directly. See [dependency research](research.md).

## Ownership

| Location | Owns |
| --- | --- |
| src/project/model.ts | Versioned project/track/clip/note types, beat and second conversions, slicing, audible state |
| src/project/session.ts | Editing and history, asset hydration, project transitions, save queue and user-operation status |
| src/audio/engine.ts | AudioContext lifecycle, realtime transport, master bus, audition and offline rendering |
| src/audio/graph.ts | Sorted event schedule, shared routing and DSP, envelopes, timestamped sources |
| src/audio/assets.ts and pcm.worker.ts | Asynchronous decoding, waveform peak extraction and transferable WAV encoding |
| src/audio/record.ts | Permission, recorder lifetime, stream cleanup and finalized microphone blobs |
| src/persistence/db.ts | IndexedDB schema, local library, atomic media/project writes and revision conflicts |
| src/studio | Transport, arrangement, mixer, inspector and MIDI note editor |
| scripts/offline.mjs | Build-time license aggregation and a content-versioned offline cache |

## Sound and time

Transport uses AudioContext.currentTime. A 40 ms timer advances a sorted event cursor through a 160 ms lookahead. Each event is scheduled once per playback pass. Seeking rebuilds active sources with elapsed source offsets. Changing an arrangement during playback restarts scheduling from the cursor. Mixer-only edits ramp node parameters in place. The visual cursor reads the audio clock and never triggers notes. Channel meters read actual analyser samples. The metronome feeds the live master only.

Musical positions and MIDI durations use quarter-note beats. Audio clip offsets and lengths use seconds. Moving or splitting a recording shares the underlying buffer. Trimming and tempo changes preserve the source waveform and playback rate. Export reconstructs the same channel strips and event schedule in an OfflineAudioContext and encodes interleaved PCM in a worker. Out-of-range samples saturate at the PCM boundaries. No limiter or normalization is silently applied.

The built-in instrument uses a triangle oscillator with a velocity envelope. MIDI regions store pitches, velocities, beat offsets and durations. Seeking into a sustained synth note rearticulates its envelope. Browser-native capture uses the default input and recorder codec. Input monitoring is off. Hardware latency compensation and sample-accurate overdubbing need separate device measurements.

## Project lifetime

Schema 1 stores metadata in projects, imported source bytes and MIME types in assets, and the recent project ID in settings. Demo regions reference same-origin generated WAVs. New media and its first edit are saved in one read-write transaction. Source bytes are prepared before the transaction opens. Storing ArrayBuffer records also works in the WebKit test session that rejected File-backed Blob writes. The reader accepts both representations. Edits queue in order. A revision comparison prevents a stale tab from overwriting another tab's edits. Quota or device failures appear in the studio. The save indicator advances only on transaction completion. Undo holds up to 100 metadata snapshots in memory, with shared source buffers. Reopening a session starts a new edit history.

A production studio visit installs a scoped service worker. It caches both HTML entries, versioned chunks, fonts, workers and demo assets. An updated worker activates after the old clients close. User projects live in IndexedDB. Offline reopening requires a successful first online install. Browser storage can be reclaimed by the browser or user.

## Capacity and compatibility

There are no application track or project-duration caps. Each decoded channel uses four bytes per frame, approximately 22 MiB per minute for stereo at 48 kHz. A worker receives a temporary channel copy while measuring peaks or interleaving output. Clip canvases draw from shared 256-frame min/max buckets, scaled to each source's peak for visibility. Long clips use a capped drawing resolution. The ruler draws only visible bar labels. Playback cost also depends on overlapping voices and whether the browser throttles a background tab.

Export holds the whole stereo render in memory. Available RAM, browser buffer limits, and the RIFF file-size ceiling constrain long mixdowns. A project switch releases unused decoded media. Persistent source blobs stay on disk to retain recoverability; storage compaction is future work. Users can export an audio mix or a [portable editable session](project-backups.md).

HTTPS or localhost is required for microphone capture and service workers. Input codecs depend on the browser decoder. Stereo WAV is the baseline interchange format. The engine needs Web Audio and a stereo panner, and saving needs IndexedDB. It runs without cross-origin isolation, SharedArrayBuffer, a backend or external sound services.

## Extension boundaries

Add DSP nodes to the graph with shared live/offline tests. Add new instruments behind the note-to-voice path and migrate persisted state explicitly. Evaluate Web Audio Modules 2 for plugin discovery, parameters and lifecycle before committing to a community plugin ABI. Hardware MIDI and file interchange can translate to the existing note model. Future sync or collaboration needs a separate persistence adapter and conflict model without changing the local engine's clock or requiring sign-in.
