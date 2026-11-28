import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, AudioLines, Play, Square } from 'lucide-react'
import { createLoopLauncher, loopBars } from '../audio/launcher'
import { audible, type AudioClip, type Project } from '../project/model'
import { engine } from '../project/session'
import { RegionArt } from './RegionArt'

type Launcher = ReturnType<typeof createLoopLauncher>

export function LoopLauncher({ project, close }: { project: Project; close: () => void }) {
  const [view, setView] = useState<ReturnType<Launcher['view']>>([])
  const [error, setError] = useState('')
  const runtime = useRef<{ launcher: Launcher; timer?: number }>(undefined)
  const generation = useRef(0)
  const tracks = project.tracks.flatMap((track) => {
    const clips = track.clips.filter((clip): clip is AudioClip => clip.kind === 'audio')
    return clips.length ? [{ track, clips }] : []
  })
  const running = view.some((row) => row.playing || row.queued || row.stopping)

  const closeAudio = useCallback(() => {
    generation.current++
    if (runtime.current) {
      window.clearInterval(runtime.current.timer)
      runtime.current.launcher.stop()
      runtime.current = undefined
    }
  }, [])
  const stopAll = useCallback(() => {
    closeAudio()
    setView([])
  }, [closeAudio])

  useEffect(() => {
    function keys(event: KeyboardEvent) {
      if (event.key === 'Escape') stopAll()
    }
    window.addEventListener('keydown', keys)
    window.addEventListener('pagehide', stopAll)
    return () => {
      window.removeEventListener('keydown', keys)
      window.removeEventListener('pagehide', stopAll)
      closeAudio()
    }
  }, [closeAudio, stopAll])

  function sync(launcher: Launcher) {
    launcher.scheduleUntil()
    const next = launcher.view()
    if (runtime.current && !next.some((row) => row.playing || row.queued || row.stopping)) {
      window.clearInterval(runtime.current.timer)
      runtime.current.timer = undefined
    }
    setView((previous) =>
      next.length === previous.length &&
      next.every(
        (row, index) =>
          row.playing === previous[index].playing &&
          row.queued === previous[index].queued &&
          row.stopping === previous[index].stopping,
      )
        ? previous
        : next,
    )
  }

  async function toggle(trackId: string, clipId: string) {
    const request = generation.current
    setError('')
    try {
      if (!runtime.current) {
        const context = await engine.resume()
        if (request !== generation.current) return
        if (!runtime.current) {
          const launcher = createLoopLauncher(context, engine.master!, project, engine.buffers)
          runtime.current = { launcher }
        }
      }
      const player = runtime.current
      const { launcher } = player
      launcher.toggle(trackId, clipId)
      player.timer ??= window.setInterval(() => {
        try {
          sync(launcher)
        } catch (cause) {
          stopAll()
          setError(cause instanceof Error ? cause.message : 'Could not schedule the loops.')
        }
      }, 40)
      sync(launcher)
    } catch (cause) {
      if (request === generation.current)
        setError(cause instanceof Error ? cause.message : 'Could not launch the loop.')
    }
  }

  return (
    <main className="studio launcher-view">
      <header className="studio-nav">
        <a className="brand" href="../">
          <img src="../brand/mark.svg" alt="" />
          MeloDock
        </a>
        <div className="nav-actions">
          <button className="text-btn bordered" onClick={close}>
            <ArrowLeft aria-hidden="true" /> Arrangement
          </button>
        </div>
      </header>
      <section className="launcher-workspace" aria-label="Loop launcher">
        <div className="launcher-heading">
          <div>
            <h1>Loop Launcher</h1>
            <span>{project.name}</span>
          </div>
          <div className="launcher-transport">
            <span className="launcher-tempo">{project.bpm} BPM</span>
            <button className="text-btn bordered" disabled={!running} onClick={stopAll}>
              <Square aria-hidden="true" /> Stop all
            </button>
          </div>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {tracks.length ? (
          <>
            <p className="launcher-instruction">
              Pads start and stop on bar lines. Press Esc to stop all.
            </p>
            <div className="launcher-board">
              {tracks.map(({ track, clips }) => {
                const row = view.find((candidate) => candidate.trackId === track.id)
                return (
                  <section className="launcher-lane" aria-label={track.name} key={track.id}>
                    <div className="launcher-lane-title">
                      <strong>{track.name}</strong>
                      {!audible(track, project) && <small>Muted</small>}
                      <button
                        className="icon-btn"
                        aria-label={'Stop ' + track.name}
                        title={'Stop ' + track.name}
                        disabled={!row?.playing && !row?.queued}
                        onClick={() => {
                          const launcher = runtime.current?.launcher
                          if (launcher) {
                            launcher.stopLane(track.id)
                            sync(launcher)
                          }
                        }}
                      >
                        <Square aria-hidden="true" />
                      </button>
                    </div>
                    <div className="launcher-pads">
                      {clips.map((clip) => {
                        const playing = row?.playing === clip.id
                        const state =
                          row?.queued === clip.id
                            ? 'Queued'
                            : playing
                              ? row?.stopping
                                ? 'Stopping'
                                : 'Playing'
                              : ''
                        const bars = loopBars(clip, project.bpm)
                        return (
                          <button
                            key={clip.id}
                            className="launcher-pad"
                            aria-label={'Launch ' + clip.name}
                            aria-pressed={playing}
                            data-state={state || undefined}
                            onClick={() => void toggle(track.id, clip.id)}
                          >
                            <span className="launcher-pad-title">
                              <Play aria-hidden="true" /> {clip.name}
                            </span>
                            <span className="launcher-pad-wave">
                              <RegionArt clip={clip} color={track.color} />
                            </span>
                            <span className="launcher-pad-detail">
                              {bars} {bars === 1 ? 'bar' : 'bars'}
                              {state && <strong>{state}</strong>}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </section>
                )
              })}
            </div>
          </>
        ) : (
          <div className="launcher-empty">
            <AudioLines aria-hidden="true" />
            <p>Import audio in the arrangement to make loop pads.</p>
            <button className="text-btn bordered" onClick={close}>
              Back to arrangement
            </button>
          </div>
        )}
      </section>
    </main>
  )
}
