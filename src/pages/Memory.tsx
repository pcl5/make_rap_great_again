import { useEffect, useState } from 'react'
import type { Song } from '../types'
import {
  loadMemory,
  saveMemory,
  importSongs,
  finalStats,
  type MemoryStore,
} from '../memory'
import { moodColor } from '../moods'

interface Props {
  songs: Song[]
  onBack: () => void
}

export default function Memory({ songs, onBack }: Props) {
  const [mem, setMem] = useState<MemoryStore | null>(null)
  const [msg, setMsg] = useState('')
  const [importing, setImporting] = useState(false)

  useEffect(() => {
    loadMemory().then(setMem)
  }, [])

  const doImport = async () => {
    if (!mem) return
    setImporting(true)
    const { next, added } = importSongs(mem, songs)
    setMem(next)
    await saveMemory(next)
    setMsg(added > 0 ? `✓ 新增 ${added} 行记忆` : '✓ 没有新内容，记忆已是最新')
    setImporting(false)
    window.setTimeout(() => setMsg(''), 3000)
  }

  const clearAll = async () => {
    if (!mem || !window.confirm('清空全部记忆？歌词本身不受影响。')) return
    const next = { ...mem, entries: [] }
    setMem(next)
    await saveMemory(next)
  }

  if (!mem) {
    return (
      <div className="min-h-dvh bg-[#F5F6F8] flex items-center justify-center text-neutral-300 text-sm">
        加载中…
      </div>
    )
  }

  const songCount = new Set(mem.entries.map((e) => e.song)).size
  const stats = finalStats(mem.entries)
  const recent = [...mem.entries].reverse().slice(0, 30)

  return (
    <div className="min-h-dvh bg-[#F5F6F8] text-neutral-900">
      <div className="max-w-md mx-auto px-4 pt-4 pb-10">
        <div className="flex items-center">
          <button
            onClick={onBack}
            className="relative z-10 shrink-0 text-2xl text-neutral-800 leading-none pr-2"
            aria-label="返回"
          >
            ‹
          </button>
          <h1 className="flex-1 text-center text-lg font-semibold -ml-5">记忆库</h1>
        </div>

        {/* 统计卡 */}
        <div className="mt-5 bg-white rounded-2xl shadow-sm px-4 py-4">
          <div className="flex items-baseline gap-4">
            <span className="text-2xl font-bold">{mem.entries.length}</span>
            <span className="text-xs text-neutral-400">行记忆 · 来自 {songCount} 首歌</span>
          </div>
          {stats.length > 0 && (
            <div className="mt-3">
              <p className="text-[11px] text-neutral-400 mb-1.5">你的惯用韵脚</p>
              <div className="flex gap-1.5 flex-wrap">
                {stats.map(([f, c]) => (
                  <span
                    key={f}
                    className="text-[11px] px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600"
                  >
                    {f} <span className="text-neutral-400">{Math.round((c / mem.entries.length) * 100)}%</span>
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="flex items-center gap-3 mt-4">
            <button
              onClick={doImport}
              disabled={importing}
              className="px-4 py-2 rounded-lg bg-[#3B5BFD] text-white text-sm active:opacity-80 disabled:opacity-50"
            >
              {importing ? '记忆中…' : '🧠 记忆我的歌词'}
            </button>
            {msg && <span className="text-xs text-emerald-500">{msg}</span>}
            <span className="flex-1" />
            {mem.entries.length > 0 && (
              <button onClick={clearAll} className="text-xs text-red-400/80">
                清空
              </button>
            )}
          </div>
        </div>

        <p className="mt-3 px-2 text-[11px] text-neutral-400 leading-relaxed">
          记忆存在你自己的同步服务器上，不进 Git、不出你的设备。下一步的风格档案和 AI 补全都会读这里。
        </p>

        {/* 最近记忆 */}
        {recent.length > 0 && (
          <div className="mt-4 bg-white rounded-2xl shadow-sm px-4 py-2">
            {recent.map((e) => (
              <div key={e.id} className="py-2 border-b border-neutral-100 last:border-0">
                <p className="text-[14px] text-neutral-800 leading-snug">{e.text}</p>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="text-[10px] text-neutral-300">
                    {e.song} · {e.section}
                  </span>
                  {e.mood && (
                    <span
                      className="text-[10px] px-1.5 py-px rounded-full"
                      style={
                        moodColor(e.mood)
                          ? { backgroundColor: moodColor(e.mood)!.bg, color: moodColor(e.mood)!.fg }
                          : { backgroundColor: '#f5f5f5', color: '#737373' }
                      }
                    >
                      {e.mood}
                    </span>
                  )}
                  {e.final && (
                    <span className="text-[10px] px-1.5 py-px rounded-full bg-neutral-100 text-neutral-400">
                      {e.final}
                      {e.tone}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
