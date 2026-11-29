# Architecture

## Entry points and dependencies

Vite produces independent HTML entries. The home page renders meaningful static HTML and loads a small native audio preview on demand. Only the studio imports React and the engine. CSS variables, semantic HTML, native dialogs and Lucide icons implement the controls. Fonts and media ship from the same origin. A local external store is subscribed to with useSyncExternalStore. This keeps transport and audio nodes outside React while supporting immutable undo snapshots. The studio uses plain CSS and IndexedDB directly. See [dependency research](research.md).

The Pages workflow runs the Chromium, Firefox and WebKit suites on a macOS runner for playback and recording coverage. After verification, the deploy job publishes only the static `dist/` artifact.

## Ownership

| Location                                               | Owns                                                                                                 |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| src/project/model.ts                                   | Versioned project/track/clip/note types, beat and second conversions, slicing, audible state         |
| src/project/session.ts                                 | Editing and history, asset hydration, project transitions, save queue and user-operation status      |
| src/project/starters.ts                                | Factory MIDI arrangements materialized as independent local projects                                 |
| src/audio/engine.ts                                    | AudioContext lifecycle, realtime transport, master bus, audition and offline rendering               |
| src/audio/graph.ts                                     | Sorted event schedule, shared routing and DSP, timestamped sources                                   |
| src/project/instruments.ts and src/audio/instrument.ts | Factory preset definitions, stable assignment IDs, native Web Audio voices and optional sample banks |
| src/project/swing.ts                                   | Reversible clip timing transform for playback, MIDI export and recording                             |
| src/project/drums.ts and src/audio/drums.ts            | Step-grid projection, drum map, generated one-shots and kit audition                                 |
| src/audio/sampler.ts                                   | Resolve project sample pads and schedule stereo one-shots for audition and mixdown                   |
| src/audio/transport.ts                                 | Audio-clock position, lookahead windows and loop passes                                              |
| src/audio/effects.ts and effects.worklet.js            | Ordered effects stages, parameter updates and consistent compressor/echo DSP                         |
| src/audio/assets.ts and pcm.worker.ts                  | Asynchronous decoding, waveform peak extraction and transferable WAV encoding                        |
| src/audio/record.ts                                    | Permission, recorder lifetime, stream cleanup and finalized microphone blobs                         |
| src/persistence/db.ts                                  | IndexedDB schema, local library, atomic media/project writes and revision conflicts                  |
| src/midi/input.ts                                      | Live MIDI message interpretation, channel note state and sustain                                     |
| src/midi/file.ts                                       | Standard MIDI File interchange and conversion to beat-based notes                                    |
| src/studio                                             | Transport, arrangement, mixer, inspector, MIDI note editor and hardware input connection             |
| scripts/offline.mjs                                    | Build-time license aggregation and a content-versioned offline cache                                 |

## Sound and time

Transport uses AudioContext.currentTime. A 40 ms timer advances a sorted event cursor through a 160 ms lookahead. Each event is scheduled once per playback pass. Seeking rebuilds active sources with elapsed source offsets. Changing an arrangement during playback restarts scheduling from the cursor. Mixer-only edits ramp node parameters in place. The visual cursor reads the audio clock and never triggers notes. Channel meters read actual analyser samples. The metronome feeds the live master only.

An arrangement loop is an optional pair of beat positions and an enabled flag in project schema 1. Old projects open without a loop. The transport maps absolute audio-clock time to each pass and primes both sides of a wrap in the same lookahead window. Sources that overlap the range restart at the corresponding source offset. A source or note ends at the loop boundary, so no part of the outgoing pass spills into the next. Arbitrary cuts can click where a waveform jumps. There are no automatic fades at loop edges. WAV export renders the complete arrangement once. Microphone recording bypasses the loop to retain a continuous take. [Web Audio scheduling](https://www.w3.org/TR/2021/REC-webaudio-20210617/#dom-audiobuffersourcenode-start) · [Arrangement loop reference](https://www.ableton.com/en/manual/arrangement-view/#the-arrangement-loop)

The Loop Launcher derives its pads from arrangement audio clips. Its scheduler shares the AudioContext, mixer strips and clip gain processing with the arrangement. One audio-clock origin defines bar transitions for all lanes. Each cycle uses an absolute start and a playback rate matched to a whole number of bars. A throttled scheduler skips missed cycles and resumes at the corresponding source offset. Closing the view releases the launcher graph. [Launcher workflow](loop-launcher.md)

Launcher recording journals scheduled passes and their actual cutoff times against the shared audio clock. Finishing excludes passes that did not start and truncates any active pass. The offline renderer reuses the launcher source graph to render the dry audio before clip gain and track effects, once per distinct pass. Workers encode the result as 32-bit float WAV and compute waveform peaks. The session commits those sources and the new clips in the same save transaction. The project schema remains unchanged. [Recording a performance](loop-launcher.md#record-a-performance)

The loop catalog pairs each pack's musical duration with static WAV stems. Audition plays through the shared loop source graph. Insertion renders the same graph at project tempo into standard audio clips. The session publishes tracks, an optional pack scene and their sources together. The service worker fetches the new catalog WAVs on demand, and project audio is stored independently in IndexedDB. [Loop library](loop-library.md)

Musical positions and MIDI durations use quarter-note beats. Audio clip offsets and lengths use seconds. Moving or splitting a recording shares the underlying buffer. Trimming and tempo changes preserve the source waveform and playback rate. Export reconstructs the same channel strips and event schedule in an OfflineAudioContext and encodes interleaved PCM in a worker. Out-of-range samples saturate at the PCM boundaries. No limiter or normalization is silently applied.

Arrangement zoom changes the view scale in pixels per beat. Toolbar and keyboard zoom anchor to the visible playhead or the viewport center. Wheel and trackpad zoom anchor to the pointer, and touch zoom follows the midpoint as the fingers move. Native scrolling stays available on both axes. The touch, modifier-wheel and Safari gesture handlers are scoped to the timeline. A touchscreen pinch takes precedence over a clip or loop drag. Fit uses the arrangement, loop and marker extent so long projects can be viewed at once. [WebKit gesture events](https://developer.apple.com/documentation/webkitjs/gestureevent) · [Pointer Events touch action](https://www.w3.org/TR/pointerevents3/#the-touch-action-css-property)

Offline export keeps the scheduled source connections through completion and then releases the whole graph. Live playback disconnects sources as they end. This avoids changing the graph from callbacks while WebKit processes the render.

MIDI tracks can store a factory instrument ID. The scheduler, live keyboard and offline mix use the same voice implementation. The Signal synth retains its original triangle envelope and remains the default for older projects. Other synthesized sounds use at most four oscillator layers per note and an optional low-pass filter. The library audition uses a separate feed to the master so track mute, solo and effects do not color the preview. MIDI regions store pitches, velocities, beat offsets and durations. Seeking into a synthesized note rearticulates its envelope. Sample voices seek into the recording at the corresponding offset and use the nearest pitch within the velocity layer. A temporary performance buffer timestamps note-on and note-off through the transport and commits one editable region update on Stop.

Browser-native capture uses the default input and recorder codec. Input monitoring is off. Hardware latency compensation and sample-accurate overdubbing need separate device measurements.

Sampler capture uses the same recorder with an abort signal tied to the pad dialog. A stopped take is decoded and converted in the PCM worker into the WAV source used by the regular pad loader. This keeps the first playback and restored playback on the same encoded source. Cancelling or losing the device releases its stream and preserves the existing pad. Pad capture leaves the current transport state in place.

Audio regions can carry an optional gain in dB, a playback direction and two linear fades. Fade breakpoints use original source seconds. Trim and split preserve the shape and level inside the surviving region, including partial ramps. Reverse keeps the same source interval and exchanges the playback-facing fade ends. The live and offline graph schedules clip gain against the active source offset so seeks and loop passes start at the correct fade level. Clip gain applies before track effects. [Web Audio source and automation](https://www.w3.org/TR/2021/REC-webaudio-20210617/#AudioParam)

Peak normalization uses whole waveform buckets and checks raw samples at the clipped edges. Its −1 dBFS target applies to the transposed source peak after clip gain. Gain is limited to ±60 dB, and silent clips report an error. Reversal and pitch shifting use worker-prepared in-memory derivatives shared by source and settings. The project stores source offsets in the same units because the pitch worker retains the original frame count. Backups and IndexedDB retain the original encoded assets and region settings. [Clip tuning](clip-tuning.md)

The PCM worker estimates a source key from uniformly sampled spectral windows inside the original clip span. It analyzes channels independently and combines their pitch-class evidence. The UI stores a source key only after confirmation. The optional project key is a compatible addition to version 1 sessions and portable backups. Each clip can opt in to a transposition using the project key or its relative major or minor. [Key analysis and matching](clip-tuning.md#suggest-and-match-keys)

Track effects are optional ordered records in project schema 1. The strip sends source audio through enabled effects before the fader, pan and meter. The three-band EQ uses three native biquads. Parametric EQ validates up to eight independent bands and reuses a live biquad cascade for parameter edits. The editor measures the cascade's response with the native frequency-response method. It attaches per-channel spectrum taps to the current stage during playback. Reverb convolves a generated stereo impulse response. Saturation uses a soft-clipping transfer curve. Echo and compressor use AudioWorklet to avoid browser differences observed in feedback-cycle timing and compressor makeup gain. Native fallback sound and echo spacing can vary by browser. [Parametric EQ](parametric-eq.md)

The compressor adds six milliseconds of lookahead, rounded to samples. Live playback delays faster paths and metronome accordingly. Offline export renders the same aligned graph and removes the common lead-in. Echo tails end after estimated repeats below −60 dB of their first tap. Reverb tails include the impulse duration. Changing the chain topology during playback rebuilds the graph from the playhead. Normal parameter updates reuse existing nodes, and the reverb decay replaces its impulse response. Manual Stop clears effect tails. [Web Audio compressor model](https://www.w3.org/TR/2021/REC-webaudio-20210617/#DynamicsCompressorNode)

Filter, EQ, modulation, stereo width and hard distortion use native Web Audio stages. The gate and limiter use stereo-linked AudioWorklet processors with zero lookahead. Chorus and flanger add stereo channels even on mono input and reserve a tail up to their maximum modulated delay. Whole-chain bypass uses an optional track flag and shares the same active-effects calculation for playback, alignment and export. Factory presets materialize fresh stage IDs. User presets store settings only in local storage, while applied chains live in the session. [Track effects](effects.md)

## Project lifetime

Loop scenes are optional in project schema 1. They store one audio clip ID per selected track ID. A scene launch resolves those references and reserves one bar boundary for every affected lane. Project edits prune deleted references before committing the same undoable snapshot. Backup restore validates each reference before decoding media, and media remapping preserves track and clip IDs.

Timeline markers are optional named quarter-note positions in project schema 1. They persist independently of clips and loop ranges, and a marker beyond the last clip extends only the visible ruler. A seek navigates the studio without altering render duration.

Project schema 1 stores versioned session metadata. IndexedDB schema 3 adds a sampler kit store to the asset sizes introduced in schema 2. Upgrades add the stores without copying older audio. The storage view reads legacy sizes on demand. New audio, its size and its first referencing edit commit in one read-write transaction. Writes check the last known revision to prevent stale tabs from overwriting newer edits. Demo audio is served from the app's static assets and is excluded from the project audio total.

Sampler tracks extend schema 1 with optional pad assignments. Each assignment refers to an immutable media source and specifies a canonical percussion pitch, source offset, duration and gain. Session hydration and portable backup use the same source discovery as audio clips. Restore validates trim against the decoded source and remaps pad references before committing. The shared audio graph resolves pads before scheduling and uses source-relative offsets and the track's stereo effects and mixer.

Optional sampler tuning in project and kit schema 1 uses signed semitone and cent offsets. Tuning sets the playback-rate ratio from the total cents. The scheduler divides the selected source duration by the rate to get audible length and multiplies elapsed playback time by that rate when seeking. Arrangement and loop boundaries are enforced in audible seconds. [Web Audio playback rate](https://www.w3.org/TR/webaudio/#dom-audiobuffersourcenode-playbackrate)

Saved kits store a point-in-time copy of pad metadata and share immutable source IDs with sessions. Renaming a kit checks its revision. Loading reads a consistent kit and source snapshot, decodes it, then commits any newly referenced media with the destination edit. This preserves the load if another tab removes the kit after the read. Edits to a track and its undo history are independent of the library.

Portable kit files reuse project archive framing with their own signature. Import validates and decodes each distinct source before committing a new kit, its sources and their byte counts. The same transaction reserves a unique display name and writes new IDs for the media. [Kit format](sampler.md#transfer-a-kit)

Project entries retain their known sources even after a clip is removed, so the audio remains available for undo. Deleting a project or kit checks both stores inside the deletion transaction and removes media only when it has no saved owner. Projects and kits can reference the same audio in the storage report. The app reads only legacy media whose size it needs to report. Orphaned sources from older versions without an identifiable owner remain in storage.

Open sessions hold shared Web Locks. Before deleting, the app requests an exclusive lock and verifies the displayed revision inside the deletion transaction. A conflicting lock or newer revision aborts deletion. The studio continues to support opening and saving sessions in browsers without Web Locks. Deletion is available where the browser can check open tabs. [Web Locks API](https://www.w3.org/TR/web-locks/) · [IndexedDB transactions](https://www.w3.org/TR/IndexedDB/#transaction-construct)

Undo holds up to 100 metadata snapshots in memory. Reopening a session starts a new edit history. The save indicator advances only when storage commits. Site usage and quota are browser estimates and can include offline application files and legacy orphaned audio. [Storage Standard](https://storage.spec.whatwg.org/#dom-storagemanager-estimate)

A production studio visit installs a scoped service worker. Navigations revalidate HTML online and fall back to the installed release offline. Fingerprinted chunks, fonts, workers and demo assets use that release's precache. The worker can also resolve fingerprinted assets from a fully precached release waiting to activate. Acoustic instrument banks are cached on demand. The one-time transition from the earlier cache-first worker activates after the new precache is ready and retains older files for tabs already open. Later workers can wait for old clients to close while online navigation still gets the current HTML. User projects live in IndexedDB. Offline reopening requires a successful first online install. Browser storage can be reclaimed by the browser or user. [Service worker updates](https://web.dev/articles/service-worker-lifecycle#updating-the-service-worker)

Project starters use the existing session schema and generate fresh project, track, clip and note IDs. Before saving and activating a new starter, the session loads any sampled instruments it uses. A missing bank leaves the current project open.

The demo browser loads its arrangement definitions on demand. Selecting a demo generates a project with fresh IDs and uses the same project-opening path as a starter to prepare its instrument banks and bundled audio. The service worker precaches the browser module and the three new audio beds for offline use. [Demo projects](project-demos.md)

## Capacity and compatibility

There are no application track or project-duration caps. Each decoded channel uses four bytes per frame, approximately 22 MiB per minute for stereo at 48 kHz. A worker receives a temporary channel copy while measuring peaks or interleaving output. Clip canvases draw from shared 256-frame min/max buckets, scaled to each source's peak for visibility. Long clips use a capped drawing resolution. The ruler draws only visible bar labels. Playback cost also depends on overlapping voices and whether the browser throttles a background tab.

Export holds the whole stereo render in memory. Available RAM, browser buffer limits, and the RIFF file-size ceiling constrain long mixdowns. The PCM worker encodes 16-bit or 24-bit WAV or imports a separate MP3 encoder module on demand. Both audio formats use the same render graph and selectable sample rates. A project switch releases unused decoded media. Source blobs stay on disk until their owning sessions are removed. [Export settings](export.md) · [Portable project format](project-backups.md)

HTTPS or localhost is required for microphone capture and service workers. Input codecs depend on the browser decoder. Stereo WAV is the baseline interchange format. The engine needs Web Audio and a stereo panner, and saving needs IndexedDB. It runs without cross-origin isolation, SharedArrayBuffer, a backend or external sound services.

## Extension boundaries

Add DSP nodes to the graph with shared live/offline tests. Add new instruments behind the note-to-voice path and migrate persisted state explicitly. Evaluate Web Audio Modules 2 for plugin discovery, parameters and lifecycle before committing to a community plugin ABI. Hardware MIDI and Standard MIDI File interchange use the existing note model. Future sync or collaboration needs a separate persistence adapter and conflict model without changing the local engine's clock or requiring sign-in.
