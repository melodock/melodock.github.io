# Clip pitch and key

Double-click a recording, imported file or factory audio clip. In **Inspector → Pitch & key**, enter a number of semitones from −12 to +12. A setting of zero plays the source pitch. Editing, splitting and fading keep the same source offsets and length. Undo restores the previous setting.

## Suggest and match keys

Set **Source key** by hand or choose **Suggest source key** to analyze the audio between the clip's trim points. Choose **Use** beside a suggested key to save it. Estimates are based on the original audio, before transposition, reversal, track effects or level changes. Percussion, isolated notes and short or ambiguous excerpts can return no result or two candidates. Changing the source key label alone keeps the sound unchanged. Tonal demo clips and newly inserted tonal factory loops carry the catalog key.

The **Match key** dropdown chooses the nearest transpose interval in the clip's major or minor mode. To reuse a target across several clips, set it under **Projects → Project key** or choose **Set as project key** from the current sounding key of a clip. Choose **Match project key** on each clip you want to transpose. When the clip and project modes differ, the target is the project's relative key. For example, a minor clip matches a G-major project as E minor. The project key is optional and travels with the backup.

## Implementation

The PCM worker samples short, Hann-windowed spectral frames spread across the clip. Transfer size is bounded to 128 channel windows. Frequency peaks contribute to a 12-note profile, with reduced weight for overtones of lower peaks. Krumhansl–Kessler profiles rank candidate keys after the worker checks for enough tonal evidence. The scanner assumes twelve-tone equal temperament near A440 and estimates the dominant key across the selected span. It can be inaccurate on detuned audio, changing keys or unconventional scales. [Gómez, Key Estimation from Polyphonic Audio](https://www.music-ir.org/mirex/abstracts/2005/gomez.pdf) · [Temperley, Key-Finding Algorithm Reconsidered](https://davidtemperley.com/wp-content/uploads/2015/11/temperley-mp99.pdf) · [BandLab AutoKey workflow](https://help.bandlab.com/hc/en-us/articles/27873717580057-Using-AutoKey)

The PCM worker performs waveform-similarity time scaling with shared alignment across channels, then resamples through a windowed-sinc filter for pitch changes. Library preview and insertion use the stretch stage without resampling, preserving the source pitch at project tempo. Triggering clips in the Loop Launcher still adapts arbitrary clip lengths to the next whole bar with playback-rate conversion. Large shifts or extreme tempo changes can soften transients or alter timbre. Prepared clips take extra memory and release it when the original source leaves the active workspace. [WSOLA reference](https://sps.ewi.tudelft.nl/Education/courses/ee4c03/assignments/audio_lpc/roelands93icassp.pdf)

Projects and portable backups retain the original encoded source plus the optional semitone and source-key settings. Pitch and reverse variants are prepared before playback or restoration and are shared by the waveform, arrangement and WAV rendering paths.
