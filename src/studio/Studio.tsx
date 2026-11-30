import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import {
  FolderOpen,
  FileMusic,
  Download,
  Drum,
  Upload,
  Undo2,
  Redo2,
  Keyboard,
  Cable,
  Play,
  Pause,
  Square,
  SkipBack,
  Circle,
  Timer,
  AudioWaveform,
  AudioLines,
  LayoutGrid,
  Piano,
  SlidersVertical,
  ChevronRight,
  Settings2,
  ChevronUp,
  ChevronDown,
  HardDrive,
  Check,
  X,
  Plus,
  SunMoon,
  Music2,
  LoaderCircle,
  Mic,
  MicVocal,
  Waves,
  Spline,
} from 'lucide-react'
import { library } from '../persistence/db'
import { classicDemoName, classicDemoSlug, windowlightName } from '../project/demo-info'
import type { Demo } from '../project/demo-library'
import {
  addTrack,
  canRedo,
  canUndo,
  changeProjectKey,
  changeProjectTempo,
  edit,
  engine,
  exportAudio,
  exportMidi,
  exportBackup,
  fail,
  finishMidiRecording,
  importFiles,
  importMidiFiles,
  isMidiFile,
  redo,
  restoreBackup,
  run,
  setInstrument,
  startMidiRecording,
  snapshot,
  subscribe,
  switchProject,
  toggleRecord,
  undo,
  update,
} from '../project/session'
import {
  clamp,
  endOf,
  hasMidiNotes,
  lengthOf,
  minimumLoopLength,
  snapped,
  split,
  uid,
  type Clip,
  type LoopRegion,
  type Project,
  type Track,
} from '../project/model'
import {
  defaultDrumKit,
  getInstrument,
  samplerInstrument,
  usesPadEditor,
  type InstrumentId,
} from '../project/instruments'
import { withMidiTake } from '../project/midi-take'
import { isMusicalKey, musicalKeys } from '../project/musical-key'
import type { ExportSettings } from '../project/export-settings'
import { IconButton, Dialog, Field } from './controls'
import { Timeline } from './Timeline'
import { Mixer } from './Mixer'
import { Inspector } from './Inspector'
import { PianoRoll } from './PianoRoll'
import { ProjectStorage } from './ProjectStorage'
import { ProjectStarters } from './ProjectStarters'
import { ProjectDemos } from './ProjectDemos'
import { ExportDialog } from './ExportDialog'
import type { TempoFinder } from './TempoFinder'
import { InstallApp } from './InstallApp'
import { Markers } from './Markers'
import { InstrumentLibrary } from './InstrumentLibrary'
import { DrumMachine } from './DrumMachine'
import { LoopLauncher } from './LoopLauncher'
import type { DrumHit } from '../project/drums'
import { MidiInputSettings, useMidiInput } from './MidiInput'
import {
  highestKeyboardOctave,
  keyboardRange,
  pianoLetters,
  pianoUpperLabels,
  useInstrumentKeyboard,
} from './useInstrumentKeyboard'

const AutomationEditor = lazy(() =>
  import('./AutomationEditor').then(({ AutomationEditor }) => ({ default: AutomationEditor })),
)
const EffectsPanel = lazy(() =>
  import('./EffectsPanel').then(({ EffectsPanel }) => ({ default: EffectsPanel })),
)
const RecordingInputSettings = lazy(() =>
  import('./RecordingInput').then(({ RecordingInputSettings }) => ({
    default: RecordingInputSettings,
  })),
)
const RecordingMeter = lazy(() =>
  import('./RecordingInput').then(({ RecordingMeter }) => ({ default: RecordingMeter })),
)
const dockTabs = ['Mixer', 'Effects', 'Piano roll', 'Inspector', 'Automation'] as const

function Readout() {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let frame = 0
    function draw() {
      const beat = engine.position()
      if (ref.current)
        ref.current.textContent = [
          Math.floor(beat / 4) + 1,
          Math.floor(beat % 4) + 1,
          Math.floor((beat % 1) * 4) + 1,
        ]
          .map((v) => String(v).padStart(2, '0'))
          .join('.')
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <span className="position" aria-label="Bar beat sixteenth" ref={ref}>
      01.01.01
    </span>
  )
}
export function Studio() {
  const state = useSyncExternalStore(subscribe, snapshot)
  const p = state.project
  const [trackId, setTrackId] = useState('')
  const [trackCue, setTrackCue] = useState('')
  const [timelineCue, setTimelineCue] = useState<{ beat: number }>()
  const [clipId, setClipId] = useState('')
  const [dock, setDock] = useState<(typeof dockTabs)[number]>('Mixer')
  const [collapsed, setCollapsed] = useState(false)
  const [dockHeight, setDockHeight] = useState(267)
  const [fxHeight, setFxHeight] = useState(340)
  const [drumHeight, setDrumHeight] = useState(375)
  const [modal, setModal] = useState<
    | 'projects'
    | 'starters'
    | 'demos'
    | 'storage'
    | 'tracks'
    | 'instruments'
    | 'help'
    | 'markers'
    | 'midi'
    | 'recording-input'
    | 'export'
    | 'tempo'
    | null
  >(null)
  const [instrumentTrackId, setInstrumentTrackId] = useState('')
  const [exportTrackId, setExportTrackId] = useState<string>()
  const [items, setItems] = useState<Awaited<ReturnType<typeof library>>>([])
  const [TempoFinderDialog, setTempoFinder] = useState<typeof TempoFinder>()
  const [projectLoading, setProjectLoading] = useState('')
  const [demos, setDemos] = useState<readonly Demo[]>([])
  const [snap, setSnap] = useState(true)
  const [metro, setMetro] = useState(false)
  const [recordTargetId, setRecordTargetId] = useState('')
  const [playing, setPlaying] = useState(false)
  const [launcher, setLauncher] = useState(false)
  const [midiNotice, setMidiNotice] = useState('')
  const [drumEditor, setDrumEditor] = useState(true)
  const [copiedDrumBar, setCopiedDrumBar] = useState<DrumHit[]>([])
  const [performanceSettings, setPerformanceSettings] = useState<{
    key: string
    velocity?: number
    drumVelocity?: number
  }>()
  const [keyboardOctaves, setKeyboardOctaves] = useState(() => new Map<string, number>())
  const [light, setLight] = useState(() => {
    try {
      return localStorage.getItem('melodock-theme') === 'light'
    } catch {
      return false
    }
  })
  const file = useRef<HTMLInputElement>(null)
  const midiFile = useRef<HTMLInputElement>(null)
  const backupFile = useRef<HTMLInputElement>(null)
  const playbackRequest = useRef(0)
  const track = p.tracks.find((t) => t.id === trackId) ?? p.tracks[0]
  const exportTrack = p.tracks.find((track) => track.id === exportTrackId)
  const padTrack = usesPadEditor(track?.instrument)
  const samplerTrack = track?.instrument === samplerInstrument
  const showingDrums = padTrack && drumEditor && dock === 'Piano roll'
  const editorHeight = showingDrums ? drumHeight : dock === 'Effects' ? fxHeight : dockHeight
  const resizeEditor = showingDrums
    ? setDrumHeight
    : dock === 'Effects'
      ? setFxHeight
      : setDockHeight
  const clip = track?.clips.find((c) => c.id === clipId)
  const locked = !!state.busy || !state.ready
  const take = state.midiRecording
  const recordingMidi = take !== null
  const taking = state.recording || recordingMidi
  const recordTarget = p.tracks.find(
    (candidate) => candidate.id === recordTargetId && candidate.kind === 'audio',
  )
  const midi = useMidiInput(
    !launcher && !locked && !state.recording && track?.kind === 'midi' ? track.id : undefined,
  )
  const rollClip = take?.clip ?? clip
  const keyboardTrack =
    !launcher && !locked && !state.recording && !modal && track?.kind === 'midi' ? track : undefined
  const keyboardDrums = padTrack && (collapsed || dock !== 'Piano roll' || !rollClip || drumEditor)
  const performanceKey = track?.id + '/' + (clip?.id ?? '')
  const settings = performanceSettings?.key === performanceKey ? performanceSettings : undefined
  const notes = clip?.kind === 'midi' ? clip.notes : []
  const defaultPitch = getInstrument(track?.instrument).family === 'Bass' ? 36 : 60
  const octave =
    keyboardOctaves.get(track?.id ?? '') ??
    (notes.some((note) => note.pitch >= 60 && note.pitch <= 72)
      ? 60
      : Math.floor((notes[0]?.pitch ?? defaultPitch) / 12) * 12)
  const velocity = settings?.velocity ?? 0.75
  const drumVelocity = settings?.drumVelocity ?? 100
  const keyboardPitches = useInstrumentKeyboard(
    keyboardTrack,
    keyboardDrums,
    octave,
    keyboardDrums ? drumVelocity / 127 : velocity,
    changeKeyboardOctave,
  )
  function changeKeyboardOctave(direction: -1 | 1) {
    if (!track) return
    setKeyboardOctaves((previous) => {
      const base = previous.get(track.id) ?? octave
      const next = clamp(base + direction * 12, 0, highestKeyboardOctave)
      return next === base ? previous : new Map(previous).set(track.id, next)
    })
  }
  function setPerformance(name: 'velocity' | 'drumVelocity', value: number) {
    setPerformanceSettings({ ...settings, key: performanceKey, [name]: value })
  }
  const arrangement = take
    ? {
        ...p,
        tracks: p.tracks.map((lane) =>
          lane.id === take.trackId ? { ...lane, clips: withMidiTake(lane.clips, take.clip) } : lane,
        ),
      }
    : p
  const playable = !!endOf(p) || !!p.loop?.enabled
  const demoCover =
    p.name === windowlightName
      ? 'windowlight'
      : p.name === classicDemoName
        ? classicDemoSlug
        : undefined
  useEffect(() => {
    engine.onEnd = () => {
      setPlaying(false)
      setTimelineCue({ beat: engine.position() })
    }
    return () => {
      engine.onEnd = undefined
    }
  }, [])
  useEffect(() => {
    document.documentElement.classList.toggle('light', light)
    try {
      localStorage.setItem('melodock-theme', light ? 'light' : 'dark')
    } catch {
      /* Private mode. */
    }
  }, [light])
  function select(t: Track, c?: Clip) {
    setTrackId(t.id)
    setClipId(c?.id ?? '')
  }
  function inspect() {
    setDock(clip?.kind === 'midi' ? 'Piano roll' : 'Inspector')
    setDrumEditor(true)
    setCollapsed(false)
  }
  function showTempoFinder() {
    if (locked || taking || clip?.kind !== 'audio') return
    if (TempoFinderDialog) setModal('tempo')
    else
      void run('Opening BPM Finder', async () => {
        const { TempoFinder } = await import('./TempoFinder')
        setTempoFinder(() => TempoFinder)
        setModal('tempo')
      })
  }
  function seek(b: number) {
    if (taking) return
    const at = Math.max(0, b)
    const current = snapshot().project
    if (engine.playing && (current.loop?.enabled || at < endOf(current))) engine.play(current, at)
    else {
      engine.stop(at)
      setPlaying(false)
    }
  }
  async function play() {
    if (locked || taking) return
    if (engine.playing) {
      engine.stop()
      setPlaying(false)
      return
    }
    if (!playable) return
    const request = ++playbackRequest.current
    try {
      await engine.preparePlayback()
      const current = snapshot()
      if (
        request !== playbackRequest.current ||
        current.project !== p ||
        current.busy ||
        current.recording ||
        current.midiRecording
      )
        return
      const pos = engine.position()
      engine.play(p, !p.loop?.enabled && pos >= endOf(p) ? 0 : pos)
      setPlaying(engine.playing)
    } catch (e) {
      if (request === playbackRequest.current && snapshot().project === p) fail(e)
    }
  }
  function changeLoop(range: LoopRegion) {
    if (
      range.start === p.loop?.start &&
      range.end === p.loop?.end &&
      range.enabled === p.loop?.enabled
    )
      return
    edit((project) => {
      project.loop = range
    })
  }
  function toggleLoop() {
    changeLoop(
      p.loop
        ? { ...p.loop, enabled: !p.loop.enabled }
        : { start: 0, end: Math.max(endOf(p) || 4, minimumLoopLength), enabled: true },
    )
  }
  function clearLoopAt(beat: number) {
    const loop = p.loop
    if (!loop || (beat >= loop.start && beat <= loop.end)) return
    clearLoop(beat)
  }
  function clearLoop(beat = engine.position()) {
    edit((project) => {
      delete project.loop
    }, true)
    seek(beat)
  }
  function jumpToMarker(beat: number) {
    const loop = p.loop
    if (engine.playing && loop?.enabled && (beat < loop.start || beat >= loop.end)) {
      engine.stop(beat)
      setPlaying(false)
    } else seek(beat)
    setTimelineCue({ beat })
  }
  function addMarker() {
    const beat = snapped(engine.position(), snap)
    edit((project) => {
      const markers = (project.markers ??= [])
      const used = new Set(markers.map((marker) => marker.name))
      let number = markers.length + 1
      while (used.has('Marker ' + number)) number++
      markers.push({ id: uid(), name: 'Marker ' + number, beat })
    }, true)
    setModal('markers')
  }
  function stop() {
    playbackRequest.current++
    if (recordingMidi) {
      recordMidi()
      return
    }
    if (state.recording) {
      record()
      return
    }
    engine.stop(0)
    setPlaying(false)
  }
  function record() {
    void run(state.recording ? 'Finishing take' : 'Opening microphone', async () => {
      try {
        await toggleRecord(engine.position(), recordTarget?.id)
      } finally {
        setPlaying(engine.playing)
      }
    })
  }
  function recordMidi() {
    if (recordingMidi) {
      const take = finishMidiRecording()
      if (take) setClipId(take)
      setPlaying(false)
      return
    }
    if (!track || locked || taking || track.kind !== 'midi') return
    const id = track.id
    void run('Preparing MIDI recording', async () => {
      await startMidiRecording(id, clipId)
      if (!snapshot().midiRecording) return
      if (!padTrack)
        setKeyboardOctaves((previous) =>
          previous.has(id) ? previous : new Map(previous).set(id, octave),
        )
      setTrackId(id)
      setDock('Piano roll')
      setDrumEditor(true)
      setCollapsed(false)
      setPlaying(true)
    })
  }
  function clipAction(action: 'split' | 'duplicate' | 'delete') {
    if (!clip || !track || locked) return
    const at = engine.position()
    if (
      action === 'split' &&
      (at <= clip.start + 0.0001 || at >= clip.start + lengthOf(clip, p.bpm) - 0.0001)
    ) {
      update({ error: 'Place the playhead inside the selected clip to split it.' })
      return
    }
    edit((project) => {
      const t = project.tracks.find((tr) => tr.id === track.id)!
      if (action === 'duplicate') {
        const copy = {
          ...structuredClone(clip),
          id: uid(),
          start: clip.start + lengthOf(clip, p.bpm),
        }
        t.clips.push(copy)
        setClipId(copy.id)
      } else
        t.clips = t.clips.flatMap((c) =>
          c.id !== clip.id ? [c] : action === 'split' ? split(c, at, p.bpm) : [],
        )
    })
  }
  function showExport(id?: string) {
    setExportTrackId(id)
    setModal('export')
  }
  function startExport(settings: ExportSettings) {
    setModal(null)
    if (settings.format === 'mid') void run('Exporting MIDI', () => exportMidi(exportTrackId))
    else
      void run(`Rendering ${settings.format.toUpperCase()}`, () =>
        exportAudio(settings, exportTrackId),
      )
  }
  function downloadBackup() {
    setModal(null)
    void run('Preparing backup', exportBackup)
  }
  function showProjects() {
    void run('Reading projects', async () => {
      setItems(await library())
      setModal('projects')
    })
  }
  function showDemos() {
    void run('Loading demos', async () => {
      const { projectDemos } = await import('../project/demo-library')
      setDemos(projectDemos)
      setModal('demos')
    })
  }
  function loadProject(label: string, task: () => Promise<void>) {
    void run(label, async () => {
      setProjectLoading(label + '…')
      try {
        await task()
      } finally {
        setProjectLoading('')
      }
    })
  }
  function openProject(choice: string | Project) {
    setModal(null)
    loadProject('Opening project', async () => {
      await switchProject(choice)
      setPlaying(false)
      setTrackCue('')
      const initialTrack =
        typeof choice === 'string'
          ? undefined
          : choice.tracks.find((track) => !usesPadEditor(track.instrument))
      setClipId(initialTrack?.clips[0]?.id ?? '')
      setTrackId(initialTrack?.id ?? '')
      if (initialTrack) {
        setDock('Mixer')
        setCollapsed(false)
      }
      setTimelineCue(undefined)
      setMidiNotice('')
    })
  }
  function restoreProject(file: File) {
    loadProject('Restoring backup', async () => {
      await restoreBackup(file)
      setPlaying(false)
      setTrackId('')
      setClipId('')
      setMidiNotice('')
    })
  }
  function add(kind: 'midi' | 'audio', instrument?: InstrumentId) {
    const id = addTrack(kind, snapped(engine.position(), snap), instrument)
    setTrackId(id)
    setTrackCue(id)
    setModal(null)
    setClipId(snapshot().project.tracks.find((tr) => tr.id === id)?.clips[0]?.id ?? '')
    setDock(kind === 'midi' ? 'Piano roll' : 'Inspector')
    setDrumEditor(true)
    setCollapsed(false)
  }
  function openInstruments(trackId = '') {
    setInstrumentTrackId(trackId)
    setModal('instruments')
  }
  function chooseInstrument(instrument: InstrumentId) {
    if (instrumentTrackId) {
      setInstrument(instrumentTrackId, instrument)
      if (usesPadEditor(instrument)) setDrumEditor(true)
      setModal(null)
    } else add('midi', instrument)
  }
  function piano() {
    const t = track?.kind === 'midi' ? track : p.tracks.find((tr) => tr.kind === 'midi')
    const c = t?.clips.find((c) => c.id === clipId) ?? t?.clips[0]
    if (t && c) select(t, c)
    setDock('Piano roll')
    setDrumEditor(true)
    setCollapsed(false)
  }
  function receive(files: File[], at: number, targetId?: string, midiOnly = false) {
    if (!files.length || locked || taking) return
    const music = midiOnly ? files : files.filter(isMidiFile)
    const audio = midiOnly ? [] : files.filter((file) => !isMidiFile(file))
    void run(music.length ? 'Importing MIDI' : 'Importing audio', async () => {
      if (music.length) {
        setMidiNotice('')
        const { selection, tempoNotice } = await importMidiFiles(music, at, targetId)
        if (selection) {
          select(selection.track, selection.clip)
          setDock('Piano roll')
          setDrumEditor(true)
          setCollapsed(false)
        }
        setMidiNotice(tempoNotice)
      }
      if (audio.length) await importFiles(audio, at, targetId)
    })
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        launcher ||
        modal ||
        document.querySelector('dialog[open]') ||
        locked ||
        state.recording ||
        (e.target instanceof HTMLElement &&
          e.target.closest('input,select,textarea,[contenteditable]:not([contenteditable=false])'))
      )
        return
      const mod = e.metaKey || e.ctrlKey
      if (
        !mod &&
        !e.altKey &&
        !e.repeat &&
        (e.code === 'KeyR' || e.key.toLowerCase() === 'r' || (recordingMidi && e.key === 'Escape'))
      ) {
        if (track?.kind !== 'midi') return
        e.preventDefault()
        recordMidi()
        return
      }
      if (recordingMidi) return
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        clipAction('duplicate')
      } else if (
        e.code === 'Space' &&
        !(e.target instanceof HTMLElement && e.target.closest('button,a,[role=button]'))
      ) {
        e.preventDefault()
        void play()
      } else if (e.key === 'Home') {
        e.preventDefault()
        seek(0)
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        clipAction('delete')
      } else if (e.key.toLowerCase() === 'm' && !mod && !e.altKey && !e.repeat) {
        e.preventDefault()
        addMarker()
      } else if (e.key.toLowerCase() === 'l' && !mod && !e.altKey && !e.repeat) {
        e.preventDefault()
        toggleLoop()
      } else if (
        e.key.toLowerCase() === 's' &&
        !mod &&
        !e.altKey &&
        (e.shiftKey || !keyboardTrack)
      ) {
        e.preventDefault()
        clipAction('split')
      } else if (e.key === '?') setModal('help')
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  if (launcher)
    return (
      <LoopLauncher
        project={p}
        status={state.status}
        saveError={state.error}
        close={() => setLauncher(false)}
        openTake={(beat) => {
          jumpToMarker(beat)
          setLauncher(false)
        }}
      />
    )

  const loadingMessage = state.ready ? projectLoading : 'Opening studio…'
  return (
    <main className="studio">
      {loadingMessage && (
        <div className="project-loading" role="status">
          <div>
            <img src="../brand/mark.svg" alt="" />
            <LoaderCircle className="project-spinner" aria-hidden="true" />
            <strong>{loadingMessage}</strong>
            <p>Preparing your session and its audio.</p>
          </div>
        </div>
      )}
      <header className="studio-nav">
        <a className="brand" href="../">
          <img src="../brand/mark.svg" alt="" />
          Melodock
        </a>
        <span className="nav-rule" />
        <span className="studio-word">Studio</span>
        <div className="nav-actions">
          <button
            className="text-btn launcher-open"
            aria-label="Open Loop Launcher"
            title="Loop Launcher"
            disabled={locked || taking}
            onClick={() => {
              playbackRequest.current++
              engine.stop()
              setPlaying(false)
              setLauncher(true)
            }}
          >
            <LayoutGrid aria-hidden="true" />
            <span>Loops</span>
          </button>
          <button
            className="text-btn"
            aria-label="Projects"
            title="Projects"
            disabled={locked || taking}
            onClick={showProjects}
          >
            <FolderOpen />
            <span>Projects</span>
          </button>
          <InstallApp disabled={taking || !!loadingMessage} />
          <div className="nav-tools" role="group" aria-label="Studio settings">
            <IconButton
              label="Keyboard shortcuts"
              disabled={taking || !!loadingMessage}
              onClick={() => setModal('help')}
            >
              <Keyboard />
            </IconButton>
            <IconButton
              label="MIDI input"
              className={midi.connected ? 'midi-connected' : undefined}
              aria-haspopup="dialog"
              disabled={locked || taking}
              onClick={() => setModal('midi')}
            >
              <Cable />
            </IconButton>
            <IconButton
              label="Toggle light theme"
              disabled={!!loadingMessage}
              active={light}
              onClick={() => setLight((v) => !v)}
            >
              <SunMoon />
            </IconButton>
          </div>
          <button
            className="primary"
            aria-label="Export"
            title="Export project"
            aria-haspopup="dialog"
            disabled={locked || taking}
            onClick={() => showExport()}
          >
            <Download />
            <span>Export</span>
          </button>
        </div>
      </header>
      <div className="session-heading">
        <div className="session-art" data-demo={demoCover} aria-hidden="true">
          {!demoCover && <Music2 />}
        </div>
        <div>
          <div className="session-kicker">LOCAL SESSION</div>
          <h1>{p.name}</h1>
        </div>
        <span
          className="save-state"
          role="status"
          aria-hidden={!!loadingMessage}
          data-saved={(!state.busy && state.status === 'Saved locally') || undefined}
        >
          {!state.busy && state.status === 'Saved locally' ? <Check /> : <HardDrive />}
          {state.busy || state.status}
        </span>
        <div className="session-actions">
          <IconButton label="Undo" disabled={locked || !canUndo() || taking} onClick={undo}>
            <Undo2 />
          </IconButton>
          <IconButton label="Redo" disabled={locked || !canRedo() || taking} onClick={redo}>
            <Redo2 />
          </IconButton>
          <button
            className="text-btn bordered"
            disabled={locked || taking}
            onClick={() => file.current?.click()}
          >
            <Upload />
            Import audio
          </button>
        </div>
      </div>
      <input
        ref={file}
        type="file"
        aria-label="Audio files"
        hidden
        multiple
        accept="audio/*,.wav,.mp3,.aif,.aiff,.flac,.ogg,.m4a,.webm"
        onChange={(e) => {
          receive(
            Array.from(e.target.files ?? []),
            snapped(engine.position(), snap),
            track?.kind === 'audio' && !track.clips.length ? track.id : undefined,
          )
          e.target.value = ''
        }}
      />
      <input
        ref={midiFile}
        type="file"
        aria-label="MIDI files"
        accept=".mid,.midi,audio/midi,audio/x-midi"
        hidden
        multiple
        onChange={(e) => {
          receive(
            Array.from(e.currentTarget.files ?? []),
            snapped(engine.position(), snap),
            undefined,
            true,
          )
          e.currentTarget.value = ''
        }}
      />
      <input
        ref={backupFile}
        type="file"
        accept=".melodock"
        aria-label="Melodock backup file"
        hidden
        onChange={(event) => {
          const chosen = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (chosen) restoreProject(chosen)
        }}
      />
      <section className="transport" aria-label="Transport" data-playing={playing || undefined}>
        <div className="transport-buttons">
          <IconButton label="Return to start" disabled={locked || taking} onClick={() => seek(0)}>
            <SkipBack />
          </IconButton>
          <IconButton label="Stop" disabled={locked} onClick={stop}>
            <Square />
          </IconButton>
          <button
            className="play"
            aria-label={playing ? 'Pause playback' : 'Play arrangement'}
            disabled={locked || !playable || taking}
            onClick={() => void play()}
          >
            {playing ? <Pause /> : <Play />}
          </button>
          <IconButton
            label={state.recording ? 'Finish recording' : 'Record microphone'}
            className={'record ' + (state.recording ? 'recording' : '')}
            disabled={locked || recordingMidi}
            onClick={record}
          >
            {state.recording ? <Mic /> : <Circle />}
          </IconButton>
          <IconButton
            label="Recording input settings"
            disabled={locked || recordingMidi}
            onClick={() => setModal('recording-input')}
          >
            <MicVocal />
          </IconButton>
          {track?.kind === 'midi' && (
            <IconButton
              label={recordingMidi ? 'Finish MIDI recording' : 'Record MIDI'}
              className={'midi-record ' + (recordingMidi ? 'recording' : '')}
              disabled={locked || state.recording}
              active={recordingMidi}
              onClick={recordMidi}
            >
              <Piano />
            </IconButton>
          )}
        </div>
        <div className="clock">
          <Readout />
          <small>BAR · BEAT · 16TH</small>
        </div>
        <div className="tempo">
          <Field
            disabled={locked || taking}
            label="BPM"
            value={p.bpm}
            min={20}
            max={400}
            onCommit={changeProjectTempo}
          />
        </div>
        <span className="signature">4/4</span>
        <IconButton
          label="Metronome"
          disabled={!!loadingMessage}
          active={metro}
          onClick={() => {
            engine.metro = !metro
            setMetro(!metro)
          }}
        >
          <Timer />
        </IconButton>
      </section>
      {state.error && (
        <div className="error" role="alert">
          {state.error}
          <IconButton label="Dismiss message" onClick={() => update({ error: '' })}>
            <X />
          </IconButton>
        </div>
      )}
      {midiNotice && (
        <div className="midi-import-notice">
          <span role="status">{midiNotice}</span>
          <IconButton label="Dismiss MIDI import message" onClick={() => setMidiNotice('')}>
            <X />
          </IconButton>
        </div>
      )}
      <div className="work-area" inert={locked || state.recording}>
        <Timeline
          p={arrangement}
          inert={recordingMidi}
          recordingClip={take?.clip.id}
          selected={clip?.id ?? ''}
          trackId={track?.id ?? ''}
          trackCue={trackCue}
          computerPiano={!!keyboardTrack && !keyboardDrums}
          snap={snap}
          toggleSnap={() => setSnap((v) => !v)}
          toggleLoop={toggleLoop}
          onMarkers={() => setModal('markers')}
          timelineCue={timelineCue}
          jumpToMarker={jumpToMarker}
          changeLoop={changeLoop}
          clearLoop={clearLoop}
          clearLoopAt={clearLoopAt}
          select={select}
          seek={seek}
          onAdd={() => setModal('tracks')}
          onInspect={inspect}
          onDetectTempo={clip?.kind === 'audio' ? showTempoFinder : undefined}
          onEdit={clipAction}
          onDropFiles={receive}
          move={(t, c, start) =>
            edit((pr) => {
              pr.tracks.find((tr) => tr.id === t.id)!.clips.find((cl) => cl.id === c.id)!.start =
                start
            })
          }
          mix={(t, key) =>
            edit((pr) => {
              pr.tracks.find((tr) => tr.id === t.id)![key] = !t[key]
            }, true)
          }
        />
        <section
          className="dock"
          aria-label="Editors"
          style={{ height: collapsed ? 44 : editorHeight }}
        >
          <div
            className="resize"
            role="separator"
            aria-label="Resize editor"
            aria-orientation="horizontal"
            aria-valuemin={170}
            aria-valuemax={550}
            aria-valuenow={editorHeight}
            tabIndex={0}
            onKeyDown={(e) => {
              if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
                e.preventDefault()
                resizeEditor((v) => clamp(v + (e.key === 'ArrowUp' ? 20 : -20), 170, 550))
              }
            }}
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                setCollapsed(false)
                resizeEditor(clamp(window.innerHeight - e.clientY - 28, 170, 550))
              }
            }}
          />
          <div className="dock-bar">
            <div className="dock-tabs">
              {dockTabs.map((name) => (
                <button
                  key={name}
                  disabled={recordingMidi}
                  aria-pressed={dock === name && !collapsed}
                  onClick={() => {
                    if (name === 'Piano roll') piano()
                    else {
                      setDock(name)
                      setCollapsed(false)
                    }
                  }}
                >
                  {name === 'Mixer' ? (
                    <SlidersVertical />
                  ) : name === 'Effects' ? (
                    <Waves />
                  ) : name === 'Inspector' ? (
                    <Settings2 />
                  ) : name === 'Automation' ? (
                    <Spline />
                  ) : samplerTrack ? (
                    <AudioLines />
                  ) : padTrack ? (
                    <Drum />
                  ) : (
                    <Piano />
                  )}
                  {name === 'Piano roll' && padTrack ? (samplerTrack ? 'Sampler' : 'Drums') : name}
                </button>
              ))}
            </div>
            <IconButton
              label={collapsed ? 'Expand editor' : 'Collapse editor'}
              disabled={recordingMidi}
              onClick={() => setCollapsed((v) => !v)}
            >
              {collapsed ? <ChevronUp /> : <ChevronDown />}
            </IconButton>
          </div>
          {!collapsed &&
            (dock === 'Mixer' ? (
              <Mixer
                p={p}
                playing={playing}
                effects={(target) => {
                  select(target)
                  setDock('Effects')
                  setCollapsed(false)
                }}
              />
            ) : dock === 'Automation' ? (
              track ? (
                <Suspense fallback={<p className="empty">Opening automation…</p>}>
                  <AutomationEditor project={p} track={track} select={select} snap={snap} />
                </Suspense>
              ) : (
                <p className="empty">Add a track to automate its volume or pan.</p>
              )
            ) : dock === 'Effects' ? (
              track ? (
                <Suspense fallback={<p className="empty">Opening effects…</p>}>
                  <EffectsPanel
                    key={track.id}
                    track={track}
                    tracks={p.tracks}
                    select={select}
                    exportTrack={showExport}
                    transport={{
                      playing,
                      available: playable && !locked && !taking,
                      toggle: () => void play(),
                    }}
                  />
                </Suspense>
              ) : (
                <p className="empty">Add a track to use effects.</p>
              )
            ) : dock === 'Inspector' ? (
              track ? (
                <Inspector
                  key={track.id}
                  p={p}
                  c={clip}
                  t={track}
                  onDetectTempo={showTempoFinder}
                />
              ) : (
                <p className="empty">Select a track to inspect its settings.</p>
              )
            ) : track && rollClip?.kind === 'midi' ? (
              showingDrums ? (
                <DrumMachine
                  key={rollClip.id}
                  track={track}
                  clip={rollClip}
                  recording={recordingMidi}
                  midiPitches={midi.pitches}
                  velocity={drumVelocity}
                  setVelocity={(value) => setPerformance('drumVelocity', value)}
                  chooseKit={() => openInstruments(track.id)}
                  showPianoRoll={() => setDrumEditor(false)}
                  copiedBar={copiedDrumBar}
                  copyBar={setCopiedDrumBar}
                />
              ) : (
                <PianoRoll
                  key={rollClip.id}
                  t={track}
                  c={rollClip}
                  locked={locked || state.recording}
                  recording={recordingMidi}
                  midiPitches={[...midi.pitches, ...keyboardPitches]}
                  bottom={octave}
                  shiftOctave={changeKeyboardOctave}
                  velocity={velocity}
                  setVelocity={(value) => setPerformance('velocity', value)}
                  chooseInstrument={() => openInstruments(track.id)}
                  showDrums={padTrack ? () => setDrumEditor(true) : undefined}
                />
              )
            ) : (
              <div className="empty">
                {track?.kind === 'midi'
                  ? 'Play the selected track with the computer keyboard. Select a MIDI clip to edit notes, or '
                  : 'Select an instrument clip or '}
                <button
                  disabled={locked || state.recording}
                  onClick={() => openInstruments(track?.kind === 'midi' ? track.id : '')}
                >
                  {track?.kind === 'midi' ? 'change the instrument' : 'add an instrument track'}
                </button>
                .
              </div>
            ))}
        </section>
      </div>
      <footer className="status-bar">
        <span>
          <i className={taking ? 'red' : ''} />
          {recordingMidi
            ? 'Recording MIDI'
            : state.recording
              ? 'Recording microphone'
              : playing
                ? 'Playing'
                : 'Transport stopped'}
        </span>
        <span>{p.tracks.length} tracks</span>
        <span>{Math.ceil(endOf(p) / 4)} bars</span>
        {state.recording && modal !== 'recording-input' && (
          <Suspense>
            <RecordingMeter />
          </Suspense>
        )}
        {keyboardTrack && (collapsed || dock !== 'Piano roll' || rollClip?.kind !== 'midi') && (
          <span
            className="keyboard-ready"
            title={
              keyboardDrums
                ? 'Play the drum pads with A S D F G H J K. Press R to record.'
                : [...pianoLetters].join(' ') +
                  ' / ' +
                  pianoUpperLabels +
                  ' · Z/X changes octave · R records'
            }
          >
            <Keyboard size={14} />{' '}
            {keyboardDrums ? (
              <kbd>A S D F G H J K</kbd>
            ) : (
              <>
                <span aria-label="Computer keyboard range">{keyboardRange(octave)}</span>
                <kbd>A…K / 1…=</kbd>
                <kbd>Z / X</kbd>
              </>
            )}
          </span>
        )}
        <span className="status-end">Web Audio · Stereo</span>
      </footer>
      {modal === 'recording-input' && (
        <Suspense
          fallback={
            <p className="empty" role="status">
              Opening recording input…
            </p>
          }
        >
          <RecordingInputSettings
            input={state.recordingInput}
            active={state.recording}
            tracks={p.tracks.filter((candidate) => candidate.kind === 'audio')}
            target={recordTarget?.id ?? ''}
            setTarget={setRecordTargetId}
            close={() => setModal(null)}
          />
        </Suspense>
      )}
      {modal === 'tracks' && (
        <Dialog title="Add a track" close={() => setModal(null)}>
          <button className="choice" onClick={() => add('audio')}>
            <AudioWaveform />
            <span>
              <strong>Audio track</strong>
              <small>Arrange recorded sound</small>
            </span>
            <Plus />
          </button>
          <button className="choice" onClick={() => openInstruments()}>
            <Piano />
            <span>
              <strong>Instrument track</strong>
              <small>Choose a sound from the instrument library</small>
            </span>
            <ChevronRight />
          </button>
          <button className="choice" onClick={() => add('midi', defaultDrumKit)}>
            <Drum />
            <span>
              <strong>Drum machine</strong>
              <small>Build a beat with the 16-step sequencer</small>
            </span>
            <Plus />
          </button>
          <button className="choice" onClick={() => add('midi', samplerInstrument)}>
            <AudioLines />
            <span>
              <strong>Sampler</strong>
              <small>Play and sequence your own audio samples</small>
            </span>
            <Plus />
          </button>
          <button
            className="choice"
            onClick={() => {
              flushSync(() => setModal(null))
              midiFile.current?.click()
            }}
          >
            <FileMusic />
            <span>
              <strong>Import MIDI</strong>
              <small>Open .mid or .midi files at the playhead</small>
            </span>
            <Upload />
          </button>
        </Dialog>
      )}
      {modal === 'instruments' && (
        <InstrumentLibrary
          track={p.tracks.find((candidate) => candidate.id === instrumentTrackId)}
          choose={chooseInstrument}
          close={() => setModal(null)}
        />
      )}
      {modal === 'export' && (
        <ExportDialog
          name={exportTrack?.name ?? p.name}
          stem={!!exportTrack}
          hasMidi={p.tracks.some(hasMidiNotes)}
          canRender={endOf(p) > 0}
          close={() => setModal(null)}
          save={startExport}
          downloadBackup={exportTrack ? undefined : downloadBackup}
        />
      )}
      {modal === 'tempo' && TempoFinderDialog && track && clip?.kind === 'audio' && (
        <TempoFinderDialog
          key={clip.id}
          clip={clip}
          trackId={track.id}
          projectBpm={p.bpm}
          close={() => setModal(null)}
        />
      )}
      {modal === 'projects' && (
        <Dialog title="Local projects" close={() => setModal(null)}>
          <div className="project-fields">
            <label className="field">
              Session name
              <input
                defaultValue={p.name}
                onBlur={(e) => {
                  const name = e.target.value.trim()
                  if (name && name !== p.name)
                    edit((pr) => {
                      pr.name = name
                    })
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                }}
              />
            </label>
            <label className="field">
              Project key
              <select
                value={p.musicalKey ?? ''}
                onChange={(event) => {
                  const key = event.currentTarget.value
                  changeProjectKey(isMusicalKey(key) ? key : undefined)
                }}
              >
                <option value="">Not set</option>
                {musicalKeys.map((key) => (
                  <option key={key}>{key}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="small-actions">
            <button onClick={() => openProject('new')}>
              <Plus />
              New session
            </button>
            <button onClick={() => setModal('starters')}>
              <LayoutGrid />
              Browse starters
            </button>
            <button onClick={showDemos}>
              <Music2 />
              Browse demos
            </button>
          </div>
          <div className="small-actions">
            <button
              disabled={!p.tracks.some(hasMidiNotes)}
              onClick={() => {
                setModal(null)
                void run('Exporting MIDI', () => exportMidi())
              }}
            >
              <FileMusic />
              Export MIDI
            </button>
            <button onClick={downloadBackup}>
              <Download />
              Download backup
            </button>
            <button
              onClick={() => {
                flushSync(() => setModal(null))
                backupFile.current?.click()
              }}
            >
              <Upload />
              Restore backup
            </button>
            <button onClick={() => setModal('storage')}>
              <HardDrive />
              Manage storage
            </button>
          </div>
          <p className="backup-note">
            Backups include editable tracks and source audio. Restoring creates a new local session.
          </p>
          <div className="library">
            {items.map((e) => (
              <button
                className="choice"
                key={e.project.id}
                onClick={() => openProject(e.project.id)}
              >
                <FolderOpen />
                <span>
                  <strong>{e.project.id === p.id ? p.name : e.project.name}</strong>
                  <small>
                    {e.project.tracks.length} tracks · {e.project.bpm} BPM
                  </small>
                </span>
                {e.project.id === p.id && <Check />}
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {modal === 'starters' && (
        <ProjectStarters close={() => setModal(null)} back={showProjects} create={openProject} />
      )}
      {modal === 'demos' && (
        <ProjectDemos
          demos={demos}
          close={() => setModal(null)}
          back={showProjects}
          create={openProject}
        />
      )}
      {modal === 'storage' && <ProjectStorage activeId={p.id} close={showProjects} />}
      {modal === 'markers' && (
        <Markers
          project={p}
          close={() => setModal(null)}
          add={addMarker}
          go={(beat) => {
            setModal(null)
            jumpToMarker(beat)
          }}
        />
      )}
      {modal === 'midi' && (
        <Dialog title="MIDI input" close={() => setModal(null)}>
          <MidiInputSettings
            input={midi}
            trackName={track?.kind === 'midi' ? track.name : undefined}
          />
        </Dialog>
      )}
      {modal === 'help' && (
        <Dialog title="Keyboard shortcuts" close={() => setModal(null)}>
          <dl className="shortcuts">
            {[
              ['Play / pause', 'Space'],
              ['Return to start', 'Home'],
              ['Toggle loop playback', 'L'],
              ['Add a timeline marker', 'M'],
              ['Adjust focused loop edge', '← / →'],
              ['Clear loop and seek', 'Double-click outside the loop'],
              ['Zoom arrangement', '+ / − with arrangement focus'],
              ['Reset arrangement zoom', '0 with arrangement focus'],
              ['Split selected clip', 'Shift + S'],
              ['Duplicate clip', '⌘ / Ctrl + D'],
              ['Remove clip', 'Delete'],
              ['Undo', '⌘ / Ctrl + Z'],
              ['Redo', '⌘ / Ctrl + Shift + Z'],
              ['Record or finish MIDI', 'R'],
              ['Play the lower register', [...pianoLetters].join(' ')],
              ['Play the upper register', pianoUpperLabels],
              ['Shift playing range down / up', 'Z / X'],
              ['Play drum pads', 'A S D F G H J K'],
            ].map(([action, key]) => (
              <div key={action}>
                <dt>{action}</dt>
                <dd>
                  <kbd>{key}</kbd>
                </dd>
              </div>
            ))}
          </dl>
        </Dialog>
      )}
    </main>
  )
}
