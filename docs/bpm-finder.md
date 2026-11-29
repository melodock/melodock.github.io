# BPM Finder

Open **Detect tempo** from the audio clip menu or the Inspector. Choose a tempo range if you already know the style or expected speed. Detect reads the selected part of the source audio in a local worker and lists likely tempos. Select a result or enter a BPM yourself.

- **Use as project BPM** adjusts the transport and musical grid.
- **Fit clip to project** stretches the selected audio to the existing project tempo while preserving pitch. Undo restores the previous clip. The fitted audio travels in a project backup.

An even rhythm of at least four beats gives the best results. A beat can reasonably be counted in half or double time. A narrow range can resolve that ambiguity. For an irregular recording or a section without a steady pulse, try trimming to a rhythmic passage or enter the BPM manually.

The detector measures onset changes in several frequency bands and scores repeating intervals. It samples bounded passages for long sources to keep the amount of transferred PCM predictable. The fit reuses the local pitch-preserving stretch processor, creates a separate immutable audio asset and saves it with the clip.

The clip menu follows the Detect tempo and Fit to tempo workflow described in [the FL Studio Playlist manual](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/playlist.htm).
