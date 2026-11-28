# Loop Launcher

## Implementation plan

1. Add a studio view with one lane per audio track and one pad per arrangement audio clip. Reuse the original demo clips and local audio imports.
2. Schedule independent loop starts, switches and stops against one audio clock on the next bar. Repeat each clip for the nearest whole number of bars, with a one-bar minimum. Apply playback-rate matching and retain trim, reverse, gain, fades and track effects.
3. Show queued and playing pads in a keyboard-accessible grid, with per-lane stop and immediate Stop all. Stop the launcher when returning to the arrangement.
4. Verify simultaneous loops, replacement, tempo alignment, clipping and stop behavior with offline audio tests and browser workflows.

BandLab’s Looper provides a touch grid for triggering loop packs on mobile. Clip launch quantization is a separate reference for aligning transitions to a musical grid. MeloDock takes its clips from the current project and matches their playback speed to their bar duration. [BandLab Looper](https://help.bandlab.com/hc/en-us/articles/115004496573-Using-the-Looper) · [Ableton clip launch quantization](https://www.ableton.com/en/manual/launching-clips/#clip-launch-quantization)

## Use the launcher

1. Choose **Loops** in the studio toolbar. The launcher shows audio clips from the current project. Night Signal has several loops ready to play. To use other sounds, import audio in the arrangement.
2. Click or tap a pad. The first launch establishes the bar clock. Subsequent launches, changes and per-track stops queue for a bar boundary. Each track plays one pad at a time, so pads across tracks can play together.
3. Choose **Stop all** or press **Esc** to stop immediately. **Arrangement** returns to the editing workspace and stops the pads.

Tab to a pad and press Enter or Space to launch it. The launcher follows the project's tempo and track mixer and effects. Each pad repeats for the nearest whole number of bars, with a minimum of one bar. Playback rate matches that duration, so matching tempo also changes pitch. Clip trims, gain, fades and reverse settings carry into each loop. Short fades at loop edges reduce clicks.

## Verification

The Playwright suite launches the demo, switches and stops lanes, and reopens an imported WAV pad after a reload. An offline render checks the actual samples around bar transitions for clip trim and gain, simultaneous stereo lanes, fade scaling, silence after a stop and repeat timing. The desktop and phone layouts were inspected at 1440 × 900 and 390 × 844.

## Follow-up work

Scene launches, a dedicated loop-pack library, MIDI clip launch, pitch-preserving time stretch, live performance effects and recording a launcher performance to the arrangement are roadmap items.
