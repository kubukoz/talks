import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Preview } from './Preview'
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

  const navigate = (to: string) => {
    window.history.pushState(null, '', to)
    setPath(to)
  }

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

const App = () => {
  const [path, navigate] = usePath()
  const theme = useTheme()
  const tab = tabAt(path)

  const [previewKey, setPreviewKey] = useState(0)

  const onClick = (key: Tab) => (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    navigate(tabs[key].path)
    // A fresh Preview: remounting drops all its state, and the path above has no query for it to restore from.
    if (key === 'preview') setPreviewKey((current) => current + 1)
  }

  return (
    <main>
      <nav className="tabs">
        {tabKeys.map((key) => (
          <a key={key} href={tabs[key].path} className={key === tab ? 'active' : ''} onClick={onClick(key)}>
            {tabs[key].label}
          </a>
        ))}
        <div className="themes">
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
        <Production />
      </section>
      <section hidden={tab !== 'preview'}>
        <Preview key={previewKey} active={tab === 'preview'} />
      </section>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
