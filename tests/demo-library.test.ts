import { readFile } from 'node:fs/promises'
import { expect, test } from 'vitest'
import { readBackup, writeBackup } from '../src/project/archive'
import { demoFiles, nightSignal } from '../src/project/demo'
import { projectDemos } from '../src/project/demo-library'
import { endOf, sourceIds } from '../src/project/model'

test('demo projects have independent identities and match their advertised arrangements', () => {
  expect(projectDemos.map(({ name }) => name)).toEqual(['Windowlight', 'Night Signal'])
  for (const demo of projectDemos) {
    const project = demo.create()
    const copy = demo.create()
    expect(project.name).toBe(demo.name)
    expect(project.musicalKey).toBe(demo.key)
    expect(project.bpm).toBe(demo.bpm)
    expect(endOf(project)).toBeCloseTo(demo.bars * 4)
    expect(project.id).not.toBe(copy.id)
    expect(project.tracks[0].clips[0].id).not.toBe(copy.tracks[0].clips[0].id)
  }
})

test('Night Signal uses the original groove and five-track arrangement', () => {
  const demo = projectDemos.find(({ name }) => name === 'Night Signal')!
  const project = demo.create()
  expect(demo.create).toBe(nightSignal)
  expect(demo.bars).toBe(8)
  expect(project.bpm).toBe(108)
  expect(project.tracks.map(({ name }) => name)).toEqual([
    'Pulse drums',
    'Sub bass',
    'Velvet keys',
    'Air texture',
    'Signal synth',
  ])
  expect(project.loopScenes?.map(({ name }) => name)).toEqual(['Intro', 'Full groove'])
  expect(sourceIds(project)).toEqual(new Set(demoFiles.map((file) => 'demo/' + file)))
})

test.each(projectDemos)(
  '$name preserves its audio and note edits in a project backup',
  async ({ create }) => {
    const project = create()
    const clip = project.tracks.flatMap(({ clips }) => clips).find((clip) => clip.kind === 'midi')
    if (!clip) throw new Error('The demo has no editable MIDI.')
    clip.notes[0].velocity = 0.33
    const archive = await writeBackup(project, async (id) => {
      const bytes = await readFile(new URL(`../public/${id}.wav`, import.meta.url))
      expect(bytes.subarray(0, 4).toString()).toBe('RIFF')
      const duration = bytes.readUInt32LE(40) / bytes.readUInt32LE(28)
      for (const track of project.tracks) {
        for (const region of track.clips) {
          if (region.kind === 'audio' && region.asset === id)
            expect(region.offset + region.seconds).toBeLessThanOrEqual(duration + 1e-6)
        }
      }
      return new Blob([new Uint8Array(bytes)], { type: 'audio/wav' })
    })
    const restored = await readBackup(archive)
    expect(restored.project).toEqual(project)
    expect([...restored.assets.keys()]).toEqual([...sourceIds(project)])
  },
)
