import { useState } from 'react'
import { callAI, parseCandidates, hasAIKey } from '../ai'
import { tailOf, rhymeMatch, tailDesc } from '../rhyme'

type Mode = 'auto' | '1' | '2' | '3'

interface Props {
  anchorText: string // 当前行文本（上一行）
  context: string // 整首歌上下文
  onPick: (line: string) => void
  onClose: () => void
  onOpenSettings: () => void
}

export default function AIPanel({ anchorText, context, onPick, onClose, onOpenSettings }: Props) {
  const [mode, setMode] = useState<Mode>('auto')
  const [loading, setLoading] = useState(false)
  const [candidates, setCandidates] = useState<string[]>([])
  const [err, setErr] = useState('')
  const [roundInfo, setRoundInfo] = useState('')

  const n = mode === 'auto' ? (tailOf(anchorText, 2).length >= 2 ? 2 : 1) : Number(mode)
  const tails = tailOf(anchorText, n)
  const keyed = hasAIKey()

  const generate = async () => {
    if (!tails.length) {
      setErr('先在上一行写点东西，我才能找韵脚')
      return
    }
    setLoading(true)
    setErr('')
    setCandidates([])
    setRoundInfo('')
    const modeName = ['', '单押', '双押', '三押'][n]
    const tailText = tails.map((t) => t.char).join('')
    const finals = tails.map((t) => t.final).join('·')

    let valid: string[] = []
    for (let round = 1; round <= 2 && valid.length < 3; round++) {
      try {
        const content = await callAI([
          {
            role: 'system',
            content:
              '你是中文说唱写词助手，只输出歌词本身，每行一句，不要编号、不要解释、不要书名号。',
          },
          {
            role: 'user',
            content: `这是正在写的歌：\n${context}\n\n请续写 5 句「下一句」，接在上一句「${anchorText}」之后。\n硬性要求：每句的最后 ${n} 个字必须与「${tailText}」押${modeName}，韵母必须是 ${finals}，声调尽量一致。\n风格、字数、节奏贴近上下文，5 句要互不相同。${round === 2 ? '上一批不合格，换一批更大胆的。' : ''}`,
          },
        ])
        const parsed = parseCandidates(content).filter((c) => c !== anchorText.trim())
        const passed = parsed.filter((c) => rhymeMatch(tailOf(c, n), tails))
        valid = [...valid, ...passed.filter((c) => !valid.includes(c))]
      } catch (e) {
        setErr(String(e))
        break
      }
    }
    if (valid.length > 0) setRoundInfo(`已验证 ${modeName} ✓`)
    else if (!err) setErr('AI 今天韵感不佳，再点一次试试')
    setCandidates(valid.slice(0, 3))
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
          <div className="flex items-center gap-1.5 mb-2.5">
            <span className="text-[11px] text-neutral-400 mr-1">押韵</span>
            {(
              [
                ['auto', '自动'],
                ['1', '单押'],
                ['2', '双押'],
                ['3', '三押'],
              ] as [Mode, string][]
            ).map(([m, label]) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`text-[11px] px-2.5 py-1 rounded-full ${
                  mode === m ? 'bg-[#3B5BFD] text-white' : 'bg-neutral-100 text-neutral-500'
                }`}
              >
                {label}
              </button>
            ))}
            <span className="flex-1" />
            <button
              onClick={generate}
              disabled={loading}
              className="text-[12px] px-3 py-1.5 rounded-full bg-[#3B5BFD] text-white active:opacity-80 disabled:opacity-50"
            >
              {loading ? '想韵中…' : '✦ 给我三句'}
            </button>
          </div>

          {roundInfo && <p className="text-[10px] text-emerald-500 mb-1.5">{roundInfo}</p>}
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
          {candidates.length > 0 && (
            <p className="text-[10px] text-neutral-300 mt-1.5">点一句插入为下一行 · 已按韵母+声调验证</p>
          )}
        </>
      )}
    </div>
  )
}
