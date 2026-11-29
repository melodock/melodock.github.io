import { expect, test } from 'vitest'
import { readBackup, writeBackup } from '../src/project/archive'
import { demoProject } from '../src/project/demo'
import { endOf, sourceIds } from '../src/project/model'

test('the default 20-bar arrangement is an editable project with portable routing and audio', async () => {
  const project = demoProject()
  expect(project.name).toBe('Windowlight')
  expect(project.bpm).toBe(76)
  expect(endOf(project)).toBeCloseTo(80, 8)
  expect(project.tracks).toHaveLength(9)
  expect(project.tracks.filter(({ kind }) => kind === 'midi')).toHaveLength(6)
  expect(project.tracks.slice(4, 6).map(({ instrument }) => instrument)).toEqual([
    'concert-upright',
    'haze-strings',
  ])
  expect(project.loop).toEqual({ start: 8, end: 24, enabled: false })
  expect(project.markers?.map(({ beat }) => beat)).toEqual([0, 8, 24, 40, 48, 64])
  expect(project.loopScenes?.map(({ pads }) => pads.length)).toEqual([2, 3, 2])
  expect(sourceIds(project).size).toBe(3)
  for (const track of project.tracks) {
    for (const clip of track.clips) {
      if (clip.kind === 'midi')
        expect(clip.notes.every((note) => note.beat + note.length <= clip.length)).toBe(true)
    }
  }
  const portable = await writeBackup(
    project,
    async () => new Blob(['source'], { type: 'audio/wav' }),
  )
  const restored = await readBackup(portable)
  expect(restored.assets.size).toBe(3)
  expect(restored.project).toEqual(project)
  const compressor = project.tracks
    .find(({ name }) => name === 'Upright bass')
    ?.effects?.find(({ kind }) => kind === 'compressor')
  expect(compressor).toMatchObject({ sidechainTrackId: project.tracks[0].id })
  expect(demoProject('night-signal').name).toBe('Night Signal')
})
