import { useRef, useState } from 'react'
import { bffGet } from './bff/client'
import type { ItemPreview } from './bff/routes'
import type { ItemId, ItemPredicate, ItemRef } from './generated'
import { formatDuration, hit, tagHit } from './ItemRow'

// One request per item, shared by every place that shows it. Failures are dropped so they can be retried.
const cache = new Map<ItemId, Promise<ItemPreview>>()

const loadPreview = (id: ItemId) => {
  const cached = cache.get(id)
  if (cached) return cached
  const loading = bffGet('/bff/items/:id/preview', { id })
  loading.catch(() => cache.delete(id))
  cache.set(id, loading)
  return loading
}

const about = (highlight: ItemPredicate | undefined, field: string) => hit(highlight !== undefined && field in highlight)

const PreviewDetails = ({ preview, highlight }: { preview: ItemPreview; highlight: ItemPredicate | undefined }) =>
  preview.kind === 'talk' ? (
    <>
      <span className="title-row">
        {preview.upcoming && <span className="upcoming">Upcoming</span>}
        <span className="preview-title">{preview.title}</span>
      </span>
      <span className="meta preview-meta">
        <span className={about(highlight, 'speakerCountry') || about(highlight, 'speakerGender') || about(highlight, 'speaker')}>
          {preview.speakers.map((speaker) => (speaker.country ? `${speaker.name} (${speaker.country})` : speaker.name)).join(', ')}
        </span>{' '}
        · <span className={about(highlight, 'conference')}>{preview.conference}</span> ·{' '}
        <span className={about(highlight, 'maxDurationSeconds')}>{formatDuration(preview.durationSeconds)}</span>
      </span>
    </>
  ) : (
    <>
      <span className="title-row">
        <span className={`sponsored ${about(highlight, 'kind') ?? ''}`}>Ad</span>
        <span className="preview-title">{preview.title}</span>
      </span>
      <span className="meta preview-meta">
        <span className={about(highlight, 'author')}>{preview.author}</span>
      </span>
      <span className="preview-meta slogan">{preview.slogan}</span>
    </>
  )

type Hover = { anchor: DOMRect; preview?: ItemPreview; failed?: boolean }

// An item named in the trace. Hovering it fetches the full preview from the frontend's own backend, with the part
// `highlight` is about (e.g. the duration, for a duration rule) highlighted as in the playlist.
export const PreviewedItem = ({ item, highlight }: { item: ItemRef; highlight?: ItemPredicate }) => {
  const [hover, setHover] = useState<Hover>()
  const ref = useRef<HTMLSpanElement>(null)
  // Ignores a preview that arrives after the pointer has left.
  const hovering = useRef(false)

  const enter = () => {
    const anchor = ref.current?.getBoundingClientRect()
    if (!anchor) return
    hovering.current = true
    setHover({ anchor })
    loadPreview(item.id).then(
      (preview) => hovering.current && setHover({ anchor, preview }),
      () => hovering.current && setHover({ anchor, failed: true }),
    )
  }

  const leave = () => {
    hovering.current = false
    setHover(undefined)
  }

  return (
    <span ref={ref} className="previewed" onMouseEnter={enter} onMouseLeave={leave}>
      {item.title}
      {hover && (
        // Fixed, so the trace's scrolling containers can't clip it.
        <span
          className={`preview-card ${hover.preview?.kind ?? 'loading'}`}
          role="tooltip"
          style={{ left: hover.anchor.left, top: hover.anchor.bottom + 6 }}
        >
          {hover.preview ? (
            <>
              <span className="preview-image">
                <img src={hover.preview.imageUrl} alt="" />
              </span>
              <span className="preview-text">
                <PreviewDetails preview={hover.preview} highlight={highlight} />
                <span className="tags">
                  {hover.preview.tags.map((tag) => (
                    <span key={tag} className={tagHit(tag, highlight)}>
                      {tag}
                    </span>
                  ))}
                </span>
              </span>
            </>
          ) : (
            <span className={`preview-status ${hover.failed ? 'error' : 'hint'}`}>
              {hover.failed ? 'Preview unavailable' : 'Loading preview...'}
            </span>
          )}
        </span>
      )}
    </span>
  )
}
