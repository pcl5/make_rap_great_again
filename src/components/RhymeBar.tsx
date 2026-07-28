import { useEffect, useMemo, useState } from 'react'
import { callAI, parseCandidates, hasAIKey } from '../ai'
import { tailOf, rhymeMatch } from '../rhyme'

/* ---------- 静态兜底词库（没配 key / 离线时用） ---------- */
const RHYME_GROUPS: Record<string, { key: string; words: string[] }> = {
  an: { key: 'an / ian / uan', words: ['房间', '瞬间', '中间', '期间', '人间', '眉间', '蔓延', '宣言', '边缘', '失眠', '底线', '画面'] },
  ing: { key: 'ing / eng', words: ['安静', '神经', '曾经', '清醒', '拼命', '孤城', '冷风', '心声', '完整'] },
  i: { key: 'i / ü', words: ['身体', '用力', '抽屉', '回忆', '更替', '落地', '栖息', '雨季', '犹豫', '失去'] },
  ang: { key: 'ang', words: ['方向', '橱窗', '微光', '滚烫', '远方', '状况', '隐藏', '土壤', '心脏', '目光'] },
  ao: { key: 'ao', words: ['街道', '奔跑', '燃烧', '城堡', '喧嚣', '转角', '解药', '停靠', '破晓', '人潮'] },
  ou: { key: 'ou', words: ['路口', '退后', '保留', '出口', '泪流', '左右', '借口', '独奏', '走丢', '从头'] },
  en: { key: 'en / un', words: ['认真', '凌晨', '剧本', '青春', '体温', '裂痕', '安稳', '天真', '分寸', '黄昏'] },
  u: { key: 'u', words: ['退路', '深处', '凝固', '入骨', '俘虏', '夜幕', '独舞', '包袱', '放逐', '世俗'] },
}

const CHAR_TO_GROUP: Record<string, string> = {
  间: 'an', 边: 'an', 眠: 'an', 线: 'an', 面: 'an', 言: 'an', 延: 'an', 缘: 'an', 远: 'an', 晚: 'an', 暗: 'an', 看: 'an', 半: 'an', 散: 'an',
  静: 'ing', 经: 'ing', 听: 'ing', 醒: 'ing', 命: 'ing', 城: 'ing', 风: 'ing', 声: 'ing', 整: 'ing', 冷: 'ing', 等: 'ing', 疼: 'ing',
  体: 'i', 力: 'i', 忆: 'i', 地: 'i', 季: 'i', 去: 'i', 虑: 'i', 雨: 'i', 曲: 'i', 句: 'i', 戏: 'i', 泣: 'i',
  向: 'ang', 光: 'ang', 方: 'ang', 烫: 'ang', 藏: 'ang', 脏: 'ang', 望: 'ang', 上: 'ang', 场: 'ang', 样: 'ang',
  道: 'ao', 跑: 'ao', 烧: 'ao', 嚣: 'ao', 角: 'ao', 药: 'ao', 晓: 'ao', 潮: 'ao', 笑: 'ao', 掉: 'ao', 要: 'ao',
  口: 'ou', 后: 'ou', 留: 'ou', 流: 'ou', 右: 'ou', 奏: 'ou', 丢: 'ou', 头: 'ou', 手: 'ou', 酒: 'ou', 走: 'ou',
  真: 'en', 晨: 'en', 春: 'en', 温: 'en', 痕: 'en', 稳: 'en', 寸: 'en', 昏: 'en', 人: 'en', 分: 'en', 问: 'en', 门: 'en',
  路: 'u', 处: 'u', 固: 'u', 骨: 'u', 幕: 'u', 舞: 'u', 袱: 'u', 俗: 'u', 苦: 'u', 出: 'u', 书: 'u', 树: 'u',
}

interface Props {
  anchorText: string
  onPick: (word: string) => void
  onClose: () => void
}

interface AIWords {
  two: string[]
  three: string[]
  strict: string[]
}

export default function RhymeBar({ anchorText, onPick, onClose }: Props) {
  const defaultQuery = anchorText.trim().match(/[一-龥]/)?.length
    ? (anchorText.trim().match(/[一-龥]/g) || []).slice(-1)[0]
    : ''
  const [query, setQuery] = useState(defaultQuery)
  const [aiWords, setAiWords] = useState<AIWords | null>(null)
  const [loading, setLoading] = useState(false)
  const [fallback, setFallback] = useState(false)
  const keyed = hasAIKey()

  const tails = tailOf(query, 1)
  const target = tails[0]

  const generate = async (q: string) => {
    const t = tailOf(q, 1)[0]
    if (!t) return
    setLoading(true)
    setFallback(false)
    try {
      const content = await callAI([
        { role: 'system', content: '你是中文押韵词典，只输出词语，每行一个，不要编号、不要解释。' },
        {
          role: 'user',
          content: `给出 24 个与「${t.char}」押韵的中文词语（说唱写词可用，要常用词）。硬性要求：每个词的最后一个字韵母必须是「${t.final}」。二字词和三字词大约各一半，尽量给新词不要烂大街。`,
        },
      ])
      const all = parseCandidates(content).filter((w) => w.length >= 2 && w.length <= 5)
      const ok = all.filter((w) => rhymeMatch(tailOf(w, 1), [t]))
      setAiWords({
        two: ok.filter((w) => w.length === 2),
        three: ok.filter((w) => w.length >= 3),
        strict: ok.filter((w) => rhymeMatch(tailOf(w, 1), [t], true)),
      })
      if (!ok.length) setFallback(true)
    } catch {
      setFallback(true) // 失败降级静态词库
    }
    setLoading(false)
  }

  // 首次或换词时生成（有 key 才走 AI）
  useEffect(() => {
    setAiWords(null)
    if (keyed && target) generate(query)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  /* 静态兜底 */
  const staticWords = useMemo(() => {
    if (!target) return RHYME_GROUPS.an.words
    // 优先用拼音匹配静态词库
    for (const g of Object.values(RHYME_GROUPS)) {
      const hit = g.words.find((w) => rhymeMatch(tailOf(w, 1), [target]))
      if (hit) return g.words
    }
    const g = CHAR_TO_GROUP[target.char]
    return g ? RHYME_GROUPS[g].words : RHYME_GROUPS.an.words
  }, [target?.char, target?.final]) // eslint-disable-line react-hooks/exhaustive-deps

  const useStatic = !keyed || fallback

  return (
    <div className="border-t border-neutral-200 bg-white px-4 pt-2 pb-3">
      <div className="flex items-center justify-between mb-2 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs text-neutral-400 shrink-0">押韵提示 · 基于</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value.slice(-2))}
            className="w-12 text-xs px-2 py-1 rounded-lg bg-neutral-100 outline-none text-center"
          />
          {target && (
            <span className="text-[10px] text-neutral-300 truncate">
              韵母 {target.final} · {target.tone} 声
            </span>
          )}
        </div>
        <button onClick={onClose} className="text-neutral-300 text-base leading-none px-1 shrink-0">
          ×
        </button>
      </div>

      {loading ? (
        <p className="text-xs text-neutral-300 py-3 text-center">翻韵脚中…</p>
      ) : useStatic ? (
        <>
          <div className="flex gap-2 overflow-x-auto no-scrollbar">
            {staticWords.map((w) => (
              <Chip key={w} w={w} onPick={onPick} />
            ))}
          </div>
          {!keyed && (
            <p className="text-[10px] text-neutral-300 mt-1.5">静态词库 · 配置 API Key 后升级为无限 AI 词库</p>
          )}
          {keyed && fallback && (
            <p className="text-[10px] text-neutral-300 mt-1.5">AI 暂不可用，已切静态词库</p>
          )}
        </>
      ) : aiWords ? (
        <div className="space-y-1.5 max-h-40 overflow-y-auto">
          {aiWords.two.length > 0 && (
            <Row label="双字" words={aiWords.two} onPick={onPick} />
          )}
          {aiWords.three.length > 0 && (
            <Row label="三字+" words={aiWords.three} onPick={onPick} />
          )}
          {aiWords.strict.length > 0 && (
            <Row label="同声调" words={aiWords.strict} onPick={onPick} accent />
          )}
          <button onClick={() => generate(query)} className="text-[11px] text-[#3B5BFD] pt-0.5">
            ⟳ 换一批
          </button>
        </div>
      ) : null}
    </div>
  )
}

function Chip({ w, onPick }: { w: string; onPick: (w: string) => void }) {
  return (
    <button
      onClick={() => onPick(w)}
      className="shrink-0 px-3 py-1.5 rounded-full bg-neutral-100 text-sm text-neutral-700 active:bg-[#3B5BFD] active:text-white"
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
      <span className={`shrink-0 text-[10px] mt-1.5 ${accent ? 'text-[#3B5BFD]' : 'text-neutral-300'}`}>
        {label}
      </span>
      <div className="flex gap-1.5 flex-wrap">
        {words.slice(0, 10).map((w) => (
          <Chip key={w} w={w} onPick={onPick} />
        ))}
      </div>
    </div>
  )
}
