import { useMemo, useState } from 'react'
import { callAI, parseCandidates, hasAIKey } from '../ai'
import { tailOf, rhymeMatch, type MatchLevel } from '../rhyme'
import { lookupRhymes } from '../lexicon'

const MODE_LABEL = ['', '单押', '双押', '三押', '四押']
const PAGE = 16

interface Props {
  anchorText: string
  context: string
  onPickWord: (word: string) => void
  onPickLine: (line: string) => void
  onClose: () => void
  onOpenSettings: () => void
}

export default function RhymeBar({
  anchorText,
  context,
  onPickWord,
  onPickLine,
  onClose,
  onOpenSettings,
}: Props) {
  const [n, setN] = useState(2) // 默认双押
  const [near, setNear] = useState(true)
  const [page, setPage] = useState(0)
  const [aiWords, setAiWords] = useState<string[]>([])
  const [aiLoading, setAiLoading] = useState(false)
  const [exhausted, setExhausted] = useState(false)
  const [comp, setComp] = useState<string[]>([])
  const [compLoading, setCompLoading] = useState(false)
  const [compStats, setCompStats] = useState('')
  const keyed = hasAIKey()

  const level: MatchLevel = near ? 'near' : 'strict'
  const tails = tailOf(anchorText, n)

  /* ---------- 本地词库（主） ---------- */
  // 词长规则：单押/双押 → 2/3/4 字皆可；三押 → 3 字起；四押 → 必须 4 字
  const groups = useMemo(() => {
    if (!tails.length) return { two: [], three: [], four: [] }
    const words = lookupRhymes(tails, { level, limit: 600 })
      .map((w) => w.word)
      .filter((w) => w.length >= n && (n < 4 || w.length === 4))
    return {
      two: n <= 2 ? words.filter((w) => w.length === 2) : [],
      three: n <= 3 ? words.filter((w) => w.length === 3) : [],
      four: words.filter((w) => w.length === 4),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchorText, n, near])

  const total = groups.two.length + groups.three.length + groups.four.length
  const hasMore = (arr: string[]) => arr.length > (page + 1) * PAGE
  const anyMore = hasMore(groups.two) || hasMore(groups.three) || hasMore(groups.four)

  const slice = (arr: string[]) => arr.slice(page * PAGE, (page + 1) * PAGE)

  const reset = (fn: () => void) => {
    setPage(0)
    setAiWords([])
    setExhausted(false)
    setComp([])
    setCompStats('')
    fn()
  }

  /* ---------- AI 帮想（辅）：词库刷完自动触发 ---------- */
  const aiHelp = async () => {
    if (!keyed || !tails.length || aiLoading) return
    setAiLoading(true)
    try {
      const finals = tails.map((t) => t.final).join('·')
      const content = await callAI([
        { role: 'system', content: '你是中文押韵词典，只输出词语，每行一个，不要编号、不要解释。' },
        {
          role: 'user',
          content: `给出 20 个${MODE_LABEL[n]}词语（说唱写词用，新鲜不俗）。硬性要求：每个词的最后 ${n} 个字的韵母必须是 ${finals}${near ? '（同韵部近韵也可以）' : ''}。词的长度${n >= 4 ? '必须正好是 4 个字' : n === 3 ? '必须 3-4 个字' : '2-4 个字'}。`,
        },
      ])
      const fresh = parseCandidates(content)
        .filter((w) => w.length >= n && w.length <= 4)
        .filter((w) => rhymeMatch(tailOf(w, n), tails, { level }))
        .filter(
          (w) =>
            !groups.two.includes(w) && !groups.three.includes(w) && !groups.four.includes(w) && !aiWords.includes(w),
        )
      setAiWords((arr) => [...arr, ...fresh])
      if (!fresh.length) setExhausted(true)
    } catch {
      /* AI 失败不影响词库 */
    }
    setAiLoading(false)
  }

  /* 换一批：词库还有就翻页；到底了就 AI 帮想 */
  const nextPage = () => {
    if (anyMore) {
      setPage((p) => p + 1)
    } else if (keyed && !aiLoading) {
      aiHelp()
    } else {
      setExhausted(true)
    }
  }

  /* ---------- 补全整句 ---------- */
  const complete = async () => {
    if (!tails.length || compLoading) return
    setCompLoading(true)
    setComp([])
    setCompStats('')
    const tailText = tails.map((t) => t.char).join('')
    const finals = tails.map((t) => t.final).join('·')
    let valid: string[] = []
    let seen = 0
    for (let round = 1; round <= 3 && valid.length < 3; round++) {
      try {
        const content = await callAI([
          { role: 'system', content: '你是中文说唱写词助手，只输出歌词本身，每行一句，不要编号、不要解释。' },
          {
            role: 'user',
            content: `这是正在写的歌：\n${context}\n\n请续写 6 句「下一句」，接在上一句「${anchorText}」之后。\n硬性要求：每句的最后 ${n} 个字必须与「${tailText}」押${MODE_LABEL[n]}，韵母必须是 ${finals}${near ? '（同韵部近韵也可以）' : ''}。风格、字数、节奏贴近上下文，6 句互不相同。${round > 1 ? '上一批押韵不合格，请严格对准韵母再写。' : ''}`,
          },
        ])
        const parsed = parseCandidates(content).filter((c) => c !== anchorText.trim())
        seen += parsed.length
        valid = [...valid, ...parsed.filter((c) => rhymeMatch(tailOf(c, n), tails, { level }))]
      } catch (e) {
        setCompStats(String(e))
        break
      }
    }
    valid = [...new Set(valid)].slice(0, 3)
    setComp(valid)
    setCompStats(
      valid.length
        ? `AI 写了 ${seen} 句 · ${valid.length} 句通过验证 ✓`
        : `AI 这轮没写出合格的${MODE_LABEL[n]}整句，上面的词库可以继续用`,
    )
    setCompLoading(false)
  }

  return (
    <div className="border-t border-neutral-200 bg-white px-4 pt-2 pb-3">
      {/* 头部：锚点 + 档位 + 近韵 */}
      <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          <span className="text-xs text-neutral-400 shrink-0">
            「{anchorText.trim().slice(-8) || '?'}」
          </span>
          {[1, 2, 3, 4].map((m) => (
            <button
              key={m}
              onClick={() => reset(() => setN(m))}
              className={`text-[11px] px-2.5 py-1 rounded-full ${
                n === m ? 'bg-[#3B5BFD] text-white' : 'bg-neutral-100 text-neutral-500'
              }`}
            >
              {MODE_LABEL[m]}
            </button>
          ))}
          <button
            onClick={() => setNear((v) => !v)}
            className={`text-[10px] px-2 py-0.5 rounded-full ${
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

      {/* 词库区 */}
      <div className="space-y-1.5 max-h-40 overflow-y-auto">
        {groups.two.length > 0 && <Row label="双字" words={slice(groups.two)} onPick={onPickWord} />}
        {groups.three.length > 0 && <Row label="三字" words={slice(groups.three)} onPick={onPickWord} />}
        {groups.four.length > 0 && <Row label="四字" words={slice(groups.four)} onPick={onPickWord} />}
        {aiWords.length > 0 && <Row label="AI 灵感" words={aiWords} onPick={onPickWord} accent />}
        {!tails.length && <p className="text-xs text-neutral-300 py-2">先写一句，我再给韵脚</p>}
        {tails.length > 0 && total === 0 && !aiWords.length && !aiLoading && (
          <p className="text-xs text-neutral-300 py-2">
            词库里没有{MODE_LABEL[n]}的词{keyed ? '，点下面让 AI 帮想' : '，换个押法或开近韵试试'}
          </p>
        )}
      </div>

      {/* 换一批 / AI 帮想 */}
      <div className="flex items-center gap-3 pt-1.5">
        <button onClick={nextPage} disabled={aiLoading} className="text-[11px] text-[#3B5BFD] disabled:opacity-50">
          {aiLoading ? '⟳ AI 帮想中…' : anyMore ? '⟳ 换一批' : keyed ? '✦ 词库到底了，AI 帮想' : '⟳ 换一批'}
        </button>
        {exhausted && <span className="text-[10px] text-neutral-300">真的到底了</span>}
        <span className="flex-1" />
        <span className="text-[10px] text-neutral-300">词库 4.6 万 · 共 {total + aiWords.length} 词</span>
      </div>

      {/* 补全整句 */}
      <div className="border-t border-neutral-100 mt-2 pt-2">
        {!keyed ? (
          <button onClick={onOpenSettings} className="text-[11px] text-[#3B5BFD]">
            配置 API Key 后可用 AI 补全整句 →
          </button>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <button
                onClick={complete}
                disabled={compLoading || !tails.length}
                className="text-[12px] px-3 py-1.5 rounded-full bg-[#3B5BFD] text-white active:opacity-80 disabled:opacity-50"
              >
                {compLoading ? '想韵中…' : `✦ 补全整句（${MODE_LABEL[n]}）`}
              </button>
              {compStats && (
                <span className={`text-[10px] ${comp.length ? 'text-emerald-500' : 'text-amber-500'}`}>
                  {compStats}
                </span>
              )}
            </div>
            <div className="space-y-1.5 mt-1.5">
              {comp.map((c, i) => (
                <button
                  key={i}
                  onClick={() => onPickLine(c)}
                  className="w-full text-left px-3 py-2 rounded-xl bg-neutral-50 text-[14px] text-neutral-800 active:bg-[#3B5BFD] active:text-white"
                >
                  {c}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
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
  if (!words.length) return null
  return (
    <div className="flex items-start gap-2">
      <span className={`shrink-0 text-[10px] mt-1.5 w-10 ${accent ? 'text-[#3B5BFD]' : 'text-neutral-300'}`}>
        {label}
      </span>
      <div className="flex gap-1.5 flex-wrap">
        {words.map((w) => (
          <Chip key={w} w={w} onPick={onPick} />
        ))}
      </div>
    </div>
  )
}
