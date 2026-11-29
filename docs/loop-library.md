# Loop library

## Implementation plan

1. Catalogue the Night Signal stems and generate two original packs with their own arrangements, keys and tempos. Keep the Python generator reproducible and fetch the new WAVs on demand.
2. Add search and pack and instrument filters in the Loop Launcher. Audition the whole loop at project tempo with one active preview.
3. Insert a loop or an aligned pack on new tracks at the bar containing the playhead. Keep the pack's bar lengths by matching playback speed, and create a launcher scene when importing a whole pack. Store the audio with its clips in one undoable edit.
4. Verify timing, sample levels, undo, save and offline reopening against a production build and inspect the library at desktop and phone widths.

Preview and direct insertion follow the workflow documented by BandLab Sounds. Melodock has its own locally served catalog and matched-stem packs. [BandLab Sounds](https://help.bandlab.com/hc/en-us/articles/360018942593-BandLab-Sounds)

## Browse and add loops

Open **Loops → Loop library**. Search by name, style, tempo or original key, or filter by pack and sound. The play button auditions one full loop at the project's BPM. Stop it with the same button, choose another sound or close the library.

- **Add** next to a loop creates one audio track. **Add pack** brings in the four aligned stems as separate tracks and creates a scene with the pack's name. A single undo step removes the whole pack.
- New clips start at the bar containing the arrangement playhead and keep the pack’s four-bar length. The worker stretches the audio to the project tempo while preserving pitch. Tonal clips carry the pack’s source key so the Inspector can transpose them to match another part.
- Opening the library stops the launcher. Close the library to trigger a newly added pad or scene.

The initial catalog includes three original four-bar packs.

| Pack         | Original tempo | Original key | Style                   |
| ------------ | -------------: | ------------ | ----------------------- |
| Night Signal |        108 BPM | D minor      | Downtempo electronic    |
| Pulse Grid   |        124 BPM | C minor      | Four-on-the-floor house |
| Dusk Tape    |         86 BPM | A minor      | Laid-back broken beats  |

New pack files download only when auditioned or added. The offline app cache can reuse previously loaded WAVs until it is replaced. Added audio stays in the project, works offline and travels in a portable backup. [Asset provenance and regeneration](assets.md#loop-packs)

## Verification

The browser workflow auditions a loop at a different tempo, adds an individual loop and then a pack, launches the resulting scene, and removes and restores the pack with Undo and Redo. It verifies four-bar lengths in the backup, checks the timing and audible samples in a WAV mixdown, and reopens the project offline. A simulated missing stem checks that the import leaves no partial tracks or scene. The library layout was inspected at 1440 × 900 and 390 × 844.
