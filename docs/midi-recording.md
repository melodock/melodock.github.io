# MIDI performance and acoustic instruments

Select an instrument track, position the playhead and press **R** or **Record MIDI** in the transport. The piano roll opens and the arrangement plays while you record. Play `A W S E D F T G Y H U J K` or use the on-screen piano keys. Press **R**, **Stop** or **Finish MIDI recording** to keep the take. The piano roll can edit or quantize the result after recording.

The computer keyboard follows the selected instrument even with a collapsed editor or the mixer open. The letters correspond to physical QWERTY positions across keyboard layouts. Drum tracks use `A S D F G H J K` in pad mode. An empty bass clip opens at C2. Use the Piano Roll octave buttons to change the range.

The app reads the audio-clock position on note-on and note-off and stores the timing in beats. Overlapping keys keep independent durations, and Stop closes any held notes. The take overdubs into a MIDI region under the cue, preferring the selected one, and extends it when necessary. A cue outside existing regions creates a new MIDI clip on the selected track. The finished performance becomes one undoable edit. Recording plays through the arrangement once and leaves the loop setting available for later playback.

The recorded banks use multiple sampled pitches. The engine retunes the nearest sampled pitch and picks a velocity layer where the source provides one. The same recordings play in audition, timeline playback and WAV export. Sustained notes end when the recording runs out. Computer-key input uses the current editor velocity. A physical controller supplies its own velocity and sustain. [Factory instrument library](instrument-library.md) · [Hardware MIDI input](midi-input.md)

Acoustic banks load on demand from the same site. After using a sound online in the installed studio, its bank is available from the offline cache. A bank absent from that cache requires an initial online load. The editable project stores the instrument ID and MIDI notes. [Recording attribution](assets.md)
