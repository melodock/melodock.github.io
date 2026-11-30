import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { AudioWaveform, Piano, Volume2 } from 'lucide-react'
import { edit, engine } from '../project/session'
import type { Project, Track } from '../project/model'
import { activeEffects } from '../project/effects'

function Fader({
  label,
  value,
  min,
  max,
  change,
  commit,
  vertical = false,
  automated = false,
  playing = false,
}: {
  label: string
  value: number
  min: number
  max: number
  vertical?: boolean
  automated?: boolean
  playing?: boolean
  change: (v: number) => void
  commit: (v: number) => void
}) {
  const [draft, setDraft] = useState<number | null>(null)
  const end = () => {
    if (draft !== null && draft !== value) commit(draft)
    setDraft(null)
  }
  return (
    <input
      type="range"
      className={vertical ? 'level-slider' : 'pan-slider'}
      aria-label={label}
      title={automated ? 'Controlled by automation during playback' : undefined}
      disabled={automated && playing}
      min={min}
      max={max}
      step=".01"
      value={draft ?? value}
      onChange={(e) => {
        const v = e.currentTarget.valueAsNumber
        setDraft(v)
        change(v)
      }}
      onPointerUp={end}
      onKeyUp={end}
      onBlur={end}
      onPointerCancel={end}
    />
  )
}
function Meter({ track }: { track: Track }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let frame = 0
    const data = new Float32Array(256)
    function read() {
      let peak = 0
      if (engine.playing) {
        const strip = engine.strips.get(track.id)
        if (strip) {
          strip.meter.getFloatTimeDomainData(data)
          for (const n of data) peak = Math.max(peak, Math.abs(n))
        }
      }
      if (ref.current)
        ref.current.style.transform =
          'scaleY(' + Math.max(0, (Math.log10(Math.max(0.001, peak)) * 20 + 60) / 60) + ')'
      frame = requestAnimationFrame(read)
    }
    read()
    return () => cancelAnimationFrame(frame)
  }, [track.id])
  return (
    <div className="meter" aria-hidden="true">
      <div ref={ref} />
    </div>
  )
}
const db = (v: number) => (v === 0 ? '−∞ dB' : (20 * Math.log10(v)).toFixed(1) + ' dB')
export function Mixer({
  p,
  playing,
  effects,
}: {
  p: Project
  playing: boolean
  effects: (track: Track) => void
}) {
  function strip(t: Track, key: 'pan' | 'gain', v: number, commit: boolean) {
    if (commit)
      edit((project) => {
        project.tracks.find((track) => track.id === t.id)![key] = v
      }, true)
    else
      engine.mix({
        ...p,
        tracks: p.tracks.map((track) => (track.id === t.id ? { ...track, [key]: v } : track)),
      })
  }
  return (
    <div className="mixer" aria-label="Mixing console">
      {p.tracks.map((t, i) => (
        <div className="channel" key={t.id} style={{ '--track': t.color } as CSSProperties}>
          <div className="channel-title">
            {t.kind === 'audio' ? <AudioWaveform /> : <Piano />}
            <strong>{t.name}</strong>
            <span>{String(i + 1).padStart(2, '0')}</span>
          </div>
          <div className="pan-line">
            <span>L</span>
            <Fader
              label={t.name + ' pan'}
              value={t.pan}
              automated={!!t.automation?.pan?.length}
              playing={playing}
              min={-1}
              max={1}
              change={(v) => strip(t, 'pan', v, false)}
              commit={(v) => strip(t, 'pan', v, true)}
            />
            <span>R</span>
          </div>
          <div className="fader-row">
            <Fader
              label={t.name + ' volume'}
              value={t.gain}
              automated={!!t.automation?.gain?.length}
              playing={playing}
              min={0}
              max={1.5}
              change={(v) => strip(t, 'gain', v, false)}
              commit={(v) => strip(t, 'gain', v, true)}
              vertical
            />
            <Meter track={t} />
            <div className="fader-scale">
              <span>+3</span>
              <span>−6</span>
              <span>−18</span>
              <span>−∞</span>
            </div>
          </div>
          <div className="channel-foot">
            <span>{db(t.gain)}</span>
            <div className="ms">
              <button
                type="button"
                className="fx-mixer"
                aria-label={'Effects for ' + t.name}
                title={'Effects for ' + t.name}
                data-active={activeEffects(t).length > 0 || undefined}
                onClick={() => effects(t)}
              >
                FX
              </button>
              {(['mute', 'solo'] as const).map((key) => (
                <button
                  key={key}
                  aria-label={key + ' mixer ' + t.name}
                  aria-pressed={t[key]}
                  onClick={() =>
                    edit((project) => {
                      project.tracks.find((tr) => tr.id === t.id)![key] = !t[key]
                    }, true)
                  }
                >
                  {key[0].toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>
      ))}
      <div className="channel master" style={{ '--track': '#d8cedf' } as CSSProperties}>
        <div className="channel-title">
          <Volume2 />
          <strong>Master</strong>
        </div>
        <div className="master-out">Stereo out</div>
        <div className="fader-row">
          <Fader
            label="Master volume"
            value={p.master}
            min={0}
            max={1}
            vertical
            change={(v) => engine.mix({ ...p, master: v })}
            commit={(v) =>
              edit((project) => {
                project.master = v
              }, true)
            }
          />
          <div className="fader-scale">
            <span>0</span>
            <span>−6</span>
            <span>−18</span>
            <span>−∞</span>
          </div>
        </div>
        <div className="channel-foot">{db(p.master)}</div>
      </div>
    </div>
  )
}
