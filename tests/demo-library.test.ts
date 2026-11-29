import { readFile } from 'node:fs/promises'
import { expect, test } from 'vitest'
import { readBackup, writeBackup } from '../src/project/archive'
import { projectDemos } from '../src/project/demo-library'
import { endOf, sourceIds } from '../src/project/model'

test('demo projects have independent identities and match their advertised arrangements', () => {
  expect(projectDemos.map(({ name }) => name)).toEqual([
    'Windowlight',
    'Neon Relay',
    'Amber Hours',
    'Over the Pines',
    'Night Signal',
  ])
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

test.each(projectDemos.filter(({ bars }) => bars === 16))(
  '$name preserves its audio, note edits, effects, markers and scenes in a project backup',
  async ({ create }) => {
    const project = create()
    expect(project.markers).toHaveLength(4)
    expect(project.loopScenes).toHaveLength(2)
    expect(sourceIds(project).size).toBe(1)
    expect(project.tracks.some(({ effects }) => effects?.length)).toBe(true)
    const clip = project.tracks.flatMap(({ clips }) => clips).find((clip) => clip.kind === 'midi')
    if (!clip) throw new Error('The demo has no editable MIDI.')
    clip.notes[0].velocity = 0.33
    const archive = await writeBackup(project, async (id) => {
      const bytes = await readFile(new URL(`../public/${id}.wav`, import.meta.url))
      expect(bytes.subarray(0, 4).toString()).toBe('RIFF')
      return new Blob([new Uint8Array(bytes)], { type: 'audio/wav' })
    })
    const restored = await readBackup(archive)
    expect(restored.project).toEqual(project)
    expect([...restored.assets.keys()]).toEqual([...sourceIds(project)])
  },
)
