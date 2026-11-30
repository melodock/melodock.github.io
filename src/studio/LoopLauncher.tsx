import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, AudioLines, Circle, LibraryBig, Play, Square } from 'lucide-react'
import { createLoopLauncher, loopBars } from '../audio/launcher'
import type { LoopTake } from '../audio/loop-take'
import { audible, type AudioClip, type Project } from '../project/model'
import { engine, saveLoopTake, snapshot } from '../project/session'
import { RegionArt } from './RegionArt'
import { LoopScenes } from './LoopScenes'

const LoopLibrary = lazy(() =>
  import('./LoopLibrary').then(({ LoopLibrary }) => ({ default: LoopLibrary })),
)

type Launcher = ReturnType<typeof createLoopLauncher>

export function LoopLauncher({
  project,
  status,
  saveError,
  close,
  openTake,
}: {
  project: Project
  status: string
  saveError: string
  close: () => void
  openTake: (beat: number) => void
}) {
  const [view, setView] = useState<ReturnType<Launcher['view']>>([])
  const [error, setError] = useState('')
  const [libraryAt, setLibraryAt] = useState<number>()
  const runtime = useRef<{ launcher: Launcher; timer?: number }>(undefined)
  const generation = useRef(0)
  const pendingTake = useRef<LoopTake>(undefined)
  const rendering = useRef(false)
  const [takeState, setTakeState] = useState<
    'idle' | 'armed' | 'recording' | 'rendering' | 'retry'
  >('idle')
  const taking = takeState === 'armed' || takeState === 'recording'
  const blocked = takeState === 'rendering' || takeState === 'retry'
  const tracks = project.tracks.flatMap((track) => {
    const clips = track.clips.filter((clip): clip is AudioClip => clip.kind === 'audio')
    return clips.length ? [{ track, clips }] : []
  })
  const running = view.some((row) => row.playing || row.queued || row.stopping)
  const playing = new Map<string, string>()
  const requested = new Map<string, string>()
  for (const row of view) {
    if (row.playing) playing.set(row.trackId, row.playing)
    const pad = row.queued ?? (row.stopping ? undefined : row.playing)
    if (pad) requested.set(row.trackId, pad)
  }
  const transitioning = view.some((row) => row.queued || row.stopping)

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
  const discardTake = useCallback(() => {
    pendingTake.current = undefined
    stopAll()
    setTakeState('idle')
    setError('')
  }, [stopAll])
  const finishTake = useCallback(async () => {
    if (rendering.current) return
    const take = pendingTake.current ?? runtime.current?.launcher.finishTake()
    stopAll()
    if (!take) {
      setTakeState('idle')
      setError('No pads played during the take.')
      return
    }
    pendingTake.current = take
    rendering.current = true
    setError('')
    setTakeState('rendering')
    const request = generation.current
    try {
      const at = await saveLoopTake(project.id, take)
      if (request !== generation.current) return
      pendingTake.current = undefined
      openTake(at)
    } catch (cause) {
      if (request !== generation.current) return
      setTakeState('retry')
      setError(cause instanceof Error ? cause.message : 'Could not add the take.')
    } finally {
      rendering.current = false
    }
  }, [openTake, project.id, stopAll])
  const stop = useCallback(() => {
    if (taking) void finishTake()
    else stopAll()
  }, [finishTake, stopAll, taking])

  useEffect(() => {
    function keys(event: KeyboardEvent) {
      if (event.key === 'Escape' && !blocked && !document.querySelector('dialog[open]')) stop()
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [blocked, stop])
  useEffect(() => {
    window.addEventListener('pagehide', discardTake)
    return () => {
      window.removeEventListener('pagehide', discardTake)
      closeAudio()
    }
  }, [closeAudio, discardTake])

  function sync(launcher: Launcher) {
    launcher.scheduleUntil()
    const next = launcher.view()
    if (next.some((row) => row.playing)) {
      setTakeState((state) => (state === 'armed' ? 'recording' : state))
    }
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

  async function perform(command: (launcher: Launcher) => void) {
    if (rendering.current || pendingTake.current) return
    const request = generation.current
    setError('')
    try {
      if (!runtime.current) {
        const context = await engine.resume()
        if (request !== generation.current) return
        if (!runtime.current) {
          const launcher = createLoopLauncher(
            context,
            engine.master!,
            snapshot().project,
            engine.buffers,
          )
          if (takeState === 'armed') launcher.beginTake()
          runtime.current = { launcher }
        }
      }
      const player = runtime.current
      const { launcher } = player
      command(launcher)
      player.timer ??= window.setInterval(() => {
        try {
          sync(launcher)
        } catch (cause) {
          stopAll()
          setTakeState('idle')
          setError(cause instanceof Error ? cause.message : 'Could not schedule the loops.')
        }
      }, 40)
      sync(launcher)
    } catch (cause) {
      if (request === generation.current) {
        stopAll()
        setTakeState('idle')
        setError(cause instanceof Error ? cause.message : 'Could not launch the loop.')
      }
    }
  }

  return (
    <main className="studio launcher-view">
      <header className="studio-nav">
        <a className="brand" href="../">
          <img src="../brand/mark.svg" alt="" />
          Melodock
        </a>
        <div className="nav-actions">
          <button className="text-btn bordered" disabled={taking || blocked} onClick={close}>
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
            <button
              className="text-btn bordered"
              disabled={blocked || (!running && !taking)}
              onClick={stop}
            >
              <Square aria-hidden="true" /> Stop all
            </button>
          </div>
        </div>
        {(error || saveError) && (
          <p className="error" role="alert">
            {error || saveError}
          </p>
        )}
        <div className="launcher-recording">
          {!blocked && (
            <button
              className="text-btn bordered"
              onClick={() => {
                setLibraryAt(Math.floor(engine.position() / 4) * 4)
              }}
            >
              <LibraryBig aria-hidden="true" /> Loop library
            </button>
          )}
          {tracks.length > 0 && (
            <>
              <button
                className="text-btn bordered"
                data-active={taking || undefined}
                disabled={takeState === 'rendering' || (takeState === 'idle' && running)}
                onClick={() => {
                  if (taking || takeState === 'retry') {
                    void finishTake()
                  } else {
                    stopAll()
                    setError('')
                    // Let the first pad or scene start both the audio clock and the take.
                    setTakeState('armed')
                  }
                }}
              >
                {taking ? <Square aria-hidden="true" /> : <Circle aria-hidden="true" />}
                {taking
                  ? 'Finish take'
                  : takeState === 'retry'
                    ? 'Retry take'
                    : 'Record performance'}
              </button>
              {(taking || takeState === 'retry') && (
                <button className="text-btn bordered" onClick={discardTake}>
                  Discard take
                </button>
              )}
              <span role="status">
                {takeState === 'armed'
                  ? 'Launch a pad or scene to start.'
                  : takeState === 'recording'
                    ? 'Recording performance'
                    : takeState === 'rendering'
                      ? 'Adding take to the arrangement…'
                      : takeState === 'idle'
                        ? 'Adds clips after the arrangement.'
                        : ''}
              </span>
            </>
          )}
        </div>
        {tracks.length ? (
          <fieldset
            className="launcher-performance"
            disabled={blocked}
            aria-label="Performance controls"
          >
            <LoopScenes
              scenes={project.loopScenes ?? []}
              selection={{ playing, requested, transitioning }}
              launch={(scene) => void perform((launcher) => launcher.launchScene(scene.pads))}
              status={status}
            />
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
                        onClick={() => void perform((launcher) => launcher.stopLane(track.id))}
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
                            onClick={() =>
                              void perform((launcher) => launcher.toggle(track.id, clip.id))
                            }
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
          </fieldset>
        ) : (
          <div className="launcher-empty">
            <AudioLines aria-hidden="true" />
            <p>
              Choose a loop from the library or import audio in the arrangement to make loop pads.
            </p>
            <button className="text-btn bordered" onClick={close}>
              Back to arrangement
            </button>
          </div>
        )}
        {libraryAt !== undefined && (
          <Suspense
            fallback={
              <p className="launcher-instruction" role="status">
                Opening loop library…
              </p>
            }
          >
            <LoopLibrary
              bpm={project.bpm}
              projectKey={project.musicalKey}
              at={libraryAt}
              running={running}
              getCue={(bars) => runtime.current?.launcher.previewCue(bars)}
              onAdded={({ tracks, pads }, launch) => {
                runtime.current?.launcher.addTracks(tracks)
                if (launch) void perform((launcher) => launcher.layerPads(pads))
              }}
              close={() => setLibraryAt(undefined)}
            />
          </Suspense>
        )}
      </section>
    </main>
  )
}
