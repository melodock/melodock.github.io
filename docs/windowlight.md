# Windowlight

Windowlight is the default demo at 76 BPM in F minor. It has six sections in 20 measures, with a soft introduction, swung pocket, melodic refrain, tape break, reprise and short outro. Open a new copy from **Projects → Browse demos → Windowlight**. A normal visit restores the last session. Night Signal is also in the demos, available to blank profiles at `/studio/?demo=night-signal` and available as a pack in the Loop Library.

## Explore the project

- **Tape drums** uses the Tape Break kit with editable notes, swing, accented hits and ghost snares. Its separate **Soft kick** audio lane is the detector for the **Upright bass** compressor.
- **Tape piano** plays rolled chords. **Soft upright** plays a sparse melody on recorded piano, and **Soft strings** layers quiet sustained notes in the refrain and reprise.
- **Tape chops** uses pitch shift, reverse and fades on source-relative clips. **Chop pads** plays trimmed, independently tuned parts of the same source in the sampler. Save the pads as a portable kit to reuse them.
- **Window room** is a synthesized stereo rain and crackle bed. Parametric EQ, room reverb, echo, chorus, saturation, filtering and stereo width shape the mix.
- Use **Markers** to jump to a section, or turn on **Loop playback** to repeat the stored four-bar pocket. In **Loops**, try **Rain in**, **Pocket** and **Tape break** with the arranger stopped.
- Export the full mix or a stem in WAV or MP3, the editable notes in MIDI or the project and its audio sources as a backup.

## Rebuild

Generate the dry sources with `python3 scripts/generate-windowlight.py`. Install Chromium with `pnpm exec playwright install chromium` and run `node scripts/render-windowlight.mjs` from the repository root. The renderer uses the production audio graph to make the landing MP3 excerpt and its waveform peaks. Pass a path as the first argument to save a full stereo MP3 as well. The excerpt starts at the refrain in bar seven and uses short fades at both ends.

The offline install includes the three sources and the two sampled instrument banks used in the arrangement. Other sample banks still load on demand. [Asset credits](assets.md)
