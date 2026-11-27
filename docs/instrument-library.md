# Factory instrument library

The instrument library ships with 23 instruments and kits in seven categories. Open it from **Add track → Instrument track** or click the currently assigned instrument in the **Piano roll**. Search names, categories and descriptions, then preview a short phrase. Add a new track or load the sound onto the current one. Switching a track's sound preserves its name, notes and mixer settings, and supports undo and redo.

Eighteen patches use oscillator synthesis. Concert Upright, Classical Nylon and Acoustic Steel use recordings. Circuit Kit and Warehouse Kit use original procedural percussion. The acoustic banks become available offline after their first use in the installed studio. Projects and backups carry the factory ID as metadata. Keep published IDs stable and introduce a new ID for a substantially changed sound, since timelines use those IDs during rendering. [MIDI performance and acoustic instruments](midi-recording.md)

## Implementation plan

1. Define factory presets with permanent IDs, categories and synthesis settings. Keep the existing Signal synth as the default for sessions without an instrument ID.
2. Use one native Web Audio voice path for MIDI playback, keyboard audition and offline rendering. Keep the metronome independent of track presets.
3. Let musicians search, filter and preview the library before creating a track or changing the instrument on an existing MIDI track. Store assignments in project metadata and include them in undo, local saves and backups.
4. Check the browser workflow and compare offline renders for note timing, gain, and differences in timbre.

The browser borrows the category and preset browsing workflow from Nexus and the searchable descriptions and audition workflow from Omnisphere. MeloDock creates its own sounds from oscillator layers, filters and envelopes. [reFX Nexus manual](https://refx.com/nexus/manual/2) · [Spectrasonics Omnisphere browser manual](https://support.spectrasonics.net/manual/Omnisphere/browser/all.htm)
