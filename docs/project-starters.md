# Project starters

In **Projects → Browse starters**, choose a style and create a separate local project. Each starter opens with four bars of editable MIDI, an initial mix and an **Opening** and **Variation** marker. Play it, change its notes or sounds, and save or export it like any other session. Each creation gets fresh IDs, so it can coexist with another copy and with the project you just left.

| Starter       | Style      | BPM | Key     |
| ------------- | ---------- | --: | ------- |
| Midnight Tape | Lo-fi      |  78 | D minor |
| Glass Signal  | Trap       | 144 | F minor |
| Pressure Drop | Dubstep    | 140 | E minor |
| After Hours   | Soul / R&B |  92 | A minor |
| Side Street   | Hip-hop    |  94 | C minor |
| Daylight Hook | Pop        | 116 | G major |
| Garage Run    | Rock       | 124 | E minor |
| Cedar Trail   | Folk       | 104 | G major |

Starters with sampled sounds download the required factory banks the first time. The installed studio can use cached banks on future offline visits. The synthesized starters work offline once the studio itself has been cached.

## Implementation plan

Author original note patterns with the existing factory sounds. Materialize the parts as normal tracks and MIDI clips, and prepare any recorded banks before switching projects. Reuse local saves, backups and the common live and offline engine. Verify creation, edit history, reload, WAV output and offline behavior through the studio.
