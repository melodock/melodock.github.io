# Sampler

## Implementation plan

1. Reuse the eight percussion pads and the existing step editor for a Sampler track. Support local file assignment, replacement, audition, removal, trim and level per pad.
2. Store pad edits as project metadata with immutable source blobs. Use the same asset references for autosave, backup, restore, storage accounting and undo.
3. Schedule one-shots on the audio clock through the existing mixer. Use the same audio sources for pad audition, arrangement playback and offline export.
4. Verify keyboard recording, trim, timing, gain, stereo output, backup portability and offline reopen across the supported browsers.

The BandLab Sampler guide describes assigning, auditioning and editing audio on pads. MeloDock uses its existing percussion map so the same notes work with imported drum patterns and MIDI controllers. The Web Audio specification defines scheduled buffer offsets and playback durations. [BandLab Sampler guide](https://help.bandlab.com/hc/en-us/articles/4403006058009-Using-the-Sampler) · [Web Audio source scheduling](https://www.w3.org/TR/webaudio/#dom-audiobuffersourcenode-start)

### Direct pad recording

1. Add explicit Record, Stop and use, and Discard actions to the existing pad dialog.
2. Reuse browser-native capture and release its tracks on stop, permission cancellation, dialog dismissal or device failure.
3. Encode the finalized take as PCM WAV with the existing worker. Commit the audio and a single undoable pad assignment together. Keep the previous assignment if the take is discarded or fails.
4. Verify microphone release, replacement, undo, keyboard playback, backup and offline reopening with simulated inputs.

### Reusable kits

1. Add a local kit library that saves pad assignments, trim and gain with a user-chosen name.
2. Use a new IndexedDB store for kit metadata. Share immutable media with projects and retain it until all saved owners are removed.
3. Load a kit into the active sampler as one undoable edit. Keep the kit independent of subsequent track edits, and validate storage revisions before changing library entries.
4. Verify saving, applying and deleting kits offline, including source preservation after the originating session is removed.

The BandLab workflow exposes saved sampler kits across projects. MeloDock stores its kit library in the same local database as projects. Transactions coordinate asset ownership when a project or kit is deleted. [BandLab Sampler guide](https://help.bandlab.com/hc/en-us/articles/4403006058009-Using-the-Sampler) · [IndexedDB transactions](https://www.w3.org/TR/IndexedDB/#transaction-construct)

### Portable kit files

1. Reuse the project archive framing with a separate kit signature and a versioned manifest containing pad settings and source bytes.
2. Validate the manifest, source table and decoded trim ranges before importing. Assign fresh local IDs and commit the kit, sources and sizes together.
3. Expose download and import in the kit library. Import a separate copy with a unique name when the library already contains that name.
4. Verify byte preservation, malformed-file rejection, offline transfer between browser profiles and playable output after import. [File API](https://www.w3.org/TR/FileAPI/#blob-section)

### Per-pad tuning

1. Store optional semitone and cent offsets with each pad. Treat older project and kit assignments as zero tuning.
2. Convert tuning to a playback-rate ratio. Keep trims in source seconds and use audible seconds for scheduling, loop boundaries and fades.
3. Add undoable tuning fields and a one-shot duration readout to the pad editor. Carry tuning through local kits, project backups and portable kit files.
4. Verify positive and negative tuning, seek offsets, boundaries and exports across browser engines. [Sampler editing reference](https://help.bandlab.com/hc/en-us/articles/4403006058009-Using-the-Sampler) · [Web Audio source playback](https://www.w3.org/TR/webaudio/#AudioBufferSourceNode)

## Use it in the studio

1. Choose **Add track → Sampler**. Open **Samples** or click an empty pad in the step editor.
2. Select a pad and choose **Load sample**, or drop a single audio file onto its slot in the dialog. WAV is the baseline format. Other audio formats depend on the browser decoder.
3. Use **Audition** to hear the sample through the track. Set **Start (s)**, **End (s)** or **Gain (dB)** and press Enter. The waveform displays the selected slice. **Replace** loads a new source, and **Clear** removes the assignment. Undo and redo are available after closing the dialog.
4. Close the dialog and toggle steps or play the pads with **A S D F G H J K**. Use **Record MIDI** to capture a performance from keys, pads or a connected MIDI controller. The existing groove presets, swing and velocity controls work with loaded pads.
5. **Download backup** embeds the original files and pad settings. **Export WAV** and **Export stem** render the samples through the mixer. A Standard MIDI File carries the percussion notes on channel 10. Use a MeloDock backup to transfer the assigned sounds.

### Record a sample

Select a pad in **Samples** and choose its microphone button. Allow microphone access if prompted. The dialog shows the active pad and elapsed time. **Stop and use** assigns the take to the pad for immediate audition, trim and sequencing. **Discard** or closing the dialog ends the take and preserves the previous assignment. After saving a replacement, close the dialog and use **Undo** to recover the preceding sample.

Recording uses the browser's default input on HTTPS or localhost. The take uses the browser recorder codec during capture and becomes a 16-bit PCM WAV source before it enters the project. Input monitoring is off. Pad recordings share the same browser memory and storage as imported audio and travel with local backups. [MediaStream Recording](https://www.w3.org/TR/mediastream-recording/) · [Media track lifetime](https://www.w3.org/TR/mediacapture-streams/#dom-mediastreamtrack-stop)

### Tune a pad

Set **Pitch (semitones)** to transpose a pad by up to two octaves in either direction. Use **Fine (cents)** for adjustments up to 99 cents in either direction. Press Enter to commit a value and **Audition** to hear it. Tuning adjusts playback speed and duration. **Start (s)** and **End (s)** refer to the original audio and **One-shot length** shows the tuned duration.

Tuning applies to the pads, keyboard and MIDI input, arrangement playback and audio export. It travels with saved kits and project backups. Older archives with no tuning values use zero semitones and zero cents.

### Save and reuse a kit

Open **Kits** on a sampler track, enter a name and choose **Save kit**. The kit captures the samples, their pad positions, trim and gain at the time of saving. You can rename or delete it from the library.

Open **Kits** on another sampler track and choose **Use kit**. This replaces that track’s pad assignments in one undoable edit. Its MIDI sequence, mixer and effects remain in place. The library is available offline in the same browser. A project backup contains the samples and assignments used by that project.

### Transfer a kit

Choose the download button in a saved kit’s row to get a `.melokit` file. In the destination studio, open **Sampler → Kits → Import kit** and select the file. **Use kit** applies the imported kit to the selected track. If the library already has that name, import adds a numbered copy. Import and export work offline once the studio has finished its first online setup.

Each file includes the kit name, pad positions, trims, gain, tuning and the original audio. The destination browser must support the audio in the file and have enough local storage. WAV is the baseline format for exchange.

Kit files start with the eight-byte signature `MDKITS\r\n`, a little-endian 32-bit manifest length, and a UTF-8 JSON manifest. Version 1 uses `archiveVersion`, `kit` with `name` and `pads`, and a `sources` table containing the ID, MIME type and byte length of each source. The original audio follows in table order. Multiple pads can use one source. Import validates the source table and the pad boundaries against decoded audio, then assigns local IDs and stores the kit and audio in one transaction.

| Pad | Keyboard | MIDI note |
| --- | --- | --- |
| Kick | A | 36 |
| Snare | S | 38 |
| Clap | D | 39 |
| Closed hat | F | 42 |
| Open hat | G | 46 |
| Tom | H | 45 |
| Crash | J | 49 |
| Ride | K | 51 |

## Playback and storage

Each pad triggers a polyphonic one-shot that plays past note-off. The arrangement caps it at the MIDI clip end or the active loop boundary. Seeking into a hit starts at the matching source offset. Short ramps at the playback edges reduce clicks when trimming or seeking. Empty pads can have sequenced notes ready for a later sample assignment.

Sessions keep the original encoded file in IndexedDB and store the pad's source reference, trim and gain with the track. Switching instruments retains the pad setup so you can choose Sampler again on the same track. Offline reopening uses the same local files. Decode memory and browser storage are shared with audio tracks.

Each sampler track has eight slots. Additional trigger modes are follow-up work.

## Verification

Chrome, Firefox and WebKit exercise file selection, drag-and-drop, an unreadable replacement, pad removal and undo, keyboard recording, WAV export, offline reopen and restore in a separate profile. Render tests compare sample onset, stereo placement through effects, velocity and gain, trim limits and seek offsets. Backup tests compare the embedded bytes against the original files. The pad dialog and step grid were inspected at 1440 × 900 and 390 × 844.

Pad recording tests feed a generated audio signal into each browser's native recorder. They check WAV data, release of the input, undo and redo, an audible mix, offline reopening, permission denial, dismissal while permission is pending, discard and device interruption. The active recording and finished waveform were also inspected at both viewport sizes in Chrome using its simulated microphone.

Kit library tests exercise the schema upgrade, named snapshots, renaming, project and kit deletion, offline loading, undo and redo, and a mixdown with the saved pad trim and gain. A two-tab test confirms that a kit load can finish after the last saved copy of that kit has been removed. The kit dialog was inspected at desktop and phone sizes.

Portable kit tests download a kit and import it twice in an offline, separate profile. They check unique names, remapped source IDs, byte-identical media, rejection of an out-of-range pad, and the rendered gain and trim after reload. Archive tests also cover file signatures, missing audio, trailing bytes, duplicated pads and shared sources.

A kit recorded through Chrome’s simulated microphone was imported offline and rendered as audible WAV audio in Firefox and WebKit. The download and import controls were inspected at desktop and phone sizes.

Tuning tests measure the rendered frequency of a 220 Hz source transposed up and down by an octave plus 50 cents. They verify source trim, seek offsets, clip and loop boundaries, and WAV output after an offline kit transfer. Audition and undo/redo were also checked in Chrome at desktop and phone sizes.
