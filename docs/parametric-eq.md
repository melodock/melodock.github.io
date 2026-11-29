# Parametric EQ

Open **Effects → Add effect → Parametric EQ**. Select a numbered band in the graph or band row. Drag it horizontally to change frequency and vertically to change gain for bell and shelf shapes. Double-click the graph or choose **Add band** to create another band. There are up to eight bands. Each drag commits a single undo step. In the expanded editor, play and pause the arrangement and use the undo and redo controls without closing the graph.

| Shape               | Controls                                    |
| ------------------- | ------------------------------------------- |
| Bell                | Frequency, gain and Q                       |
| Low and high shelf  | Frequency and gain                          |
| Low and high cut    | Frequency and 12, 24, 36 or 48 dB/oct slope |
| Notch and band pass | Frequency and Q                             |

Enter frequencies from 20 Hz to 20 kHz, band gains from −24 to +24 dB and Q from 0.1 to 20 where the shape supports them. Use **Output trim** to adjust the complete stage's level. Band or rack bypass keeps settings editable. The teal response line shows the combined transfer function. The violet and blue traces show signal before and after the EQ during arrangement playback. **Spectrum** selects either trace, both or off. Track effects, bands and trim save with the project and rack presets.

## Processing

Filters are static and minimum-phase. Live and offline renders use the same series of Web Audio biquads and an output gain. Cascaded low and high cuts use Butterworth section Q values for an approximately −3 dB cutoff. The plotted response is the product of the native filter magnitudes plus output trim in dB. Each band keeps its own settings when disabled. Analysers attach only while the editor is displaying a live graph and measure channels separately before taking their maximum per frequency. Effects and stems retain resonant tails using an approximate −60 dB decay estimate. Test exports are compared against the plotted response at known frequencies. [Web Audio biquads and analyser](https://www.w3.org/TR/webaudio/#BiquadFilterNode) · [Audio EQ Cookbook](https://www.w3.org/TR/audio-eq-cookbook/)

## Implementation plan

Add an eight-band track effect that uses the same native biquad chain for live playback and offline export. Draw its transfer function on a logarithmic graph and tap the live audio on either side of the stage. Keep pointer gestures as live previews until release so a drag is one undo step. Validate the new band settings in project backups and reusable rack presets. Test the frequency response, rendered samples and browser workflow across supported engines. [FabFilter EQ workflow](https://www.fabfilter.com/help/pro-q/using/eqdisplay) · [Web Audio biquads](https://www.w3.org/TR/webaudio/#BiquadFilterNode) · [Audio EQ Cookbook](https://www.w3.org/TR/audio-eq-cookbook/)
