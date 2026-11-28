# Drum machine

Open **Add track → Drum machine** to create a one-bar Circuit Kit clip at the playhead. Select a box to add or remove a hit. The eight rows cover kick, snare, clap, closed hat, open hat, tom, crash and ride. Click the row names or use **A S D F G H J K** to audition the pads. Press **Record MIDI** or **R** to capture those pads, the computer keyboard or a connected controller.

The bar arrows navigate the clip. **Add bar** extends the pattern, and **Clear drum bar** removes the hits in that bar. Set the **Velocity** slider for new hits or enable **Edit velocity** to apply its value to existing hits. The active cells show the relative strength. Arrow keys move the focused cell. The piano-roll button opens the underlying notes for finer editing. Recorded and imported hits appear in their sixteenth-note cells without moving their onsets. Step velocity applies to the hits in that cell.

Use **Grooves** to load a starter pattern or copy and paste a bar. The **Swing** slider adjusts the sixteenth-note timing of the whole clip. [Drum grooves](drum-grooves.md)

Use the kit name to switch between **Circuit Kit**, **Warehouse Kit**, **Tape Break Kit**, **Trap Machine Kit** and **Garage Room Kit**. The first four use original electronic one-shots generated locally. Garage Room uses acoustic recordings with two dynamic layers. Live pads ring through their natural decay. Arrangement playback and offline WAV rendering cut a hit at the region or loop boundary with a short fade. Pattern edits support undo, local saving and portable backups.

MIDI channel 10 opens in Circuit Kit when an import creates a track. Dropping into an existing instrument lane uses its current kit or preset. The kits play the listed pads and their supported aliases in the common drum note map. Other imported pitches remain editable in the piano roll. MIDI exports put kits on channel 10.

## Implementation plan

1. Add original percussion voices behind the existing live and offline instrument graph.
2. Store drum patterns as ordinary MIDI notes, with 16 sixteenth-note steps per bar, per-step velocity and non-destructive undo.
3. Reuse MIDI recording and interchange. Route MIDI channel 10 to the default kit on import and export new drum tracks on that channel.
4. Verify timing and velocity in offline audio, then test the editor and persistence on desktop and mobile.

A step grid, audition controls and per-hit dynamics follow familiar drum-machine workflows. Pad numbers use the common drum map for the voices shipped here. [BandLab Drum Machine](https://help.bandlab.com/hc/en-us/articles/115002959894-Using-the-Drum-Machine) · [MIDI Association drum note map](https://midi.org/midi-ci-profile-for-default-drum-note-map)
