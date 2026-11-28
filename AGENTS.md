# Melodock engineering guidelines

- Start with README.md, docs/architecture.md and docs/milestone.md. Check the current roadmap before presenting a feature as implemented.
- Use the local `git` and `gh` CLI for repository work. Commit and push requested changes directly to the appropriate branch. Open a pull request only when explicitly asked.
- Keep the public page statically readable. Import audio code from the studio entry or an on-demand module. Deploy only the static dist directory.
- Audio code must run independently of React. Use the audio clock for sound and animation frames for presentation. Preserve offset, duration, pan and gain semantics in live and offline paths.
- Keep source blobs immutable. Edit regions and notes through the project model and retain undo behavior. Store a new asset and its referencing project atomically. Version or migrate project-format changes.
- Request microphone access on an explicit recording gesture. Release devices on every exit path. Never send personal media over the network automatically.
- Reuse original generated fixtures and retain licenses. Update docs/assets.md and production notices for new media, fonts or runtime dependencies.
- Run pnpm lint, pnpm typecheck, pnpm test and pnpm build. Build before running pnpm test:e2e because workflow tests use the production preview. Inspect waveform and timeline interactions on wide and narrow screens for layout changes.
- Record substantive design decisions and honest limitations. Separate verification using a simulated capture device from physical-interface testing.
