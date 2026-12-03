import { useEffect, useState, type MouseEvent } from 'react'
import { playlistApi } from './api'
import type { PlaylistId, PlaylistItem } from './generated'
import { ItemRow } from './ItemRow'
import { inspectSearch } from './Preview'

export const Production = ({
  previewPath,
  onInspect,
}: {
  previewPath: string
  // Without it, items can't be inspected.
  onInspect?: (href: string) => void
}) => {
  const [playlistId, setPlaylistId] = useState<PlaylistId>()
  const [playlist, setPlaylist] = useState<PlaylistItem[]>([])
  const [loading, setLoading] = useState(true)
  const [exhausted, setExhausted] = useState(false)

  useEffect(() => {
    let active = true
    playlistApi.createPlaylist({}).then(({ playlistId, items }) => {
      if (active) {
        setPlaylistId(playlistId)
        setPlaylist(items)
        setLoading(false)
      }
    })
    return () => {
      active = false
    }
  }, [])

  const more = async (playlistId: PlaylistId) => {
    setLoading(true)
    try {
      const { item } = await playlistApi.extendPlaylist({ playlistId })
      if (item) setPlaylist((current) => [...current, item])
      setExhausted(!item)
    } finally {
      setLoading(false)
    }
  }

  const onInspectClick = (onInspect: (href: string) => void, href: string) => (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    onInspect(href)
  }

  return (
    <div className={`production ${onInspect ? 'inspectable' : ''}`}>
      <h1>Your playlist</h1>
      <ol className="items">
        {playlist.map((item, i) => (
          <li key={i}>
            <ItemRow item={item} position={i + 1} />
            {onInspect && playlistId && (
              <a
                className="inspect"
                href={previewPath + inspectSearch(playlistId, i + 1)}
                onClick={onInspectClick(onInspect, previewPath + inspectSearch(playlistId, i + 1))}
                title="Regenerate the playlist up to here in the preview, with the current rules"
              >
                Inspect
              </a>
            )}
          </li>
        ))}
      </ol>
      {exhausted ? (
        <p className="meta">That's everything we have.</p>
      ) : (
        <button onClick={() => playlistId && more(playlistId)} disabled={loading || !playlistId}>
          {loading ? 'Loading...' : 'One more'}
        </button>
      )}
    </div>
  )
}
