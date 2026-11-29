import { useState } from 'react'
import { Download } from 'lucide-react'
import {
  exportRates,
  mp3Bitrates,
  type AudioExportSettings,
  type ExportSettings,
} from '../project/export-settings'
import { Dialog } from './controls'

const formats = [
  { id: 'wav', name: 'WAV', description: 'Uncompressed stereo audio' },
  { id: 'mp3', name: 'MP3', description: 'Compressed stereo audio for sharing' },
  { id: 'mid', name: 'MIDI', description: 'Editable notes and tempo' },
] as const

export function ExportDialog({
  name,
  stem,
  hasMidi,
  close,
  save,
}: {
  name: string
  stem: boolean
  hasMidi: boolean
  close: () => void
  save: (settings: ExportSettings) => void
}) {
  const [format, setFormat] = useState<ExportSettings['format']>('wav')
  const [rate, setRate] = useState<AudioExportSettings['rate']>(44100)
  const [depth, setDepth] = useState<16 | 24>(16)
  const [bitrate, setBitrate] = useState<(typeof mp3Bitrates)[number]>(192)
  const label = format === 'mid' ? 'MIDI' : format.toUpperCase()
  return (
    <Dialog
      title={stem ? 'Export track' : 'Export project'}
      className="export-dialog"
      close={close}
    >
      <p className="export-target">{name}</p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          save(
            format === 'wav'
              ? { format, rate, depth }
              : format === 'mp3'
                ? { format, rate, bitrate }
                : { format },
          )
        }}
      >
        <fieldset className="export-formats">
          <legend>File format</legend>
          {formats
            .filter(({ id }) => id !== 'mid' || !stem)
            .map(({ id, name, description }) => (
              <label key={id} className="export-format">
                <input
                  type="radio"
                  name="format"
                  aria-label={name}
                  checked={format === id}
                  disabled={id === 'mid' && !hasMidi}
                  onChange={() => setFormat(id)}
                />
                <span>
                  <strong>{name}</strong>
                  <small>
                    {id === 'mid' && !hasMidi ? 'Add MIDI notes to export' : description}
                  </small>
                </span>
              </label>
            ))}
        </fieldset>
        {format !== 'mid' ? (
          <div className="export-settings">
            <label className="field">
              Sample rate
              <select
                aria-label="Sample rate"
                value={rate}
                onChange={(event) => {
                  setRate(event.currentTarget.value === '48000' ? 48000 : 44100)
                }}
              >
                {exportRates.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate / 1000} kHz
                  </option>
                ))}
              </select>
            </label>
            {format === 'wav' ? (
              <label className="field">
                Bit depth
                <select
                  aria-label="Bit depth"
                  value={depth}
                  onChange={(event) => {
                    setDepth(event.currentTarget.value === '24' ? 24 : 16)
                  }}
                >
                  <option value="16">16-bit PCM</option>
                  <option value="24">24-bit PCM</option>
                </select>
              </label>
            ) : (
              <label className="field">
                MP3 bitrate
                <select
                  aria-label="MP3 bitrate"
                  value={bitrate}
                  onChange={(event) => {
                    const requested = Number(event.currentTarget.value)
                    const value = mp3Bitrates.find((rate) => rate === requested)
                    if (value) setBitrate(value)
                  }}
                >
                  {mp3Bitrates.map((rate) => (
                    <option key={rate} value={rate}>
                      {rate} kbps
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        ) : (
          <p className="export-target">
            MIDI carries instrument notes and timing. Use an audio format to include recordings and
            effects.
          </p>
        )}
        <button type="submit" className="primary export-submit">
          <Download aria-hidden="true" /> Export {label}
        </button>
      </form>
    </Dialog>
  )
}
