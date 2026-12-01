# Roadmap

## Foundation

The first milestone covers local multitrack arrangement, an original demo, imported and recorded audio, synth notes, mixer controls, project restoration and stereo WAV mixdown. Eight [project starters](project-starters.md) demonstrate genre-specific arrangements with fully editable MIDI. The [changelog](../CHANGELOG.md) records shipped behavior.

## Editing and durability

Portable projects support backup and restore with embedded audio. The storage view reports saved audio size and removes closed sessions with exclusive audio. Arrangement loops and named timeline markers persist with sessions. Next, add adjustable time signatures, count-in, draggable trim handles, cross-track moves, region merge and clipboard actions and MIDI note dragging. Measure long sessions, foreground scheduling jitter, background throttling and worker memory before larger architectural changes.

## Recording and instruments

Arrangement recording supports input selection, software input gain, metering, monitoring and recording into an existing track. Next, add loop takes, comping and measured latency calibration. Extend MIDI with editable tempo maps, controller mapping, multiselection, humanize, legato, user-saved patterns, more sampled acoustic kits and arpeggiation. Extend the one-shot sampler with gate and loop trigger modes. Keep fallback input on the computer keyboard.

## Loop performance

The Loop Launcher plays arrangement audio clips with a shared bar clock, browses 56 loops across eight packs, saves scenes and captures performances as editable clips. Library loops can match the session tempo and key, audition against running pads and enter on the next bar. Next, add MIDI clip launch, pitch-preserving playback for custom pads, and performance effects.

## Mixing and output

Track FX provide eighteen processors, including a parametric EQ with a live spectrum, a compressor with external sidechain input, and two tempo-synced stages for pitched slowdown and rhythmic slice editing. Volume and pan automation apply in the arrangement, full mix and stems. The exporter supports configurable WAV and MP3 mixes and stems, with MIDI for editable notes. Add effect parameter automation, detector filtering, dynamic EQ bands, de-essing, additional reverb models, buses, sends and cancellable chunked export. Follow with time/pitch processing, loudness analysis, mastering, noise reduction and optional local separation models after CPU and memory measurements.

### Automation and input milestone

1. Store optional, sorted volume and pan points on tracks. Use one curve scheduler for arrangement playback, loop passes and offline mixdown. Preserve normal faders and old projects without points.
2. Add an automation editor beside the mixer with a curve view, playhead insertion and keyboard-editable points. Keep automation in undo history, local saves and project backups.
3. Add recording input selection, gain, peak metering and explicit headphone monitoring. Keep captured audio local and release the input on exit. Verify automation against known PCM and exercise capture with a synthetic source.

## Ecosystem

Prototype WAM compatibility and community presets, sounds and themes. Consider optional self-hosted synchronization, collaboration, desktop packaging and richer touch workflows. Every stage must preserve the static, local-first core.
