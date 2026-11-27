import { LocateFixed, Plus, Trash2 } from 'lucide-react'
import {
  markerNameLimit,
  orderedMarkers,
  type Project,
  type TimelineMarker,
} from '../project/model'
import { edit } from '../project/session'
import { Dialog, IconButton } from './controls'
import { Field } from './Inspector'

interface Props {
  project: Project
  close: () => void
  add: () => void
  go: (beat: number) => void
}

export function Markers({ project, close, add, go }: Props) {
  const markers = orderedMarkers(project)
  function update(marker: TimelineMarker, fields: Partial<Pick<TimelineMarker, 'name' | 'beat'>>) {
    edit((session) => {
      session.markers = session.markers?.map((entry) =>
        entry.id === marker.id ? { ...entry, ...fields } : entry,
      )
    }, true)
  }

  return (
    <Dialog title="Timeline markers" close={close}>
      <div className="small-actions">
        <button onClick={add}>
          <Plus />
          Add at playhead
        </button>
      </div>
      {markers.length === 0 ? (
        <p className="marker-empty">Add a marker to return to this point in the arrangement.</p>
      ) : (
        <ol className="marker-list">
          {markers.map((marker) => (
            <li key={marker.id}>
              <label className="field marker-name">
                Marker name
                <input
                  key={marker.id + marker.name}
                  maxLength={markerNameLimit}
                  defaultValue={marker.name}
                  onBlur={(event) => {
                    const name = event.currentTarget.value.trim()
                    if (name && name !== marker.name) update(marker, { name })
                    else event.currentTarget.value = marker.name
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur()
                  }}
                />
              </label>
              <Field
                label="Marker beat"
                value={marker.beat + 1}
                min={1}
                max={Number.MAX_SAFE_INTEGER}
                onCommit={(beat) => update(marker, { beat: beat - 1 })}
              />
              <IconButton label={'Go to ' + marker.name} onClick={() => go(marker.beat)}>
                <LocateFixed />
              </IconButton>
              <IconButton
                label={'Delete ' + marker.name}
                onClick={() =>
                  edit((session) => {
                    session.markers = session.markers?.filter((entry) => entry.id !== marker.id)
                  }, true)
                }
              >
                <Trash2 />
              </IconButton>
            </li>
          ))}
        </ol>
      )}
    </Dialog>
  )
}
