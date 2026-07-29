import { useMemo, useState } from 'react'
import { callAI, parseCandidates, hasAIKey } from '../ai'
import { tailOf, rhymeMatch, type MatchLevel } from '../rhyme'
import { lookupRhymes } from '../lexicon'

interface Props {
  anchorText: string
  onPick: (word: string) => void
  onClose: () => void
}

export default function RhymeBar({ anchorText, onPick, onClose }: Props) {
  const defaultQuery = (anchorText.trim().match(/[一-龥]/g) || []).slice(-1)[0] ?? ''
  const [query, setQuery] = useState(defaultQuery)
  const [near, setNear] = useState(true)
  const [aiExtra, setAiExtra] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const keyed = hasAIKey()

  const tails = tailOf(query, 1)
  const target = tails[0]
  const level: MatchLevel = near ? 'near' : 'strict'

  // 本地词库：即时、离线、免费
  const groups = useMemo(() => {
    if (!target) return { two: [], three: [], strict: [] }
    const words = lookupRhymes(tails, { level, limit: 120 })
    return {
      two: words.filter((w) => w.word.length === 2).map((w) => w.word),
      three: words.filter((w) => w.word.length >= 3).map((w) => w.word),
      strict: words.filter((w) => w.tone.slice(-1) === target.tone).map((w) => w.word),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, near])

  const aiGenerate = async () => {
    if (!target) return
    setLoading(true)
    try {
      const content = await callAI([
        { role: 'system', content: '你是中文押韵词典，只输出词语，每行一个，不要编号、不要解释。' },
        {
          role: 'user',
          content: `给出 20 个与「${target.char}」押韵的中文词语（说唱写词可用，要新鲜、避免陈词滥调和生僻成语）。硬性要求：每个词的最后一个字韵母必须是「${target.final}」${near ? '（同韵部近韵也可以）' : ''}。二字和三字混合。`,
        },
      ])
      const ok = parseCandidates(content)
        .filter((w) => w.length >= 2 && w.length <= 5)
        .filter((w) => rhymeMatch(tailOf(w, 1), tails, { level }))
        .filter((w) => !groups.two.includes(w) && !groups.three.includes(w))
      setAiExtra(ok)
    } catch {
      /* AI 失败不影响词库使用 */
    }
    setLoading(false)
  }

  return (
    <div className="border-t border-neutral-200 bg-white px-4 pt-2 pb-3">
      <div className="flex items-center justify-between mb-2 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs text-neutral-400 shrink-0">押韵 ·</span>
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value.slice(-2))
              setAiExtra([])
            }}
            className="w-12 text-xs px-2 py-1 rounded-lg bg-neutral-100 outline-none text-center"
          />
          {target && (
            <span className="text-[10px] text-neutral-300 truncate">
              韵母 {target.final} · {target.tone} 声
            </span>
          )}
          <button
            onClick={() => setNear((v) => !v)}
            className={`shrink-0 text-[10px] px-2 py-0.5 rounded-full ${
              near ? 'bg-emerald-100 text-emerald-600' : 'bg-neutral-100 text-neutral-400'
            }`}
          >
            {near ? '近韵✓' : '严格'}
          </button>
        </div>
        <button onClick={onClose} className="text-neutral-300 text-base leading-none px-1 shrink-0">
          ×
        </button>
      </div>

      <div className="space-y-1.5 max-h-44 overflow-y-auto">
        {groups.two.length > 0 && <Row label="双字" words={groups.two} onPick={onPick} />}
        {groups.three.length > 0 && <Row label="三字+" words={groups.three} onPick={onPick} />}
        {groups.strict.length > 0 && (
          <Row label="同声调" words={groups.strict} onPick={onPick} accent />
        )}
        {aiExtra.length > 0 && <Row label="AI 灵感" words={aiExtra} onPick={onPick} accent />}
        {!target && <p className="text-xs text-neutral-300 py-2">输入一个字查韵脚</p>}
      </div>

      {keyed && target && (
        <button
          onClick={aiGenerate}
          disabled={loading}
          className="text-[11px] text-[#3B5BFD] pt-1.5 disabled:opacity-50"
        >
          {loading ? '想词中…' : '✦ AI 换一批灵感词'}
        </button>
      )}
      <p className="text-[10px] text-neutral-300 pt-0.5">词库 4.6 万词条 · 离线可用</p>
    </div>
  )
}

function Chip({ w, onPick }: { w: string; onPick: (w: string) => void }) {
  return (
    <button
      onClick={() => onPick(w)}
      className="shrink-0 px-2.5 py-1 rounded-full bg-neutral-100 text-[13px] text-neutral-700 active:bg-[#3B5BFD] active:text-white"
    >
      {w}
    </button>
  )
}

function Row({
  label,
  words,
  onPick,
  accent = false,
}: {
  label: string
  words: string[]
  onPick: (w: string) => void
  accent?: boolean
}) {
  return (
    <div className="flex items-start gap-2">
      <span className={`shrink-0 text-[10px] mt-1.5 w-10 ${accent ? 'text-[#3B5BFD]' : 'text-neutral-300'}`}>
        {label}
      </span>
      <div className="flex gap-1.5 flex-wrap">
        {words.slice(0, 16).map((w) => (
          <Chip key={w} w={w} onPick={onPick} />
        ))}
      </div>
    </div>
  )
}
