# Export from Melodock

Choose **Export** in the studio toolbar for the complete arrangement or **Effects → Export stem** for one track. Both audio formats are stereo and include the effects and their audible tails. The selected loop region does not change the range exported.

| Format | Settings                                  | Content                                                 |
| ------ | ----------------------------------------- | ------------------------------------------------------- |
| WAV    | 44.1 or 48 kHz, 16-bit or 24-bit PCM      | Uncompressed rendered audio                             |
| MP3    | 44.1 or 48 kHz, 128, 192, 256 or 320 kbps | Compressed rendered audio                               |
| MIDI   | Project tempo and instrument notes        | Standard MIDI file when the project contains MIDI notes |

Rendering and encoding run locally. The same offline audio graph renders WAV and MP3. WAV has the exact render length. MP3 decoders can expose short encoder delay and padding. Use WAV when you need sample-aligned stems. Mixdowns retain the whole stereo render in memory. Browser memory and RIFF file size constrain large exports.

## Save an editable backup

Choose **Export → Download backup** to save the editable project, its settings and its source audio as a single `.melodock` file. This also works for empty sessions. Open it through **Projects → Restore backup** to create a new local copy. [Project backups](project-backups.md)

## MP3 encoder

Melodock uses the unmodified ESM distribution of `@breezystack/lamejs` 1.2.7. Vite copies the module byte for byte into a separate `dist/assets/lamejs-*.js` file. The PCM worker imports that module by URL for MP3, and the service worker precaches it for offline export. Melodock's PCM conversion and MP3 adapter are separate application code.

Builds distribute the upstream notice with links to the package's exact corresponding source and the full GNU license texts. To replace or relink the encoder for self-hosting, substitute a compatible ES module exporting `Mp3Encoder` at the `dist/assets/lamejs-*.js` path in the deployed copy. A clean browser profile can verify the replacement without serving the previous cached file. For a new build, you can replace the dependency with a compatible module before building so the URL changes with its content. [Corresponding source at the npm package revision](https://github.com/gideonstele/lamejs/tree/1fb0ef5fa177413107e2e107d054a9b994e3f79c) · [LAME project](https://lame.sourceforge.io/) · [GNU LGPL v3](../public/licenses/lgpl-3.0.txt) · [GNU GPL v3](../public/licenses/gpl-3.0.txt)
