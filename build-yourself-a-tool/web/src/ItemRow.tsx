import type { Ad, ItemPredicate, PlaylistItem, Talk } from './generated'

export const formatDuration = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export const itemTitle = (item: PlaylistItem) => (item.type === 'talk' ? item.title : item.name)

export const hit = (active: boolean) => (active ? 'hit' : undefined)

// Whether a tag is the one the predicate is about.
export const tagHit = (tag: string, highlight: ItemPredicate | undefined) =>
  hit(highlight !== undefined && 'hasTag' in highlight && highlight.hasTag === tag)

const Tags = ({ tags, highlight }: { tags: string[]; highlight?: ItemPredicate }) => (
  <div className="tags">
    {tags.map((tag) => (
      <span key={tag} className={tagHit(tag, highlight)}>
        {tag}
      </span>
    ))}
  </div>
)

const linkLabel = (talk: Talk) => (talk.upcoming ? 'See the agenda' : 'Watch on YouTube')

const TalkBody = ({ talk, highlight }: { talk: Talk; highlight?: ItemPredicate }) => (
  <>
    <img src={talk.thumbnailUrl} alt="" />
    <div>
      <div className="title-row">
        {talk.upcoming && <span className="upcoming">Upcoming</span>}
        <span className="title">{talk.title}</span>
        <a className="play" href={talk.url} target="_blank" rel="noreferrer" title={linkLabel(talk)} aria-label={linkLabel(talk)}>
          ▶
        </a>
      </div>
      <div className="meta">
        <span className={hit(highlight !== undefined && ('speakerCountry' in highlight || 'speakerGender' in highlight || 'speaker' in highlight))}>
          {talk.speakers.map((speaker) => speaker.name).join(', ')}
        </span>{' '}
        · <span className={hit(highlight !== undefined && 'conference' in highlight)}>{talk.conference}</span> ·{' '}
        <span className={hit(highlight !== undefined && 'maxDurationSeconds' in highlight)}>
          {formatDuration(talk.durationSeconds)}
        </span>
      </div>
      <Tags tags={talk.tags} highlight={highlight} />
    </div>
  </>
)

const AdBody = ({ ad, highlight }: { ad: Ad; highlight?: ItemPredicate }) => (
  <>
    <div className="logo">
      <img src={ad.logoUrl} alt="" />
    </div>
    <div>
      <div className="title-row">
        <span className={`sponsored ${hit(highlight !== undefined && 'kind' in highlight) ?? ''}`}>Ad</span>
        <a className="title" href={ad.url} target="_blank" rel="noreferrer">
          {ad.name}
        </a>
      </div>
      <div className="meta">
        <span className={hit(highlight !== undefined && 'author' in highlight)}>{ad.author}</span>
      </div>
      <div className="slogan">{ad.slogan}</div>
      <Tags tags={ad.tags} highlight={highlight} />
    </div>
  </>
)

export const ItemRow = ({
  item,
  position,
  highlight,
  reference,
  onRemove,
}: {
  item: PlaylistItem
  position: number
  highlight?: ItemPredicate
  // Set when something being hovered elsewhere points at this item; says what it is to that thing.
  reference?: string
  onRemove?: () => void
}) => (
  <div className={`item ${item.type} ${reference ? 'referenced' : ''} ${onRemove ? 'removable' : ''}`}>
    {reference && <span className="reference-label">{reference}</span>}
    {onRemove && (
      <button className="icon remove-item" onClick={onRemove} title="Remove from history" aria-label="Remove from history">
        ×
      </button>
    )}
    <span className="index">{position}</span>
    {item.type === 'talk' ? <TalkBody talk={item} highlight={highlight} /> : <AdBody ad={item} highlight={highlight} />}
  </div>
)

// A compact version for pickers: image, name and one line of details.
export const ItemSummary = ({ item }: { item: PlaylistItem }) =>
  item.type === 'talk' ? (
    <>
      <img src={item.thumbnailUrl} alt="" />
      <div>
        <div className="name">{item.title}</div>
        <div className="meta">
          {item.upcoming && 'Upcoming · '}
          {item.speakers.map((speaker) => speaker.name).join(', ')} · {item.conference} · {formatDuration(item.durationSeconds)}
        </div>
      </div>
    </>
  ) : (
    <>
      <div className="logo">
        <img src={item.logoUrl} alt="" />
      </div>
      <div>
        <div className="name">{item.name}</div>
        <div className="meta">
          Ad · {item.author} · {item.slogan}
        </div>
      </div>
    </>
  )
