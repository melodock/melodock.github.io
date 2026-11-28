# Studio foundation

## Delivery plan

1. Review the editing, scheduling and persistence references in research.md. Use immutable source media and region offsets. Keep musical positions in beats and preserve the duration of recorded sound when tempo changes.
2. Produce a static, indexable landing page and an independent Vite studio entry. Give the studio an original multitrack session with local, reproducible sounds.
3. Build the versioned project model, reversible edits, native audio graph, rolling scheduler, synth and offline WAV renderer. Verify audio numerically.
4. Connect arrangement, transport, mixer, piano roll, import, microphone capture and transactional local restoration. Cache the studio for offline reopening.
5. Exercise editing and audio workflows in a browser, inspect desktop and narrow layouts, and ship repeatable checks and GitHub Pages configuration.

## Acceptance

A musician can open Night Signal, hear and seek the arrangement, import or record another part, edit a clip, change a mix or MIDI note, reload the saved project and export the result. A fresh visitor can read the home page without fetching studio code. Unsupported devices and save failures must surface actionable status.

## Verification record

Lint, strict type checking and the production build passed on 27 November 2026. All 6 Vitest checks and all 16 Playwright checks passed using the built site and fresh browser profiles. The desktop (1440 × 900) and phone (390 × 844) checks informed the waveform scale, clip label placement and narrow transport spacing. The landing page shows a capture of the running studio.

- Pure tests cover clip/source offsets, non-destructive slicing, MIDI intersections, tempo, solo/mute, waveform peaks and stereo WAV encoding.
- OfflineAudioContext tests compare first audible frame, channel values and exported PCM against a known impulse. A separate seek test exercises a trimmed source and a scheduled synth across successive scheduling windows.
- Chrome workflows cover demo playback, adding MIDI notes, synthetic microphone capture, import, dragging, splitting, trim, undo/redo, mixing, project switching, stale-tab conflicts, offline reload and WAV download.
- Chrome, Firefox and WebKit exercise native offline rendering and production WAV import, save, reload and playback. WebKit's import/restore check caught a Blob storage failure; the asset store now writes binary records.

Hardware input latency, mobile Safari on physical devices and large-session performance have not been benchmarked. The Pages workflow needs a main-branch run on GitHub for hosted deployment verification.
