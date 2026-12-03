import { StrictMode, useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Preview, SavedFileSchema, type SavedFile } from './Preview'
import { Production } from './Production'
import './index.css'

const tabs = {
  production: { label: 'Production', path: '/' },
  preview: { label: 'Preview', path: '/preview' },
} as const

type Tab = keyof typeof tabs

const tabKeys = Object.keys(tabs) as Tab[]

const tabAt = (path: string): Tab => tabKeys.find((key) => tabs[key].path === path) ?? 'production'

const usePath = () => {
  const [path, setPath] = useState(window.location.pathname)

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname)
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const navigate = useCallback((to: string) => {
    window.history.pushState(null, '', to)
    setPath(window.location.pathname)
  }, [])

  return [path, navigate] as const
}

const themes = ['system', 'light', 'dark'] as const

type Theme = (typeof themes)[number]

const storedTheme = (): Theme => {
  try {
    const value = localStorage.getItem('theme')
    return themes.find((theme) => theme === value) ?? 'system'
  } catch {
    return 'system'
  }
}

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')

const useTheme = () => {
  const [theme, setTheme] = useState<Theme>(storedTheme)

  useEffect(() => {
    if (theme === 'system') document.documentElement.removeAttribute('data-theme')
    else document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem('theme', theme)
    } catch {
      return
    }
  }, [theme])

  const [systemDark, setSystemDark] = useState(() => darkQuery.matches)

  useEffect(() => {
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    darkQuery.addEventListener('change', onChange)
    return () => darkQuery.removeEventListener('change', onChange)
  }, [])

  const effective = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme
  const toggle = () => setTheme(effective === 'dark' ? 'light' : 'dark')
  const useSystem = () => setTheme('system')

  return { theme, effective, toggle, useSystem }
}

// Enables the preview and everything leading to it. Off unless turned on, and remembered.
const useDeveloperMode = () => {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem('developer-mode') === 'on'
    } catch {
      return false
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem('developer-mode', on ? 'on' : 'off')
    } catch {
      return
    }
  }, [on])

  return [on, setOn] as const
}

// Dropping a file saved from the preview anywhere loads it into the preview. Dragging over the page shows where it
// will go; a file that isn't one leaves the page as it is and says why.
const useFileDrop = (enabled: boolean, onLoad: (saved: SavedFile) => void) => {
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string>()

  useEffect(() => {
    if (!enabled) return
    // Entering a child element fires dragenter before the parent's dragleave, so count to know when it really left.
    let depth = 0
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth++
      setDragging(true)
    }
    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setDragging(false)
    }
    const onDragOver = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault()
    }
    const onDrop = async (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      const file = e.dataTransfer?.files[0]
      if (!file) return
      try {
        const parsed = SavedFileSchema.safeParse(JSON.parse(await file.text()))
        if (parsed.success) {
          setError(undefined)
          onLoad(parsed.data)
        } else setError(`${file.name} isn't a saved playlist: ${parsed.error.issues[0]?.message ?? 'unexpected shape'}`)
      } catch (err) {
        setError(`Couldn't read ${file.name}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    window.addEventListener('dragenter', onDragEnter)
    window.addEventListener('dragleave', onDragLeave)
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragenter', onDragEnter)
      window.removeEventListener('dragleave', onDragLeave)
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [enabled, onLoad])

  return { dragging, error, dismiss: () => setError(undefined) }
}

const App = () => {
  const [path, navigate] = usePath()
  const theme = useTheme()
  const [developer, setDeveloper] = useDeveloperMode()
  // Outside developer mode a preview link shows production. The URL stays, so turning the mode on opens the preview.
  const tab = developer ? tabAt(path) : 'production'

  useEffect(() => {
    document.title = `Scala Playlists - ${tabs[tab].label}`
  }, [tab])

  const [previewKey, setPreviewKey] = useState(0)
  // The file the current Preview was loaded from, if any. A fresh Preview (from the tab) starts without one.
  const [loaded, setLoaded] = useState<SavedFile>()

  const load = useCallback(
    (saved: SavedFile) => {
      navigate(tabs.preview.path)
      setLoaded(saved)
      setPreviewKey((current) => current + 1)
    },
    [navigate],
  )
  const drop = useFileDrop(developer, load)

  const inspect = useCallback(
    (href: string) => {
      navigate(href)
      setLoaded(undefined)
      setPreviewKey((current) => current + 1)
      window.scrollTo(0, 0)
    },
    [navigate],
  )

  const onClick = (key: Tab) => (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    navigate(tabs[key].path)
    // A fresh Preview: remounting drops all its state, and the path above has no query for it to restore from.
    if (key === 'preview') {
      setLoaded(undefined)
      setPreviewKey((current) => current + 1)
    }
  }

  return (
    <main>
      {drop.dragging && <div className="drop-overlay">Drop a saved playlist to load it into the preview</div>}
      {drop.error && (
        <p className="error drop-error">
          {drop.error}{' '}
          <button className="icon" onClick={drop.dismiss} aria-label="Dismiss">
            ✕
          </button>
        </p>
      )}
      <nav className="tabs">
        {tabKeys.filter((key) => developer || key !== 'preview').map((key) => (
          <a key={key} href={tabs[key].path} className={key === tab ? 'active' : ''} onClick={onClick(key)}>
            {tabs[key].label}
          </a>
        ))}
        <div className="themes">
          <label className="check" title="Enables the preview, and inspecting playlist items in it">
            <input type="checkbox" checked={developer} onChange={(e) => setDeveloper(e.target.checked)} />
            Developer mode
          </label>
          <span className="label">Theme</span>
          <button className="theme" onClick={theme.toggle} title="Switch between light and dark">
            {theme.effective === 'dark' ? 'Dark' : 'Light'}
          </button>
          <button
            className={`theme ${theme.theme === 'system' ? 'active' : ''}`}
            onClick={theme.useSystem}
            disabled={theme.theme === 'system'}
            title="Follow the system setting"
          >
            System
          </button>
        </div>
      </nav>
      <section hidden={tab !== 'production'}>
        <Production previewPath={tabs.preview.path} onInspect={developer ? inspect : undefined} />
      </section>
      {developer && (
        <section hidden={tab !== 'preview'}>
          <Preview key={previewKey} active={tab === 'preview'} loaded={loaded} />
        </section>
      )}
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
