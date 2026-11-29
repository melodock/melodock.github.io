# Track effects

Open **Effects** or select **FX** on a mixer channel. The rack shows the signal order from top to bottom. Select a stage to adjust it. Its power button bypasses only that stage. **Bypass chain** lets you listen to the track dry while retaining the chain and its individual bypass states. Edits support undo, saved projects and backups. **Export stem** renders the selected track through the same rack.

**Add effect** opens 16 processors across EQ and filter, dynamics, space, modulation, stereo and drive. The eight-band **Parametric EQ** shows its response and a live spectrum. [Parametric EQ](parametric-eq.md)

**Presets** opens 32 factory chains for voice, drums, keys, guitar, bass, mix processing and creative sound design. Filter by category or search for a genre, a processor or a preset name. Each row lists the processors in signal order. Applying a chain replaces the current rack as one undoable edit. Mix presets go on an audio track with a bounced group or stereo mix.

Select an effect in the rack and choose **Stage presets** to load one of its three factory settings. A stage preset keeps that effect's position and bypass state. Both kinds of preset are editable starting points. Adjust dynamics thresholds to the source level and check the output in the mix.

**Save chain** creates a reusable preset in this browser. Presets contain settings without audio. Project backups contain the effects applied to tracks.

## Implementation plan

Keep existing stage IDs and settings stable. Add native filter, modulation and stereo graphs and separate linked dynamics processors. Use the same graph for playback, audition and rendering. Build a category and preset browser around a compact chain editor. Verify signal shaping and export with deterministic audio and check the rack on wide and narrow displays.

Keep factory recipes alongside the project model and instantiate fresh stage and band IDs whenever a recipe is applied. Preserve existing saved chains. Add filters by intended source and make descriptions, genre keywords and processor names searchable. Offer settings in the selected stage alongside the track-wide browser. Verify catalog settings, offline renders, undo and saved-project reopening before release.

The effects-library and editable-preset workflow is informed by BandLab and the device-specific workflow by Ableton. The processors, chains and interface use Melodock’s own settings and layout. [BandLab effects](https://help.bandlab.com/hc/en-us/articles/115002945473-Adding-Effects) · [BandLab custom presets](https://help.bandlab.com/hc/en-us/articles/900000100726-Creating-Custom-FX-Presets) · [Ableton device presets](https://www.ableton.com/en/live-manual/11/working-with-instruments-and-effects/)

## Processing details

Chorus and flanger use opposite-phase delay modulation with no feedback loop. Phaser mixes four swept all-pass stages with the dry signal. Stereo width adjusts the side level and leaves a mono input unchanged. The limiter bounds sample peaks before the track fader. The peak limiter uses stereo-linked attenuation with a release envelope. When its worklet is unavailable, the native fallback clamps each channel independently. The noise gate passes audio through if its worklet cannot load. Limiting measures digital samples and does not measure intersample peaks.
