# Drum grooves

Open **Grooves** in the drum machine to load **Four on the Floor**, **Half Time**, **Broken Beat** or **Ride Pocket**. Loading a starter pattern replaces the selected bar. **Copy bar** captures the selected bar's timing and velocity and **Paste bar** places those hits in the current bar, even on another drum track. Pasting and loading each support one-step undo. The bar clipboard lasts for the studio visit. The four patterns are original MIDI sequences and use the current kit and swing.

**Swing** applies to all bars of the selected clip. At 50% the sixteenths are even. At 75% the second step of each pair starts three-quarters of the way through the pair. The clip length and half-beat boundaries stay fixed. A partial pair is normalized to the end of its clip. The drum grid keeps straight step positions, and the timeline, live playback, WAV rendering and MIDI exports use the timing you hear. Recording into a swung clip preserves performed onsets by converting them back to the editable step grid.

The project keeps swing as a separate value in the clip metadata and includes it in portable backups. An aligned split keeps the setting in both results. A trim or split through a swung pair writes the heard timing into the resulting notes so their positions stay aligned to the cut. Undo restores the clip and its original setting.

## Implementation plan

1. Save swing on the MIDI clip. Keep straight step positions in the editor and use one beat transformation for playback, MIDI export and visual note positions.
2. Keep performed timing when overdubbing a swung clip. Preserve audible timing at arbitrary trim and split boundaries.
3. Add original starter patterns and a bar clipboard with one undoable edit per paste or load.
4. Verify the beat mapping, live recording, saved projects, and offline audio and MIDI timing.

Melodock uses the familiar sixteenth-note shuffle and clip-local groove controls. [BandLab Drum Machine](https://help.bandlab.com/hc/en-us/articles/115002959894-Using-the-Drum-Machine) · [Ableton groove workflow](https://www.ableton.com/en/live-manual/12/using-grooves/)
