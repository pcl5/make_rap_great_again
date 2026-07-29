import { useEffect, useRef, useState } from 'react'
import Home from './pages/Home'
import Editor from './pages/Editor'
import Settings from './pages/Settings'
import Memory from './pages/Memory'
import { loadSongs, saveSongs, newSong } from './store'
import type { SyncStatus } from './store'
import type { Song } from './types'

export default function App() {
  const [songs, setSongs] = useState<Song[] | null>(null)
  const [status, setStatus] = useState<SyncStatus>('loading')
  const [openId, setOpenId] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [memoryOpen, setMemoryOpen] = useState(false)
  const pollTimer = useRef<number | null>(null)

  // 启动加载
  useEffect(() => {
    loadSongs().then(({ songs, status }) => {
      setSongs(songs)
      setStatus(status)
    })
  }, [])

  // 保存（防抖上云）
  useEffect(() => {
    if (!songs) return
    saveSongs(songs, (ok) => setStatus(ok ? 'synced' : 'local'))
  }, [songs])

  // 轮询云端：另一台设备改了，这边 10 秒内跟上
  useEffect(() => {
    pollTimer.current = window.setInterval(async () => {
      try {
        const r = await fetch('/api/songs', { signal: AbortSignal.timeout(3000) })
        if (!r.ok) return
        const cloud = (await r.json()) as Song[]
        setSongs((cur) => {
          if (!cur) return cur
          const curMax = Math.max(0, ...cur.map((s) => s.updatedAt))
          const cloudMax = Math.max(0, ...cloud.map((s) => s.updatedAt))
          // 云端更新更"新"且内容不同 → 拉下来（当前正在编辑的歌曲除外）
          if (cloudMax > curMax && JSON.stringify(cloud) !== JSON.stringify(cur)) {
            return cloud.map((c) => (c.id === openId ? cur.find((x) => x.id === openId) || c : c))
          }
          return cur
        })
        setStatus('synced')
      } catch {
        /* 离线时静默 */
      }
    }, 10000)
    return () => {
      if (pollTimer.current) clearInterval(pollTimer.current)
    }
  }, [openId])

  if (!songs) {
    return (
      <div className="min-h-dvh bg-[#F5F6F8] flex items-center justify-center text-neutral-300 text-sm">
        加载中…
      </div>
    )
  }

  const open = songs.find((s) => s.id === openId) || null
  const syncDot = (
    <span
      title={status === 'synced' ? '已同步' : '仅本地'}
      className={`fixed top-3 right-3 z-50 w-2 h-2 rounded-full ${
        status === 'synced' ? 'bg-emerald-400' : 'bg-amber-400'
      }`}
    />
  )

  if (settingsOpen) {
    return (
      <>
        {syncDot}
        <Settings onBack={() => setSettingsOpen(false)} />
      </>
    )
  }

  if (memoryOpen) {
    return (
      <>
        {syncDot}
        <Memory songs={songs} onBack={() => setMemoryOpen(false)} />
      </>
    )
  }

  if (open) {
    return (
      <>
        {syncDot}
        <Editor
          song={open}
          onBack={() => setOpenId(null)}
          onOpenSettings={() => setSettingsOpen(true)}
          onChange={(next) => setSongs((arr) => arr!.map((s) => (s.id === next.id ? next : s)))}
        />
      </>
    )
  }

  return (
    <>
      {syncDot}
      <Home
        songs={songs}
        onOpen={setOpenId}
        onSettings={() => setSettingsOpen(true)}
        onMemory={() => setMemoryOpen(true)}
        onNew={() => {
          const s = newSong()
          setSongs((arr) => [s, ...arr!])
          setOpenId(s.id)
        }}
      />
    </>
  )
}
