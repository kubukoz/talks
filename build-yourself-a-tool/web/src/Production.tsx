import { useEffect, useState } from 'react'
import { playlistApi } from './api'
import type { PlaylistId, PlaylistItem } from './generated'
import { ItemRow } from './ItemRow'

export const Production = () => {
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

  return (
    <div className="production">
      <h1>Your playlist</h1>
      <ol className="items">
        {playlist.map((item, i) => (
          <li key={item.id}>
            <ItemRow item={item} position={i + 1} />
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
