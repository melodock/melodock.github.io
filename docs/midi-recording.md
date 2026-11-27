# MIDI performance and acoustic instruments

Select an instrument track, position the playhead and press **R** or **Record MIDI** in the transport. The piano roll opens and the arrangement plays while you record. Play `A W S E D F T G Y H U J K` or use the on-screen piano keys. Press **R**, **Stop** or **Finish MIDI recording** to keep the take. The piano roll can edit or quantize the result after recording.

The app reads the audio-clock position on note-on and note-off and stores the timing in beats. Overlapping keys keep independent durations, and Stop closes any held notes. The take overdubs into a MIDI region under the cue, preferring the selected one, and extends it when necessary. A cue outside existing regions creates a new MIDI clip on the selected track. The finished performance becomes one undoable edit. Recording plays through the arrangement once and leaves the loop setting available for later playback.

Concert Upright, Classical Nylon and Acoustic Steel come from recorded instruments. Each uses two velocity layers and multiple sampled pitches. The engine retunes the nearest sample in the selected layer and uses the same recordings for audition, timeline playback, and WAV export. Notes held beyond the recorded decay run out naturally. Computer-key input uses the current editor velocity. A physical controller supplies its own velocity and sustain. [Hardware MIDI input](midi-input.md)

Acoustic banks load on demand from the same site. After using a sound online in the installed studio, its bank is available from the offline cache. A bank absent from that cache requires an initial online load. The editable project stores the instrument ID and MIDI notes. [Recording attribution](assets.md)
