import { useState } from 'react'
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
  factoryEffectPresets,
  readEffectPresets,
  writeEffectPresets,
  type SavedEffectPreset,
} from '../project/effect-presets'
import { uid } from '../project/model'
import { Dialog, IconButton } from './controls'
import { effectArt, presetArt } from './library-art'

export function EffectBrowser({
  mode,
  chain,
  add,
  apply,
  close,
}: {
  mode: 'effects' | 'presets'
  chain: TrackEffect[]
  add: (kind: EffectKind) => void
  apply: (effects: TrackEffect[]) => void
  close: () => void
}) {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('All')
  const [source, setSource] = useState<'Factory' | 'Saved'>('Factory')
  const [presets, setPresets] = useState(readEffectPresets)
  const [name, setName] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const matches = (...fields: string[]) =>
    words.every((word) => fields.join(' ').toLowerCase().includes(word))
  const entries =
    mode === 'effects'
      ? effectKinds.flatMap((kind) => {
          const { name, group: category, description } = effectCatalog[kind]
          return (group === 'All' || category === group) && matches(name, category, description)
            ? [
                {
                  key: kind,
                  name,
                  category,
                  description,
                  artwork: effectArt[kind],
                  action: () => add(kind),
                },
              ]
            : []
        })
      : source === 'Factory'
        ? factoryEffectPresets
            .filter(({ name, group, description }) => matches(name, group, description))
            .map(({ name, group, description, effects }) => ({
              key: name,
              name,
              category: group,
              description,
              artwork: presetArt,
              action: () => apply(effects()),
            }))
        : presets.flatMap((preset) => {
            const description = preset.chain
              .map((effect) => effectCatalog[effect.kind].name)
              .join(' · ')
            return matches(preset.name, description)
              ? [
                  {
                    key: preset.id,
                    name: preset.name,
                    description,
                    category: '',
                    artwork: presetArt,
                    action: () => apply(cloneEffectChain(preset.chain)),
                  },
                ]
              : []
          })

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
    }
  }

  return (
    <Dialog
      title={mode === 'effects' ? 'Effect library' : 'Effect presets'}
      className="fx-browser"
      close={close}
    >
      <label className="fx-search">
        <Search aria-hidden="true" />
        <input
          type="search"
          aria-label={mode === 'effects' ? 'Search effects' : 'Search presets'}
          placeholder={mode === 'effects' ? 'Search effects' : 'Search presets'}
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      </label>
      {mode === 'effects' ? (
        <div className="fx-filters" role="group" aria-label="Effect categories">
          {['All', ...effectGroups].map((category) => (
            <button
              key={category}
              type="button"
              aria-pressed={group === category}
              onClick={() => setGroup(category)}
            >
              {category}
            </button>
          ))}
        </div>
      ) : (
        <div className="fx-filters" role="group" aria-label="Preset source">
          {(['Factory', 'Saved'] as const).map((category) => (
            <button
              key={category}
              type="button"
              aria-pressed={source === category}
              onClick={() => setSource(category)}
            >
              {category}
            </button>
          ))}
        </div>
      )}
      <ul
        className="fx-results"
        aria-label={mode === 'effects' ? 'Matching effects' : 'Matching presets'}
      >
        {entries.map((entry) => (
          <li key={entry.key} data-library-art={entry.artwork.sheet} style={entry.artwork.style}>
            <AudioLines aria-hidden="true" />
            <span>
              <strong>{entry.name}</strong>
              {entry.category && <small className="fx-result-category">{entry.category}</small>}
              <small className="fx-result-description">{entry.description}</small>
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
              disabled={!chain.length || !name.trim()}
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
