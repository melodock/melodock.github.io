# Portable project backups

A `.melodock` file carries one session and every audio source referenced by its current clips. This includes microphone takes, imported files and demo audio. Multiple regions that share a source store one copy of it. Export retains the encoded source bytes. Restore decodes those bytes with the destination browser and regenerates waveform peaks.

Choose **Export → Download backup** or **Projects → Download backup** to save the file. Use **Projects → Restore backup** and select the downloaded file to add a copy of the session to the local library.

## Format version 1

| Position | Contents |
| --- | --- |
| Bytes 0–7 | ASCII magic `MDPROJ\r\n`, with literal carriage return and line feed bytes |
| Bytes 8–11 | Unsigned little-endian 32-bit manifest size in bytes |
| Following manifest bytes | UTF-8 JSON object with `archiveVersion` (1), `project` (the session schema) and `sources` (an ordered array) |
| Remainder | Concatenated original file bytes in source-table order |

Each source entry contains its clip reference `id`, its media `type` and its positive integer `size` in bytes. Every distinct audio source in the session appears exactly once. There is no padding between files. The [project types](../src/project/model.ts) define the session schema, which has its own version field.

The format uses browser Blob composition and byte-range slicing. It keeps audio payloads at their original size and avoids a compression dependency or base64 inflation. Editing software can read the manifest and extract any source by summing the preceding entries' sizes. [File API](https://www.w3.org/TR/FileAPI/#blob-section) · [Encoding Standard](https://encoding.spec.whatwg.org/)

## Restoring

The studio validates the schema and source table, decodes sources, and checks that clip ranges fit the decoded media. Byte counts catch truncation. Detecting valid-length alterations to otherwise decodable audio would require a checksum. Restore assigns a new project ID and fresh local source IDs, then commits the project and all media in one IndexedDB transaction. A failed validation, decode or save leaves the current session open. [IndexedDB transactions](https://www.w3.org/TR/IndexedDB/#transaction-construct)

Backups capture the current project, including factory instruments, sampler pad assignments, mixer settings, loop ranges, launcher scenes, markers, edit points, clip gain, fades and playback direction. They embed the original files referenced by clips and pads. Undo history, theme, device settings and unreferenced audio are outside the session snapshot. The writer assembles chunks as Blobs. Restore still needs memory for the decoded audio, waveform generation and encoded bytes during the storage transaction, and it needs enough free local storage for a new copy. The destination browser's supported audio codecs determine which source files it can restore.

## Verification

The browser suite downloads a session with edited tempo and mixer state, restores it offline in a separate profile, reloads it, and exports it again. It compares the original media bytes and project fields after remapping IDs, then checks rendered WAV samples within one 16-bit PCM step. A second workflow verifies that unreadable audio leaves the project library intact. Both workflows passed in Chrome, Firefox and WebKit.
