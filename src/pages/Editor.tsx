import { useRef, useState } from 'react'
import { uid, currentText } from '../types'
import type { Song, Section, LyricLine, SectionType, Beat } from '../types'
import BeatBar from '../components/BeatBar'
import RhymeBar from '../components/RhymeBar'
import { allMoods, addMood, moodColor } from '../moods'

interface Props {
  song: Song
  onChange: (s: Song) => void
  onBack: () => void
  onOpenSettings: () => void
}

function fmtTime(ts: number) {
  const d = new Date(ts)
  return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes(),
  ).padStart(2, '0')}`
}

export default function Editor({ song, onChange, onBack, onOpenSettings }: Props) {
  const [moodOpen, setMoodOpen] = useState(false)
  const [customMoodInput, setCustomMoodInput] = useState(false)
  const [customMood, setCustomMood] = useState('')
  const [addSecOpen, setAddSecOpen] = useState(false)
  const [expandedLine, setExpandedLine] = useState<string | null>(null)
  const [rhymeOpen, setRhymeOpen] = useState(false)
  const [focusLine, setFocusLine] = useState<string | null>(null)
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({})

  const update = (fn: (s: Song) => void) => {
    const next: Song = JSON.parse(JSON.stringify(song))
    fn(next)
    next.updatedAt = Date.now()
    onChange(next)
  }

  /* ---------- 行操作 ---------- */
  const editLine = (secId: string, lineId: string, text: string, commit: boolean) =>
    update((s) => {
      const ln = s.sections.find((x) => x.id === secId)?.lines.find((l) => l.id === lineId)
      if (!ln) return
      if (!commit) {
        ln.versions[ln.active].text = text
        return
      }
      // 失焦提交：内容确实变了才生成新版本
      if (ln.versions[ln.active].text !== text) {
        ln.versions.push({ text, ts: Date.now() })
        ln.active = ln.versions.length - 1
      }
    })

  const addLine = (secId: string) =>
    update((s) => {
      s.sections.find((x) => x.id === secId)?.lines.push({
        id: uid(),
        versions: [{ text: '', ts: Date.now() }],
        active: 0,
      })
    })

  const activateVersion = (secId: string, lineId: string, idx: number) =>
    update((s) => {
      const ln = s.sections.find((x) => x.id === secId)?.lines.find((l) => l.id === lineId)
      if (ln && idx >= 0 && idx < ln.versions.length) ln.active = idx
    })

  const addSection = (type: SectionType) =>
    update((s) => {
      s.sections.push({
        id: uid(),
        type,
        lines: [{ id: uid(), versions: [{ text: '', ts: Date.now() }], active: 0 }],
      })
    })

  const removeSection = (secId: string) => {
    const sec = song.sections.find((x) => x.id === secId)
    if (!sec) return
    const filled = sec.lines.filter((l) => currentText(l).trim()).length
    if (filled > 0 && !window.confirm(`删除这段 ${sec.type} 及其中 ${filled} 行歌词？`)) return
    update((s) => {
      s.sections = s.sections.filter((x) => x.id !== secId)
    })
  }

  const removeLine = (secId: string, lineId: string) => {
    setExpandedLine(null)
    update((s) => {
      const sec = s.sections.find((x) => x.id === secId)
      if (sec) sec.lines = sec.lines.filter((l) => l.id !== lineId)
    })
  }

  const attachBeat = (beat: Beat) => update((s) => void (s.beat = beat))
  const detachBeat = () => update((s) => void (s.beat = null))

  /* ---------- 押韵插入 ---------- */
  const findLine = (id: string | null): { sec: Section; ln: LyricLine } | null => {
    if (!id) return null
    for (const sec of song.sections) {
      const ln = sec.lines.find((l) => l.id === id)
      if (ln) return { sec, ln }
    }
    return null
  }
  const anchor = findLine(focusLine)

  /* ---------- AI 补全：锚点 = 聚焦行，否则全文最后一个非空行 ---------- */
  const anchorLoc = (() => {
    if (anchor) {
      const idx = anchor.sec.lines.findIndex((l) => l.id === anchor.ln.id)
      return { secId: anchor.sec.id, idx, text: currentText(anchor.ln) }
    }
    for (let si = song.sections.length - 1; si >= 0; si--) {
      const sec = song.sections[si]
      for (let li = sec.lines.length - 1; li >= 0; li--) {
        const t = currentText(sec.lines[li])
        if (t.trim()) return { secId: sec.id, idx: li, text: t }
      }
    }
    return null
  })()

  const songContext = song.sections
    .map(
      (sec) =>
        `[${sec.type}]\n` +
        sec.lines
          .map(currentText)
          .filter((t) => t.trim())
          .join('\n'),
    )
    .join('\n\n')

  const insertLineAfter = (text: string) =>
    update((s) => {
      const newline = { id: uid(), versions: [{ text, ts: Date.now() }], active: 0 }
      if (anchorLoc) {
        const sec = s.sections.find((x) => x.id === anchorLoc.secId)
        if (sec) {
          sec.lines.splice(anchorLoc.idx + 1, 0, newline)
          return
        }
      }
      s.sections[s.sections.length - 1]?.lines.push(newline)
    })

  const sectionCounts = (idx: number) => {
    // Verse 1 / Verse 2 编号
    const t = song.sections[idx].type
    const n = song.sections.slice(0, idx + 1).filter((x) => x.type === t).length
    return `${t} ${n}`
  }

  return (
    <div className="min-h-dvh bg-[#F5F6F8] text-neutral-900 flex flex-col">
      <div className="flex-1 max-w-md mx-auto w-full pb-4">
        {/* 顶部导航 */}
        <div className="flex items-center justify-between px-4 pt-4">
          <button onClick={onBack} className="text-2xl text-neutral-800 leading-none" aria-label="返回">
            ‹
          </button>
          <div className="flex items-center gap-5 text-neutral-300">
            <span className="text-lg cursor-not-allowed">↩</span>
            <span className="text-lg cursor-not-allowed">↪</span>
            <button onClick={onBack} className="text-xl text-neutral-700" aria-label="完成">
              ✓
            </button>
          </div>
        </div>

        {/* 标题 + 情绪标签 */}
        <div className="px-4 mt-3">
          <input
            value={song.title}
            onChange={(e) => update((s) => void (s.title = e.target.value))}
            placeholder="标题"
            className="w-full text-[26px] font-bold bg-transparent outline-none placeholder:text-neutral-300"
          />
          <div className="flex items-center gap-2 mt-1.5 relative">
            <span className="text-xs text-neutral-400">{fmtTime(song.updatedAt)}</span>
            <button
              onClick={() => setMoodOpen((v) => !v)}
              className="text-xs px-2.5 py-1 rounded-full shadow-sm active:opacity-80"
              style={
                song.mood && moodColor(song.mood)
                  ? { backgroundColor: moodColor(song.mood)!.bg, color: moodColor(song.mood)!.fg }
                  : { backgroundColor: '#fff', color: '#737373' }
              }
            >
              {song.mood || '情绪'} ▾
            </button>
            {moodOpen && (
              <div className="fixed inset-0 z-10" onClick={() => setMoodOpen(false)} />
            )}
            {moodOpen && (
              <div className="absolute top-8 left-16 z-20 bg-white rounded-xl shadow-lg p-2 flex flex-wrap gap-1.5 w-56">
                {allMoods().map((m) => (
                  <button
                    key={m.name}
                    onClick={() => {
                      update((s) => void (s.mood = m.name))
                      setMoodOpen(false)
                    }}
                    className={`text-xs px-2.5 py-1 rounded-full ${
                      song.mood === m.name ? 'ring-2 ring-[#3B5BFD] ring-offset-1' : ''
                    }`}
                    style={{ backgroundColor: m.bg, color: m.fg }}
                  >
                    {m.name}
                  </button>
                ))}
                {/* 自定义情绪 */}
                {customMoodInput ? (
                  <span className="flex items-center gap-1">
                    <input
                      autoFocus
                      value={customMood}
                      onChange={(e) => setCustomMood(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const m = addMood(customMood)
                          if (m) update((s) => void (s.mood = m.name))
                          setCustomMood('')
                          setCustomMoodInput(false)
                          setMoodOpen(false)
                        }
                        if (e.key === 'Escape') setCustomMoodInput(false)
                      }}
                      placeholder="输入情绪"
                      className="w-20 text-xs px-2 py-1 rounded-full bg-neutral-100 outline-none"
                    />
                  </span>
                ) : (
                  <button
                    onClick={() => setCustomMoodInput(true)}
                    className="text-xs w-6 h-6 rounded-full bg-neutral-100 text-neutral-400"
                    aria-label="自定义情绪"
                  >
                    +
                  </button>
                )}
                <button
                  onClick={() => {
                    update((s) => void (s.mood = ''))
                    setMoodOpen(false)
                  }}
                  className="text-xs px-2.5 py-1 rounded-full text-neutral-400"
                >
                  清除
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 伴奏条 */}
        <BeatBar beat={song.beat} onAttach={attachBeat} onDetach={detachBeat} />

        {/* 段落胶囊 */}
        <div className="px-4 mt-4 relative">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar items-center">
            {song.sections.map((sec, i) => (
              <button
                key={sec.id}
                onClick={() =>
                  sectionRefs.current[sec.id]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
                className="shrink-0 text-[11px] px-2.5 py-1 rounded-full bg-white text-neutral-500 shadow-sm active:bg-neutral-100"
              >
                {sectionCounts(i)}
              </button>
            ))}
            <button
              onClick={() => setAddSecOpen((v) => !v)}
              className="shrink-0 text-[11px] w-6 h-6 rounded-full bg-[#3B5BFD] text-white leading-none"
              aria-label="添加段落"
            >
              +
            </button>
          </div>
          {addSecOpen && (
            <div className="fixed inset-0 z-10" onClick={() => setAddSecOpen(false)} />
          )}
          {addSecOpen && (
            <div className="absolute top-9 right-4 z-20 bg-white rounded-xl shadow-lg p-1.5 flex gap-1">
              {(['Verse', 'Hook', 'Bridge'] as SectionType[]).map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    addSection(t)
                    setAddSecOpen(false)
                  }}
                  className="text-xs px-3 py-1.5 rounded-lg bg-neutral-100 text-neutral-700 active:bg-[#3B5BFD] active:text-white"
                >
                  {t}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 歌词区 */}
        <div className="mt-3 space-y-4 px-4">
          {song.sections.map((sec, si) => (
            <div
              key={sec.id}
              ref={(el) => {
                sectionRefs.current[sec.id] = el
              }}
              className="scroll-mt-4"
            >
              <div className="flex items-center gap-1 mb-1.5">
                <span className="inline-block text-[10px] px-2 py-0.5 rounded-full bg-neutral-200/70 text-neutral-500">
                  {sectionCounts(si)}
                </span>
                <button
                  onClick={() => removeSection(sec.id)}
                  className="text-[11px] text-neutral-300 active:text-red-400 px-1 leading-none"
                  aria-label="删除段落"
                >
                  ×
                </button>
              </div>
              <div className="bg-white rounded-2xl shadow-sm px-4 py-1.5">
                {sec.lines.map((ln) => {
                  const expanded = expandedLine === ln.id
                  return (
                    <div key={ln.id} className="border-b border-neutral-100 last:border-0">
                      <div className="flex items-center gap-2">
                        <input
                          value={currentText(ln)}
                          onChange={(e) => editLine(sec.id, ln.id, e.target.value, false)}
                          onBlur={(e) => editLine(sec.id, ln.id, e.target.value, true)}
                          onFocus={() => setFocusLine(ln.id)}
                          placeholder="写一句…"
                          className="flex-1 min-w-0 py-2.5 text-[15px] leading-relaxed bg-transparent outline-none placeholder:text-neutral-300"
                        />
                        <button
                          onClick={() => setExpandedLine(expanded ? null : ln.id)}
                          className={`shrink-0 text-[10px] px-1.5 py-0.5 rounded ${
                            ln.versions.length > 1
                              ? 'text-[#3B5BFD] bg-blue-50'
                              : 'text-neutral-300'
                          }`}
                          aria-label="版本历史"
                        >
                          v{ln.active + 1}
                          {ln.versions.length > 1 ? `/${ln.versions.length}` : ''}
                        </button>
                      </div>

                      {/* 版本历史（飞书式：旧版本划线灰显，点击切换） */}
                      {expanded && (
                        <div className="pb-2.5 -mx-1 px-1">
                          <div className="rounded-lg bg-neutral-50 px-3 py-2 space-y-1.5">
                            {[...ln.versions].map((v, ri) => {
                              const i = ln.versions.length - 1 - ri // 新的在上
                              const isActive = i === ln.active
                              return (
                                <button
                                  key={i}
                                  onClick={() => activateVersion(sec.id, ln.id, i)}
                                  className="w-full text-left flex items-baseline gap-2"
                                >
                                  <span
                                    className={`shrink-0 text-[10px] ${
                                      isActive ? 'text-[#3B5BFD] font-semibold' : 'text-neutral-300'
                                    }`}
                                  >
                                    v{i + 1}
                                  </span>
                                  <span
                                    className={`text-[13px] leading-snug ${
                                      isActive
                                        ? 'text-neutral-800'
                                        : 'text-neutral-400 line-through decoration-neutral-300'
                                    }`}
                                  >
                                    {v.text || '（空）'}
                                  </span>
                                </button>
                              )
                            })}
                            <div className="flex items-center justify-between pt-0.5">
                              <p className="text-[10px] text-neutral-300">
                                点击旧版本即可换回 · 再点 v 标折叠
                              </p>
                              <button
                                onClick={() => removeLine(sec.id, ln.id)}
                                className="text-[10px] text-red-400/80 active:text-red-500"
                              >
                                删除此行
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
                <button
                  onClick={() => addLine(sec.id)}
                  className="w-full text-left py-2 text-[13px] text-neutral-300 active:text-neutral-500"
                >
                  ＋ 加一行
                </button>
              </div>
            </div>
          ))}
          <div className="h-6" />
        </div>
      </div>

      {/* 底部工具栏（华为备忘录式） */}
      <div className="sticky bottom-0 max-w-md mx-auto w-full">
        {rhymeOpen && (
          <RhymeBar
            anchorText={anchorLoc?.text ?? ''}
            context={songContext}
            onPickWord={(w) => {
              if (anchor) {
                const t = currentText(anchor.ln)
                editLine(anchor.sec.id, anchor.ln.id, t ? `${t} ${w}` : w, true)
              }
            }}
            onPickLine={(line) => insertLineAfter(line)}
            onClose={() => setRhymeOpen(false)}
            onOpenSettings={onOpenSettings}
          />
        )}
        <div className="bg-white border-t border-neutral-200 px-6 py-3 flex items-center justify-around text-neutral-500">
          <button
            onClick={() => setRhymeOpen((v) => !v)}
            className={`flex flex-col items-center gap-0.5 ${rhymeOpen ? 'text-[#3B5BFD]' : ''}`}
          >
            <span className="text-lg">Aa</span>
            <span className="text-[10px]">押韵 · AI</span>
          </button>
        </div>
      </div>
    </div>
  )
}
