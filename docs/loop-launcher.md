# Loop Launcher

## Implementation plan

1. Add a studio view with one lane per audio track and one pad per arrangement audio clip. Reuse the original demo clips and local audio imports.
2. Schedule independent loop starts, switches and stops against one audio clock on the next bar. Repeat each clip for the nearest whole number of bars, with a one-bar minimum. Apply playback-rate matching and retain trim, reverse, gain, fades and track effects.
3. Show queued and playing pads in a keyboard-accessible grid, with per-lane stop and immediate Stop all. Stop the launcher when returning to the arrangement.
4. Verify simultaneous loops, replacement, tempo alignment, clipping and stop behavior with offline audio tests and browser workflows.

BandLab’s Looper provides a touch grid for triggering loop packs on mobile. Clip launch quantization is a separate reference for aligning transitions to a musical grid. Melodock takes its clips from the current project and matches their playback speed to their bar duration. [BandLab Looper](https://help.bandlab.com/hc/en-us/articles/115004496573-Using-the-Looper) · [Ableton clip launch quantization](https://www.ableton.com/en/manual/launching-clips/#clip-launch-quantization)

Save named scenes as project-local references to the chosen clip on each track. Use the same bar cue for all starts and stops in a scene. Include these references in backups and remove dead references in the same undoable edit that removes a clip. Verify the scene transition in offline audio and exercise capture, reload and restore in the studio. [Ableton scenes](https://www.ableton.com/en/manual/session-view/#tracks-and-scenes)

Capture the scheduled audio passes of a live performance and append them to their original tracks at the next free bar. Render each distinct pass before track effects so channel settings remain editable. Commit the new audio and clip placements with one undoable project edit. Verify alignment, partial passes and local restoration. [Ableton recording sessions](https://www.ableton.com/en/manual/session-view/#recording-sessions-into-the-arrangement) · [Web Audio scheduling](https://www.w3.org/TR/webaudio/#dom-audiobuffersourcenode-start)

## Use the launcher

1. Choose **Loops** in the studio toolbar. The launcher shows audio clips from the current project. Windowlight has several loops ready to play. Open the **Loop library** to preview sounds while the launcher runs. Choose **Queue after adding** to bring a new layer in on the next bar. [Loop library](loop-library.md)
2. Click or tap a pad. The first launch establishes the bar clock. Subsequent launches, changes and per-track stops queue for a bar boundary. Each track plays one pad at a time, so pads across tracks can play together.
3. Choose **Stop all** or press **Esc** to stop immediately. **Arrangement** returns to the editing workspace and stops the pads.

Tab to a pad and press Enter or Space to launch it. The launcher follows the project's tempo and track mixer and effects. Each pad repeats for the nearest whole number of bars, with a minimum of one bar. Playback rate matches that duration, so matching tempo also changes pitch. Clip trims, gain, fades and reverse settings carry into each loop. Short fades at loop edges reduce clicks.

## Save and launch scenes

- In Windowlight, try **Rain in**, **Pocket** or **Tape break**. To build your own scene, launch the pads you want and choose **Save scene**. The snapshot takes the queued pad when a change is pending and leaves out tracks queued to stop.
- Launch a scene to restart its pads together at the next available bar and stop pads on tracks it leaves out. The scene uses the current project tempo and mixer. Pads remain individually playable.
- Use the pencil next to a scene to rename or delete it. Scenes are saved locally and included in project backups. If you remove a referenced clip, it drops out of its scenes. A scene with no pads is removed. Undo from the arrangement restores the deleted clip and its scene references together.

## Record a performance

1. With the launcher stopped, choose **Record performance**. Launch a pad or a scene to begin the take. Switch, repeat and stop individual tracks as you perform.
2. Choose **Finish take**, **Stop all** or **Esc** to end the take. **Discard take** drops the recorded passes. Individual loops and packs added from the library remain saved in the arrangement.
3. The studio returns to the start of the take in the arrangement. Each pass becomes a separate clip on its original track, beginning at or after the next free bar. Undo and Redo work on the entire take, and finished takes are saved locally and included in portable backups and WAV mixdown.

The take uses the pad's tempo matching, reverse, trim and fades as performed. The app renders those settings into new audio sources and shares identical passes within each take. Each new clip keeps its gain editable. Track effects, mute, solo, volume and pan remain on their existing tracks. Capturing a take uses the launcher audio and requires no input-device permission. An unfinished take is held in memory until you finish or discard it.

## Verification

The Playwright suite launches the demo, switches and stops lanes, reopens an imported WAV pad after a reload, and exercises scene capture, rename, deletion, undo and backup restore. Performance tests record two tracks, undo and redo the take, reopen it and inspect the exported WAV. An offline render compares the launcher's output with its recorded take and checks bar alignment, reuse of identical passes and silence after the cutoff. The desktop and phone layouts were inspected at 1440 × 900 and 390 × 844.

A recorded demo take was also restored in a separate offline Chrome profile. Chrome, Firefox and WebKit decoded the 32-bit float sources with 1, 2, 4, 6 and 8 channels in a format check.

## Follow-up work

MIDI clip launch, pitch-preserving time stretch and live performance effects are roadmap items.
