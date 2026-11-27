# Standard MIDI files

Use **Add track → Import MIDI** to place .mid or .midi files at the playhead, or drop them onto the arrangement. A single-channel part dropped onto an instrument lane joins that track. Imports with multiple parts create individual tracks. Each batch is one undoable edit. Melodic tracks start with Signal synth. Channel 10 uses Circuit Kit. You can change sounds in the instrument library.

The importer accepts MIDI 1.0 formats 0 and 1 with ticks per quarter note. It preserves leading rests, note pitch, position and velocity, uses the track name when available, and turns sustain into longer notes. The piano roll can edit the full MIDI note range. New instrument tracks retain the source channel and initial program for later export. An empty session adopts the first file’s starting tempo within the studio’s tempo range. A session with tracks keeps its tempo. Later tempo events, meter, controller automation and program changes remain outside the single-tempo note model. The studio indicates when source tempo changes or a different source tempo affect playback.

Use **Projects → Export MIDI** for all MIDI tracks, or **Inspector → Export track MIDI** for the selected track. Export writes format 1 at 960 ticks per quarter note and includes the session tempo and 4/4 meter. Track exports retain their placement relative to the start of the arrangement. MIDI carries note events and track metadata. Use WAV for rendered instrument sounds and effects, or a MeloDock backup for the editable project and its assigned sounds.

MIDI 1.0 note-off events identify a pitch and channel. For overlapping repetitions of the same pitch on the same channel, import pairs the earliest held onset with the next note-off. Different pitches and channels retain independent timing.

## Implementation plan

1. Support MIDI 1.0 Standard MIDI File formats 0 and 1 with quarter-note timing and bounded chunk reads. Validate complete input before editing the project.
2. Map track/channel groups to editable MIDI clips. Preserve note timing, velocity, the source channel and the initial program. Resolve sustain into editable note lengths.
3. Export the whole arrangement or individual MIDI tracks as format 1 with a conductor track and the project tempo.
4. Verify interchange with binary fixtures, project undo/redo, offline reload, and playback in the production studio.

The adapter uses the documented chunk, event and variable-length quantity formats. The project stores a single BPM, instrument ID and editable notes. A small native reader and writer avoid bringing a second sequencer model into the studio. [MIDI Association Standard MIDI Files](https://midi.org/standard-midi-files)
