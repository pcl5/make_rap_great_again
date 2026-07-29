import { currentText } from '../types'
import type { Song } from '../types'
import { moodColor } from '../moods'

interface Props {
  songs: Song[]
  onOpen: (id: string) => void
  onNew: () => void
  onSettings: () => void
  onMemory: () => void
}

function fmtDate(ts: number) {
  const d = new Date(ts)
  const now = new Date()
  const sameYear = d.getFullYear() === now.getFullYear()
  return sameYear
    ? `${d.getMonth() + 1}月${d.getDate()}日`
    : `${d.getFullYear()}年${d.getMonth() + 1}月`
}

export default function Home({ songs, onOpen, onNew, onSettings, onMemory }: Props) {
  const sorted = [...songs].sort((a, b) => b.updatedAt - a.updatedAt)
  return (
    <div className="min-h-dvh bg-[#F5F6F8] text-neutral-900">
      <div className="max-w-md mx-auto px-4 pt-10 pb-28">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">全部歌词</h1>
            <p className="text-sm text-neutral-400 mt-1">{songs.length} 首</p>
          </div>
          <div className="flex items-center gap-4 mt-1.5">
            <button
              onClick={onMemory}
              className="text-neutral-300 text-lg active:text-neutral-500"
              aria-label="记忆库"
            >
              🧠
            </button>
            <button
              onClick={onSettings}
              className="text-neutral-300 text-xl active:text-neutral-500"
              aria-label="AI 设置"
            >
              ⚙
            </button>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 bg-white rounded-xl px-3.5 py-2.5 shadow-sm">
          <span className="text-neutral-300 text-sm">🔍</span>
          <input
            placeholder="搜索歌词"
            className="flex-1 min-w-0 text-sm outline-none placeholder:text-neutral-300 bg-transparent"
          />
        </div>

        <div className="mt-4 space-y-3">
          {sorted.map((s) => {
            const firstLine =
              s.sections.flatMap((sec) => sec.lines).map(currentText).find((t) => t.trim()) || '暂无内容'
            const structure = s.sections.map((sec) => sec.type).join(' · ')
            return (
              <button
                key={s.id}
                onClick={() => onOpen(s.id)}
                className="w-full text-left bg-white rounded-2xl px-4 py-3.5 shadow-sm active:scale-[0.99] transition-transform"
              >
                <div className="flex items-center gap-2">
                  <span className="flex-1 min-w-0 truncate font-semibold text-[15px]">
                    {s.title || '未命名'}
                  </span>
                  {s.mood && (
                    <span
                      className="shrink-0 text-[11px] px-2 py-0.5 rounded-full"
                      style={
                        moodColor(s.mood)
                          ? { backgroundColor: moodColor(s.mood)!.bg, color: moodColor(s.mood)!.fg }
                          : { backgroundColor: '#f5f5f5', color: '#737373' }
                      }
                    >
                      {s.mood}
                    </span>
                  )}
                  {s.beat && <span className="shrink-0 text-xs text-[#3B5BFD]">♪</span>}
                </div>
                <p className="mt-1 text-[13px] text-neutral-400 truncate">
                  {fmtDate(s.updatedAt)} 丨 {firstLine}
                </p>
                <p className="mt-0.5 text-[11px] text-neutral-300 truncate">{structure}</p>
              </button>
            )
          })}
        </div>
      </div>

      <button
        onClick={onNew}
        className="fixed bottom-8 right-1/2 translate-x-[9.5rem] sm:translate-x-[10rem] w-14 h-14 rounded-full bg-[#3B5BFD] text-white text-3xl font-light shadow-lg shadow-blue-500/30 flex items-center justify-center active:scale-95 transition-transform"
        aria-label="新建歌词"
      >
        +
      </button>
    </div>
  )
}
