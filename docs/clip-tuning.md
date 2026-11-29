# Clip pitch and key

Double-click a recording, imported file or factory audio clip. In **Inspector → Pitch & key**, enter a number of semitones from −12 to +12. A setting of zero plays the source pitch. Editing, splitting and fading keep the same source offsets and length. Undo restores the previous setting.

Set **Source key** when you know the original key. The **Match key** dropdown chooses the nearest transpose interval in the same major or minor mode. Tonal Night Signal demo clips in new sessions and newly inserted tonal factory loops carry the catalog key. You can assign a known source key to an earlier clip or a recording. Source-key labels describe audio and do not analyze it. Transposition shifts every pitch together and preserves the mode.

The PCM worker performs waveform-similarity time scaling with shared alignment across channels, then resamples through a windowed-sinc filter for pitch changes. Library preview and insertion use the stretch stage without resampling, preserving the source pitch at project tempo. Triggering clips in the Loop Launcher still adapts arbitrary clip lengths to the next whole bar with playback-rate conversion. Large shifts or extreme tempo changes can soften transients or alter timbre. Prepared clips take extra memory and release it when the original source leaves the active workspace. [WSOLA reference](https://sps.ewi.tudelft.nl/Education/courses/ee4c03/assignments/audio_lpc/roelands93icassp.pdf)

Projects and portable backups retain the original encoded source plus the optional semitone and source-key settings. Pitch and reverse variants are prepared before playback or restoration and are shared by the waveform, arrangement and WAV rendering paths.
