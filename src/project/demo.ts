import { makeTrack, midiClip, newProject, uid, type Project } from './model'
import { classicDemoName, classicDemoSlug } from './demo-info'
import { windowlight } from './windowlight'

export const demoFiles = ['drums', 'bass', 'keys', 'texture'] as const
export function nightSignal(): Project {
  const p = newProject()
  p.name = classicDemoName
  p.musicalKey = 'D minor'
  const names = ['Pulse drums', 'Sub bass', 'Velvet keys', 'Air texture']
  const regions = ['Pocket groove', 'Low current', 'Violet chords', 'Afterglow']
  p.tracks = demoFiles.map((file, i) => {
    const track = makeTrack('audio', names[i], i)
    track.gain = [0.95, 0.82, 0.78, 0.68][i]
    track.pan = [0, -0.08, 0.2, -0.28][i]
    // Introduce the bass on bar two and leave a breath before the lead enters.
    const parts = [
      [
        [0, 0, 16],
        [16, 0, 12],
        [28, 12, 4],
      ],
      [
        [4, 4, 12],
        [16, 0, 16],
      ],
      [
        [0, 0, 8],
        [8, 8, 7],
        [16, 0, 16],
      ],
      [
        [12, 12, 4],
        [16, 0, 16],
      ],
    ][i]
    track.clips = parts.map(([start, offset, length]) => ({
      kind: 'audio',
      id: uid(),
      asset: 'demo/' + file,
      name: regions[i],
      start,
      offset: (offset * 60) / 108,
      seconds: (length * 60) / 108,
      sourceKey: i === 0 ? undefined : 'D minor',
    }))
    return track
  })
  p.loopScenes = [
    {
      id: uid(),
      name: 'Intro',
      pads: [p.tracks[0], p.tracks[2]].map((track) => ({
        trackId: track.id,
        clipId: track.clips[0].id,
      })),
    },
    {
      id: uid(),
      name: 'Full groove',
      pads: p.tracks.map((track, index) => ({
        trackId: track.id,
        clipId: track.clips[index === 0 ? 0 : track.clips.length - 1].id,
      })),
    },
  ]
  const lead = makeTrack('midi', 'Signal synth', 4)
  const clip = midiClip(16)
  clip.name = 'Night melody'
  const pitches = [69, 65, 64, 65, 74, 72, 69, 67, 64, 67, 64, 62]
  clip.notes = pitches.map((pitch, i) => ({
    id: uid(),
    pitch,
    velocity: 0.62,
    length: i % 3 === 2 ? 1 : 0.5,
    beat: Math.floor(i / 3) * 4 + [0.5, 2, 2.75][i % 3],
  }))
  lead.clips = [clip]
  p.tracks.push(lead)
  return p
}

export function demoProject(requested?: string | null) {
  return requested === classicDemoSlug ? nightSignal() : windowlight()
}
