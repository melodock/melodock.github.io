import { useRef, useState } from 'react'
import { AudioLines, Check, Plus, Search, Trash2 } from 'lucide-react'
import {
  effectCatalog,
  effectGroups,
  effectKinds,
  type EffectKind,
  type TrackEffect,
} from '../project/effects'
import {
  cloneEffectChain,
  effectPresetNameLimit,
  readEffectPresets,
  writeEffectPresets,
  type SavedEffectPreset,
} from '../project/effect-presets'
import { effectPresetGroups, factoryEffectPresets } from '../project/factory-effect-chains'
import { factoryStagePresets } from '../project/factory-stage-presets'
import { uid } from '../project/model'
import { Dialog, IconButton } from './controls'
import { effectArt, presetArt } from './library-art'

type BrowserProps = {
  close: () => void
} & (
  | { mode: 'effects'; add: (kind: EffectKind) => void }
  | { mode: 'presets'; chain: TrackEffect[]; apply: (effects: TrackEffect[]) => void }
  | { mode: 'stage'; kind: EffectKind; apply: (effect: TrackEffect) => void }
)

type Entry = {
  key: string
  name: string
  category?: string
  description?: string
  processors?: string[]
  artwork: (typeof effectArt)[EffectKind]
  action: () => void
}

export function EffectBrowser(props: BrowserProps) {
  const { mode, close } = props
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('All')
  const [source, setSource] = useState<'Factory' | 'Saved'>('Factory')
  const [presets, setPresets] = useState(() => (mode === 'presets' ? readEffectPresets() : []))
  const [name, setName] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const results = useRef<HTMLUListElement>(null)
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const searchLabel = mode === 'effects' ? 'Search effects' : 'Search presets'
  const entries = getEntries()

  function matches(...fields: string[]) {
    const text = fields.join(' ').toLowerCase()
    return words.every((word) => text.includes(word))
  }

  function resetScroll() {
    if (results.current) results.current.scrollTop = 0
  }

  function getEntries(): Entry[] {
    if (props.mode === 'effects') {
      return effectKinds.flatMap((kind) => {
        const entry = effectCatalog[kind]
        const { name, group: category, description } = entry
        const keywords = 'keywords' in entry ? entry.keywords : ''
        if (
          (group !== 'All' && category !== group) ||
          !matches(name, category, description, keywords)
        ) {
          return []
        }
        return [
          {
            key: kind,
            name,
            category,
            description,
            artwork: effectArt[kind],
            action: () => props.add(kind),
          },
        ]
      })
    }
    if (props.mode === 'stage') {
      return factoryStagePresets[props.kind]
        .filter(({ name, description }) => matches(name, description))
        .map(({ name, description, stage }) => ({
          key: name,
          name,
          description,
          artwork: effectArt[stage.kind],
          action: () => props.apply(stage.create()),
        }))
    }
    if (source === 'Saved') {
      return presets.flatMap((preset) => {
        const processors = preset.chain.map(({ kind }) => effectCatalog[kind].name)
        if (!matches(preset.name, ...processors)) return []
        return [
          {
            key: preset.id,
            name: preset.name,
            processors,
            artwork: presetArt,
            action: () => props.apply(cloneEffectChain(preset.chain)),
          },
        ]
      })
    }
    return factoryEffectPresets.flatMap(
      ({ name, group: category, description, keywords, stages }) => {
        if (group !== 'All' && category !== group) return []
        const processors = stages.map(({ kind }) => effectCatalog[kind].name)
        if (!matches(name, category, description, keywords ?? '', ...processors)) return []
        const featured = stages.find(({ kind }) => kind !== 'parametric') ?? stages[0]
        return [
          {
            key: name,
            name,
            category,
            description,
            processors,
            artwork: effectArt[featured.kind],
            action: () => props.apply(stages.map((stage) => stage.create())),
          },
        ]
      },
    )
  }

  function persist(next: SavedEffectPreset[]) {
    setError('')
    setNotice('')
    try {
      writeEffectPresets(next)
      setPresets(next)
      return true
    } catch (cause) {
      setError((cause as Error).message)
      return false
    }
  }

  function save() {
    if (props.mode !== 'presets') return
    const { chain } = props
    const title = name.trim()
    if (!title || !chain.length) return
    if (presets.some((preset) => preset.name.toLowerCase() === title.toLowerCase())) {
      setNotice('')
      setError('A preset with that name already exists.')
      return
    }
    if (persist([...presets, { id: uid(), name: title, chain: cloneEffectChain(chain) }])) {
      setSource('Saved')
      setQuery('')
      setName('')
      setNotice(`Saved ${title}`)
      resetScroll()
    }
  }

  return (
    <Dialog
      title={
        mode === 'stage'
          ? `${effectCatalog[props.kind].name} presets`
          : mode === 'effects'
            ? 'Effect library'
            : 'Effect presets'
      }
      className="fx-browser"
      close={close}
    >
      <label className="fx-search">
        <Search aria-hidden="true" />
        <input
          type="search"
          aria-label={searchLabel}
          placeholder={
            mode === 'presets' && source === 'Factory'
              ? 'Search by genre, effect or name'
              : searchLabel
          }
          value={query}
          onChange={(event) => {
            setQuery(event.currentTarget.value)
            resetScroll()
          }}
        />
      </label>
      {mode === 'effects' ? (
        <div className="fx-filters" role="group" aria-label="Effect categories">
          {['All', ...effectGroups].map((category) => (
            <button
              key={category}
              type="button"
              aria-pressed={group === category}
              onClick={() => {
                setGroup(category)
                resetScroll()
              }}
            >
              {category}
            </button>
          ))}
        </div>
      ) : mode === 'presets' ? (
        <div className="fx-preset-toolbar">
          <div className="fx-filters" role="group" aria-label="Preset source">
            {(['Factory', 'Saved'] as const).map((category) => (
              <button
                key={category}
                type="button"
                aria-pressed={source === category}
                onClick={() => {
                  setSource(category)
                  resetScroll()
                }}
              >
                {category}
              </button>
            ))}
          </div>
          {source === 'Factory' && (
            <select
              aria-label="Preset category"
              value={group}
              onChange={(event) => {
                setGroup(event.currentTarget.value)
                resetScroll()
              }}
            >
              <option value="All">All categories</option>
              {effectPresetGroups.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          )}
          <span className="fx-result-count" aria-live="polite">
            {entries.length} {entries.length === 1 ? 'preset' : 'presets'}
          </span>
        </div>
      ) : (
        <p className="fx-hint">Apply settings to this stage. You can undo the change.</p>
      )}
      <ul
        ref={results}
        className="fx-results"
        aria-label={mode === 'effects' ? 'Matching effects' : 'Matching presets'}
      >
        {entries.map((entry) => (
          <li key={entry.key} data-library-art={entry.artwork.sheet} style={entry.artwork.style}>
            <AudioLines aria-hidden="true" />
            <span>
              <strong>{entry.name}</strong>
              {entry.category && <small className="fx-result-category">{entry.category}</small>}
              {entry.description && (
                <small className="fx-result-description">{entry.description}</small>
              )}
              {entry.processors && (
                <small className="fx-result-processors">{entry.processors.join(' › ')}</small>
              )}
            </span>
            <button
              type="button"
              className="text-btn bordered"
              aria-label={(mode === 'effects' ? 'Add ' : 'Apply ') + entry.name}
              onClick={entry.action}
            >
              {mode === 'effects' ? (
                <>
                  <Plus aria-hidden="true" /> Add
                </>
              ) : (
                'Apply'
              )}
            </button>
            {mode === 'presets' && source === 'Saved' && (
              <IconButton
                label={'Delete saved preset ' + entry.name}
                onClick={() => persist(presets.filter((preset) => preset.id !== entry.key))}
              >
                <Trash2 />
              </IconButton>
            )}
          </li>
        ))}
      </ul>
      {!entries.length && (
        <p className="fx-hint">
          {mode === 'presets' && source === 'Saved' && !presets.length
            ? 'Save a chain to reuse it in another track or project.'
            : 'No matches. Try another search.'}
        </p>
      )}
      {mode === 'presets' && (
        <>
          <p className="fx-hint">
            Applying a preset replaces this track’s chain in one undoable edit.
          </p>
          <form
            className="fx-preset-form"
            onSubmit={(event) => {
              event.preventDefault()
              save()
            }}
          >
            <label className="field">
              Save current chain
              <input
                aria-label="Preset name"
                maxLength={effectPresetNameLimit}
                placeholder="Preset name"
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
              />
            </label>
            <button
              type="submit"
              className="text-btn bordered"
              disabled={!props.chain.length || !name.trim()}
            >
              <Check aria-hidden="true" /> Save chain
            </button>
          </form>
          {error && (
            <p className="fx-hint" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="fx-hint" role="status">
              {notice}
            </p>
          )}
        </>
      )}
    </Dialog>
  )
}
