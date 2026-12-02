import { useEffect, useRef, useState } from 'react'
import type { ItemId, PlaylistItem } from './generated'
import { ItemSummary } from './ItemRow'

type DragSource = { from: 'pool'; id: ItemId } | { from: 'sequence'; index: number }

const searchable = (item: PlaylistItem) =>
  item.type === 'talk'
    ? [item.title, item.conference, ...item.speakers.map((speaker) => speaker.name), ...item.tags]
    : [item.name, item.author, item.slogan, 'ad', ...item.tags]

const matches = (item: PlaylistItem, query: string) => {
  const needle = query.trim().toLowerCase()
  return (
    needle === '' ||
    searchable(item).some((text) => text.toLowerCase().includes(needle))
  )
}

const insert = <A,>(values: A[], index: number, value: A) => [...values.slice(0, index), value, ...values.slice(index)]

export const CraftHistory = ({
  items,
  history,
  onSave,
  onClose,
}: {
  items: PlaylistItem[]
  history: ItemId[]
  onSave: (history: ItemId[]) => void
  onClose: () => void
}) => {
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(history)
  const [query, setQuery] = useState('')
  const [dragged, setDragged] = useState<DragSource>()
  const [dropIndex, setDropIndex] = useState<number>()

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  const byId = new Map(items.map((item) => [item.id, item]))
  const pool = items.filter((item) => matches(item, query))

  const startDrag = (source: DragSource) => (e: React.DragEvent) => {
    e.dataTransfer.setData('text/plain', '')
    e.dataTransfer.effectAllowed = 'copyMove'
    setDragged(source)
  }

  const endDrag = () => {
    setDragged(undefined)
    setDropIndex(undefined)
  }

  const dropAt = (index: number) => {
    if (dragged?.from === 'pool') setDraft(insert(draft, index, dragged.id))
    if (dragged?.from === 'sequence') {
      const without = draft.filter((_, i) => i !== dragged.index)
      setDraft(insert(without, dragged.index < index ? index - 1 : index, draft[dragged.index]))
    }
    endDrag()
  }

  const overItem = (index: number) => (e: React.DragEvent<HTMLLIElement>) => {
    e.preventDefault()
    e.stopPropagation()
    const { top, height } = e.currentTarget.getBoundingClientRect()
    setDropIndex(e.clientY < top + height / 2 ? index : index + 1)
  }

  const save = () => {
    onSave(draft)
    dialog.current?.close()
  }

  return (
    <dialog ref={dialog} className="craft" onClose={onClose}>
      <header>
        <h2>Craft history</h2>
        <span className="hint">Drag talks and ads into the sequence. Drag them back out to remove.</span>
      </header>
      <section
        className="pool"
        onDragOver={(e) => dragged?.from === 'sequence' && e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          if (dragged?.from === 'sequence') setDraft(draft.filter((_, i) => i !== dragged.index))
          endDrag()
        }}
      >
        <input type="search" placeholder="Search title, speaker, tag, conference, library" value={query} onChange={(e) => setQuery(e.target.value)} />
        <ul>
          {pool.map((item) => (
            <li key={item.id} draggable onDragStart={startDrag({ from: 'pool', id: item.id })} onDragEnd={endDrag}>
              <ItemSummary item={item} />
              <button className="icon" title="Append to sequence" onClick={() => setDraft([...draft, item.id])}>
                +
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section
        className={`sequence ${dropIndex === draft.length ? 'drop-end' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDropIndex(draft.length)
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropIndex(undefined)
        }}
        onDrop={(e) => {
          e.preventDefault()
          dropAt(dropIndex ?? draft.length)
        }}
      >
        <ol>
          {draft.map((id, i) => {
            const item = byId.get(id)
            return (
              <li
                key={i}
                draggable
                className={dropIndex === i ? 'drop-before' : ''}
                onDragStart={startDrag({ from: 'sequence', index: i })}
                onDragEnd={endDrag}
                onDragOver={overItem(i)}
              >
                <span className="index">{i + 1}</span>
                {item ? <ItemSummary item={item} /> : <span className="error">Unknown item {id}</span>}
                <button className="icon" title="Remove" onClick={() => setDraft(draft.filter((_, j) => j !== i))}>
                  ×
                </button>
              </li>
            )
          })}
        </ol>
        {draft.length === 0 && <p className="hint">Drop items here.</p>}
      </section>
      <footer className="actions">
        <button className="secondary" onClick={() => setDraft([])} disabled={draft.length === 0}>
          Clear
        </button>
        <span className="spacer" />
        <button className="secondary" onClick={() => dialog.current?.close()}>
          Cancel
        </button>
        <button onClick={save}>Save</button>
      </footer>
    </dialog>
  )
}
