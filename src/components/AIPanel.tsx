import { useState } from 'react'
import { callAI, parseCandidates, hasAIKey } from '../ai'
import { tailOf, rhymeMatch, tailDesc, type MatchLevel } from '../rhyme'
import { lookupRhymes, type LexWord } from '../lexicon'

interface Props {
  anchorText: string
  context: string
  onPick: (line: string) => void
  onClose: () => void
  onOpenSettings: () => void
}

const MODE_LABEL = ['', '单押', '双押', '三押', '四押']

export default function AIPanel({ anchorText, context, onPick, onClose, onOpenSettings }: Props) {
  const [n, setN] = useState(2) // 默认双押
  const [near, setNear] = useState(true) // 默认允许近韵（说唱惯例）
  const [loading, setLoading] = useState(false)
  const [candidates, setCandidates] = useState<string[]>([])
  const [fallbackWords, setFallbackWords] = useState<LexWord[]>([])
  const [err, setErr] = useState('')
  const [stats, setStats] = useState('')

  const tails = tailOf(anchorText, n)
  const level: MatchLevel = near ? 'near' : 'strict'
  const keyed = hasAIKey()

  const generate = async () => {
    if (!tails.length) {
      setErr('先在上一行写点东西，我才能找韵脚')
      return
    }
    setLoading(true)
    setErr('')
    setCandidates([])
    setFallbackWords([])
    setStats('')

    const tailText = tails.map((t) => t.char).join('')
    const finals = tails.map((t) => t.final).join('·')

    let valid: string[] = []
    let seen = 0
    for (let round = 1; round <= 3 && valid.length < 3; round++) {
      try {
        const content = await callAI([
          {
            role: 'system',
            content:
              '你是中文说唱写词助手，只输出歌词本身，每行一句，不要编号、不要解释、不要书名号。',
          },
          {
            role: 'user',
            content: `这是正在写的歌：\n${context}\n\n请续写 6 句「下一句」，接在上一句「${anchorText}」之后。\n硬性要求：每句的最后 ${n} 个字必须与「${tailText}」押${MODE_LABEL[n]}，韵母必须是 ${finals}${near ? '（同韵部的近韵也可以）' : '（严格要求）'}，声调尽量一致。\n风格、字数、节奏贴近上下文，6 句互不相同。${round > 1 ? '上一批押韵不合格，请严格对准韵母再写。' : ''}`,
          },
        ])
        const parsed = parseCandidates(content).filter((c) => c !== anchorText.trim())
        seen += parsed.length
        const passed = parsed.filter((c) => rhymeMatch(tailOf(c, n), tails, { level }))
        valid = [...valid, ...passed.filter((c) => !valid.includes(c))]
      } catch (e) {
        setErr(String(e))
        break
      }
    }

    if (valid.length > 0) {
      setStats(`AI 写了 ${seen} 句 · ${valid.length} 句通过${near ? '近韵' : '严格'}验证 ✓`)
      setCandidates(valid.slice(0, 3))
    } else if (!err) {
      // 兜底：本地词库给韵脚词，永远不让面板空着
      const words = lookupRhymes(tails, { level, limit: 12 })
      setFallbackWords(words)
      setStats(
        words.length
          ? `AI 这轮没写出合格的${MODE_LABEL[n]}，先从词库给你 ${words.length} 个韵脚词顶着`
          : `词库里 ${finals} 韵的词也很少，换个韵或开近韵试试`,
      )
    }
    setLoading(false)
  }

  return (
    <div className="border-t border-neutral-200 bg-white px-4 pt-2.5 pb-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-neutral-400">
          {tails.length ? `补全 · ${tailDesc(tails)}` : '补全下一句'}
        </span>
        <button onClick={onClose} className="text-neutral-300 text-base leading-none px-1">
          ×
        </button>
      </div>

      {!keyed ? (
        <button onClick={onOpenSettings} className="text-xs text-[#3B5BFD] py-2">
          还没配置 API Key，点我去设置 →
        </button>
      ) : (
        <>
          <div className="flex items-center gap-1.5 mb-2.5 flex-wrap">
            <span className="text-[11px] text-neutral-400 mr-0.5">押韵</span>
            {[1, 2, 3, 4].map((m) => (
              <button
                key={m}
                onClick={() => setN(m)}
                className={`text-[11px] px-2.5 py-1 rounded-full ${
                  n === m ? 'bg-[#3B5BFD] text-white' : 'bg-neutral-100 text-neutral-500'
                }`}
              >
                {MODE_LABEL[m]}
              </button>
            ))}
            <button
              onClick={() => setNear((v) => !v)}
              className={`text-[11px] px-2.5 py-1 rounded-full ${
                near ? 'bg-emerald-100 text-emerald-600' : 'bg-neutral-100 text-neutral-400'
              }`}
              title="近韵：an/en、in/ing 等同韵部算押"
            >
              {near ? '近韵✓' : '严格'}
            </button>
            <span className="flex-1" />
            <button
              onClick={generate}
              disabled={loading}
              className="text-[12px] px-3 py-1.5 rounded-full bg-[#3B5BFD] text-white active:opacity-80 disabled:opacity-50"
            >
              {loading ? '想韵中…' : '✦ 给我三句'}
            </button>
          </div>

          {stats && (
            <p className={`text-[10px] mb-1.5 ${candidates.length ? 'text-emerald-500' : 'text-amber-500'}`}>
              {stats}
            </p>
          )}
          {err && <p className="text-[11px] text-red-500 mb-1.5">{err}</p>}

          <div className="space-y-1.5">
            {candidates.map((c, i) => (
              <button
                key={i}
                onClick={() => onPick(c)}
                className="w-full text-left px-3 py-2 rounded-xl bg-neutral-50 text-[14px] text-neutral-800 active:bg-[#3B5BFD] active:text-white"
              >
                {c}
              </button>
            ))}
          </div>

          {fallbackWords.length > 0 && (
            <div className="flex gap-1.5 flex-wrap mt-1">
              {fallbackWords.map(({ word }) => (
                <span
                  key={word}
                  className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-[12px]"
                >
                  {word}
                </span>
              ))}
            </div>
          )}
          {candidates.length > 0 && (
            <p className="text-[10px] text-neutral-300 mt-1.5">点一句插入为下一行</p>
          )}
        </>
      )}
    </div>
  )
}
