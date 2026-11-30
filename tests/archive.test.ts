import { describe, expect, it } from 'vitest'
import { makeEffect, pruneSidechains } from '../src/project/effects'
import { cloneEffectChain } from '../src/project/effect-presets'
import { readBackup, readKitArchive, writeBackup, writeKitArchive } from '../src/project/archive'
import {
  makeTrack,
  midiClip,
  newProject,
  sourceIds,
  type KitPreset,
  type Project,
} from '../src/project/model'

const source = new Blob([new Uint8Array([0, 255, 2, 3])], { type: 'audio/wav' })
function session() {
  const project = newProject()
  project.name = 'Session électro 音楽'
  project.musicalKey = 'E♭ minor'
  project.loop = { start: 4, end: 8, enabled: false }
  project.markers = [{ id: 'cue', name: 'Bridge', beat: 16.25 }]
  const track = makeTrack('audio', 'Drums', 0)
  track.effects = [makeEffect('compressor'), makeEffect('delay')]
  track.clips = [0, 4].map((start) => ({
    id: String(start),
    kind: 'audio',
    start,
    name: 'Break',
    asset: 'original',
    offset: 0.5,
    seconds: 1,
    gainDb: -4,
    reversed: true,
    fades: { low: { start: 0.5, end: 0.6 }, high: { start: 1.1, end: 1.2 } },
  }))
  project.loopScenes = [
    { id: 'group', name: 'Improv · بداهه', pads: [{ trackId: track.id, clipId: '0' }] },
  ]
  const midi = makeTrack('midi', 'Synth', 1)
  const phrase = midiClip(1)
  phrase.swing = 67
  phrase.notes.push({ id: 'note', beat: 0, pitch: 60, velocity: 0.6, length: 2 })
  midi.clips.push(phrase)
  project.tracks.push(track, midi)
  return project
}

function manualBackup(project: unknown, sources: unknown, archiveVersion = 1) {
  const data = new TextEncoder().encode(JSON.stringify({ archiveVersion, project, sources }))
  const header = new Uint8Array(12)
  header.set(new TextEncoder().encode('MDPROJ\r\n'))
  new DataView(header.buffer).setUint32(8, data.byteLength, true)
  return new Blob([header, data, source])
}

const sourceIndex = [{ id: 'original', size: source.size, type: source.type }]

describe('portable sampler kits', () => {
  const kit: KitPreset = {
    name: 'ضرب · Pocket kit',
    pads: [
      {
        pitch: 36,
        asset: 'original',
        name: 'Kick.wav',
        offset: 0.03,
        seconds: 0.4,
        gainDb: -6,
        tuneSemitones: -12,
        tuneCents: 35,
      },
      { pitch: 38, asset: 'original', name: 'Snare.wav', offset: 0, seconds: 0.1, gainDb: 2 },
    ],
  }

  it('round trips pad settings and stores a shared source once', async () => {
    const requested: string[] = []
    const file = await writeKitArchive(kit, async (id) => {
      requested.push(id)
      return source
    })
    const decoded = await readKitArchive(file)
    expect(decoded.kit).toEqual(kit)
    expect(requested).toEqual(['original'])
    expect(decoded.assets.size).toBe(1)
    expect(decoded.assets.get('original')?.type).toBe(source.type)
    expect(await decoded.assets.get('original')?.arrayBuffer()).toEqual(await source.arrayBuffer())
  })

  it('rejects project files, incomplete audio and trailing bytes', async () => {
    const project = await writeBackup(session(), async () => source)
    const file = await writeKitArchive(kit, async () => source)
    await expect(readKitArchive(project)).rejects.toThrow('sampler kit (.melokit)')
    await expect(readBackup(file)).rejects.toThrow('project backup (.melodock)')
    await expect(readKitArchive(file.slice(0, -1))).rejects.toThrow('kit audio is incomplete')
    await expect(readKitArchive(new Blob([file, source]))).rejects.toThrow('does not match')
  })

  it('rejects invalid names and empty, repeated or malformed pad assignments', async () => {
    for (const draft of [
      { ...kit, name: ' ' },
      { ...kit, pads: [] },
      { ...kit, pads: [kit.pads[0], kit.pads[0]] },
      { ...kit, pads: [{ ...kit.pads[0], offset: -1 }] },
      { ...kit, pads: [{ ...kit.pads[0], tuneCents: 100 }] },
      { ...kit, pads: [{ ...kit.pads[0], tuneSemitones: 1.25 }] },
    ]) {
      const archive = await writeKitArchive(draft, async () => source)
      await expect(readKitArchive(archive)).rejects.toThrow(/invalid (name|sample pads)/)
    }
  })
})

describe('portable project format', () => {
  it('preserves ordered mix automation and rejects invalid points in portable projects', async () => {
    const project = session()
    const track = project.tracks[0]
    track.automation = {
      gain: [
        { beat: 0, value: 0 },
        { beat: 4, value: 1.25 },
      ],
      pan: [
        { beat: 2, value: -1 },
        { beat: 9.5, value: 1 },
      ],
    }
    const backup = await writeBackup(project, async () => source)
    expect((await readBackup(backup)).project).toEqual(project)
    for (const automation of [
      { gain: [{ beat: 0, value: 1.51 }] },
      {
        gain: [
          { beat: 0, value: 1 },
          { beat: 0, value: 0.5 },
        ],
      },
      {
        pan: [
          { beat: 1, value: 0 },
          { beat: 0, value: 1 },
        ],
      },
      { pan: [{ beat: -1, value: 0 }] },
      { pan: [{ beat: 0, value: -1.01 }] },
    ]) {
      track.automation = automation
      await expect(readBackup(manualBackup(project, sourceIndex))).rejects.toThrow(
        'invalid session',
      )
    }
  })

  it('accepts legacy projects without a key and rejects invalid key labels', async () => {
    const project = session()
    delete project.musicalKey
    const legacy = await readBackup(manualBackup(project, sourceIndex))
    expect(legacy.project).toEqual(project)
    await expect(
      readBackup(manualBackup({ ...project, musicalKey: 'H minor' }, sourceIndex)),
    ).rejects.toThrow('invalid session')
  })

  it('round trips Unicode, MIDI, edits and byte-identical sources without duplicating a shared file', async () => {
    const project = session()
    const requested: string[] = []
    const archive = await writeBackup(project, async (id) => {
      requested.push(id)
      return source
    })
    const restored = await readBackup(archive)
    expect(restored.project).toEqual(project)
    expect(requested).toEqual(['original'])
    expect(Array.from(sourceIds(restored.project))).toEqual(requested)
    expect(restored.assets.get('original')?.type).toBe('audio/wav')
    expect(await restored.assets.get('original')?.arrayBuffer()).toEqual(await source.arrayBuffer())
  })

  it('supports empty sessions without requesting audio', async () => {
    const project = newProject()
    const archive = await writeBackup(project, async () => {
      throw new Error('Unexpected request')
    })
    expect(await readBackup(archive)).toEqual({ project, assets: new Map() })
  })

  it('rejects duplicate scene IDs, dead clip references and multiple pads for a track', async () => {
    const project = session()
    const scene = project.loopScenes![0]
    const pad = scene.pads[0]
    for (const loopScenes of [
      [scene, scene],
      [{ ...scene, name: ' ' }],
      [{ ...scene, pads: [] }],
      [{ ...scene, pads: [{ ...pad, clipId: 'missing' }] }],
      [{ ...scene, pads: [{ ...pad, trackId: project.tracks[1].id }] }],
      [{ ...scene, pads: [pad, { ...pad, clipId: '4' }] }],
    ]) {
      const file = manualBackup({ ...project, loopScenes }, sourceIndex)
      await expect(readBackup(file)).rejects.toThrow('invalid loop scenes')
    }
  })

  it('preserves an assigned MIDI preset and validates instrument IDs and track kind', async () => {
    const project = session()
    project.tracks[1].instrument = 'silver-bell'
    project.tracks[1].midiChannel = 2
    project.tracks[1].midiProgram = 89
    const backup = await writeBackup(project, async () => source)
    expect((await readBackup(backup)).project).toEqual(project)
    for (const [index, instrument] of [
      [0, 'silver-bell'],
      [1, '__proto__'],
      [1, 'unknown'],
    ]) {
      const tracks = project.tracks.map((track, i) =>
        i === index ? { ...track, instrument } : track,
      )
      await expect(readBackup(manualBackup({ ...project, tracks }, sourceIndex))).rejects.toThrow(
        'invalid session',
      )
    }
  })

  it('stores sampler settings and shares a source between pads and clips', async () => {
    const project = session()
    const track = project.tracks[1]
    track.instrument = 'sampler'
    track.samplePads = [
      {
        asset: 'original',
        pitch: 36,
        name: 'Kick.wav',
        offset: 0,
        seconds: 0.1,
        gainDb: -6,
        tuneSemitones: 12,
        tuneCents: -50,
      },
    ]
    const backup = await writeBackup(project, async () => source)
    const restored = await readBackup(backup)
    expect(restored.project).toEqual(project)
    expect(restored.assets.size).toBe(1)
    const pad = track.samplePads[0]
    for (const invalid of [
      [{ ...pad, pitch: 35 }],
      [{ ...pad, seconds: 0 }],
      [{ ...pad, gainDb: 61 }],
      [{ ...pad, tuneSemitones: -25 }],
      [{ ...pad, tuneCents: 0.5 }],
      [pad, { ...pad, asset: 'duplicate' }],
    ]) {
      const tracks = [project.tracks[0], { ...track, samplePads: invalid }]
      await expect(readBackup(manualBackup({ ...project, tracks }, sourceIndex))).rejects.toThrow(
        'invalid session',
      )
    }
    track.samplePads[0].asset = 'missing'
    await expect(readBackup(manualBackup(project, sourceIndex))).rejects.toThrow('does not match')
  })

  it('rejects unexpected file types and incomplete or extra payload bytes', async () => {
    await expect(readBackup(source)).rejects.toThrow('Choose a Melodock project backup')
    const archive = await writeBackup(session(), async () => source)
    await expect(readBackup(archive.slice(0, archive.size - 1))).rejects.toThrow(
      'audio is incomplete',
    )
    await expect(readBackup(new Blob([archive, source]))).rejects.toThrow('does not match')
  })

  it('rejects unsupported versions and missing or repeated source entries', async () => {
    const project = session()
    await expect(readBackup(manualBackup(project, sourceIndex, 2))).rejects.toThrow(
      'format version',
    )
    await expect(readBackup(manualBackup({ ...project, version: 2 }, sourceIndex))).rejects.toThrow(
      'session version',
    )
    await expect(readBackup(manualBackup(project, []))).rejects.toThrow('does not match')
    await expect(
      readBackup(manualBackup(project, [sourceIndex[0], sourceIndex[0]])),
    ).rejects.toThrow('invalid audio source')
    await expect(
      readBackup(manualBackup(project, [{ ...sourceIndex[0], size: 0.5 }])),
    ).rejects.toThrow('invalid audio source')
  })

  it('rejects inverted, empty or malformed loop ranges', async () => {
    for (const loop of [
      { start: 2, end: 0, enabled: true },
      { start: 0, end: 0, enabled: true },
      { start: 0, end: 3, enabled: 'yes' },
    ]) {
      await expect(readBackup(manualBackup({ ...session(), loop }, sourceIndex))).rejects.toThrow(
        'invalid loop',
      )
    }
  })

  it('rejects unknown processor kinds and out-of-range feedback', async () => {
    const project = session()
    for (const effect of [
      { id: 'invalid', kind: 'unknown', enabled: true, params: {} },
      {
        id: 'invalid',
        kind: 'delay',
        enabled: true,
        params: { time: 250, mix: 25, feedback: 120 },
      },
    ]) {
      const tracks = [{ ...project.tracks[0], effects: [effect] }, project.tracks[1]]
      await expect(readBackup(manualBackup({ ...project, tracks }, sourceIndex))).rejects.toThrow(
        'invalid session',
      )
    }
  })

  it('round trips sidechain sources and rejects missing or self references', async () => {
    const project = session()
    const [target, source] = project.tracks
    const compressor = makeEffect('compressor')
    compressor.sidechainTrackId = source.id
    target.effects = [compressor]
    const decoded = await readBackup(manualBackup(project, sourceIndex))
    expect(decoded.project.tracks[0].effects).toEqual([compressor])
    expect(cloneEffectChain([compressor])[0]).not.toHaveProperty('sidechainTrackId')
    expect(compressor.sidechainTrackId).toBe(source.id)

    project.tracks.pop()
    await expect(readBackup(manualBackup(project, sourceIndex))).rejects.toThrow(
      'invalid compressor sidechain source',
    )
    compressor.sidechainTrackId = target.id
    await expect(readBackup(manualBackup(project, sourceIndex))).rejects.toThrow(
      'invalid compressor sidechain source',
    )
    pruneSidechains(project)
    expect(compressor.sidechainTrackId).toBeUndefined()
    await expect(readBackup(manualBackup(project, sourceIndex))).resolves.toBeDefined()
  })

  it('rejects duplicated marker IDs and invalid positions', async () => {
    const project = session()
    const marker = project.markers![0]
    for (const markers of [[{ ...marker, beat: -1 }], [marker, { ...marker, beat: 8 }]]) {
      await expect(readBackup(manualBackup({ ...project, markers }, sourceIndex))).rejects.toThrow(
        'invalid timeline markers',
      )
    }
  })

  it.each([
    { bpm: 0 },
    { master: 2 },
    { tracks: [{ ...makeTrack('audio', 'Drums', 0), color: 'url(https://example.org)' }] },
    {
      tracks: [makeTrack('audio', 'Drums', 0), makeTrack('midi', 'Synth', 1)].map((track) => ({
        ...track,
        id: 'same',
      })),
    },
    {
      tracks: [
        {
          ...makeTrack('midi', 'Synth', 0),
          clips: [
            { ...midiClip(0), notes: [{ id: 'n', beat: 15, length: 2, pitch: 60, velocity: 0.5 }] },
          ],
        },
      ],
    },
  ] satisfies Partial<Project>[])(
    'rejects malformed or inconsistent project records',
    async (patch) => {
      await expect(
        readBackup(manualBackup({ ...session(), ...patch }, sourceIndex)),
      ).rejects.toThrow('invalid session')
    },
  )
})
