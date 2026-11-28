# Factory instrument library

The instrument library ships with 52 instruments and kits in ten categories. Open it from **Add track → Instrument track** or click the currently assigned instrument in the **Piano roll**. Combine search, family, genre and the **Recorded**, **Synths** or **Drum kits** filters. Preview a short phrase, add a new track or load the sound onto the current one. Switching a track's sound preserves its name, notes and mixer settings, and supports undo and redo.

The library contains 30 synthesis patches, four procedural drum kits and 18 recorded banks, including the Garage Room acoustic kit. The banks become available offline after their first use in the installed studio. Projects and backups carry the factory ID as metadata. Keep published IDs stable and introduce a new ID for a substantially changed sound, since timelines use those IDs during rendering. [MIDI performance](midi-recording.md) · [Recording sources](assets.md)

## Implementation plan

1. Define factory presets with permanent IDs, categories and synthesis settings. Keep the existing Signal synth as the default for sessions without an instrument ID.
2. Use one native Web Audio voice path for MIDI playback, keyboard audition and offline rendering. Keep the metronome independent of track presets.
3. Let musicians search, filter and preview the library before creating a track or changing the instrument on an existing MIDI track. Store assignments in project metadata and include them in undo, local saves and backups.
4. Check the browser workflow and compare offline renders for note timing, gain, and differences in timbre.

The browser borrows the category and preset browsing workflow from Nexus and the searchable descriptions and audition workflow from Omnisphere. Melodock ships original synth patches alongside open sample banks. [reFX Nexus manual](https://refx.com/nexus/manual/2) · [Spectrasonics Omnisphere browser manual](https://support.spectrasonics.net/manual/Omnisphere/browser/all.htm)

## Verification

Offline render checks cover note onset, audible energy and note tails for the recorded instruments. They compare the soft and strong sources at layered pitches and confirm velocity scaling at single-layer pitches. The browser workflows cover audition, recording from the computer keyboard, offline reopening and WAV export.

## Genre expansion

Genre filters group complementary sounds for Lo-fi, Trap, Dubstep, Soul, R&B, Hip-hop, Pop, Rock, Folk and Funk. Sounds can appear in multiple styles, and search recognizes common variants such as `lofi`, `hip hop` and `rnb`.

Deep 808 and Knock 808 use an initial pitch drop before settling to the MIDI note. The dubstep voices use detuned oscillators or resonant filters modulated at fixed per-preset rates. When seeking into a note, the pitch drop and filter modulation start at the elapsed position. The Garage Room kit uses the same MIDI pad map as the other factory kits and its voices stop at arrangement boundaries. Recorded instruments retain the natural duration of the bank sample.
