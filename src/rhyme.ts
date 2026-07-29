// 押韵引擎：AI 负责想，这里负责验
// 单押/双押/三押/四押 = 句尾 1/2/3/4 个字的韵母相同
// 严格 = 韵母完全相同；宽松(近韵) = 同一韵部即可（说唱实战惯例）
import { pinyin } from 'pinyin-pro'

const INITIALS = [
  'zh', 'ch', 'sh',
  'b', 'p', 'm', 'f', 'd', 't', 'n', 'l',
  'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w',
]

/** 说唱实战近韵表（参考十三辙 + 现代 rap 鼻音混押惯例） */
const NEAR_GROUPS: string[][] = [
  ['a', 'ia', 'ua'],
  ['o', 'uo', 'e'],
  ['ie', 'üe'],
  ['i', 'ü'],
  ['u'],
  ['ai', 'uai'],
  ['ei', 'ui'],
  ['ao', 'iao'],
  ['ou', 'iu'],
  ['an', 'ian', 'uan', 'üan'],
  ['en', 'in', 'un', 'ün', 'eng', 'ing', 'ong', 'iong'], // 鼻音大队：en/in/eng/ing 混押
  ['ang', 'iang', 'uang'],
]

function nearGroup(final: string): string[] {
  return NEAR_GROUPS.find((g) => g.includes(final)) ?? [final]
}

export interface Tail {
  char: string
  final: string // 韵母，如 ian / eng / ü
  tone: string // 1-5，空 = 未知
}

function splitPy(py: string): { final: string; tone: string } {
  const tone = py.match(/[1-5]$/)?.[0] ?? ''
  const body = py.replace(/[1-5]$/, '').replace(/u:/g, 'ü').replace(/v/g, 'ü')
  const initial = INITIALS.find((i) => body.startsWith(i))
  return { final: initial ? body.slice(initial.length) : body, tone }
}

/** 取文本句尾 n 个汉字的韵脚（不足 n 个就有多少取多少） */
export function tailOf(text: string, n = 1): Tail[] {
  const chars = text.trim().match(/[一-龥]/g) || []
  const slice = chars.slice(-Math.max(1, Math.min(n, chars.length || 1)))
  if (!slice.length) return []
  const pys = pinyin(slice.join(''), { toneType: 'num', type: 'array' }) as string[]
  return slice.map((c, i) => ({ char: c, ...splitPy(pys[i] || '') }))
}

export type MatchLevel = 'strict' | 'near'

/** 两组韵脚是否押上。level=strict 韵母全等；level=near 同韵部即可。tone=true 时声调也要全等 */
export function rhymeMatch(
  a: Tail[],
  b: Tail[],
  opts: { level?: MatchLevel; tone?: boolean } = {},
): boolean {
  const { level = 'strict', tone = false } = opts
  if (!a.length || a.length !== b.length) return false
  return a.every((t, i) => {
    if (!t.final || !b[i].final) return false
    const finalOk =
      level === 'strict'
        ? t.final === b[i].final
        : nearGroup(t.final).includes(b[i].final)
    return finalOk && (!tone || t.tone === b[i].tone)
  })
}

/** 与某韵脚同韵部的所有韵母（用于词库召回） */
export function finalsOfLevel(final: string, level: MatchLevel): string[] {
  return level === 'strict' ? [final] : nearGroup(final)
}

/** 韵母+声调简述，给 AI 提示和界面展示用 */
export function tailDesc(tails: Tail[]): string {
  if (!tails.length) return ''
  const finals = tails.map((t) => t.final).join('·')
  const tones = tails.map((t) => t.tone || '?').join('·')
  const n = ['', '单', '双', '三', '四', '五'][tails.length] ?? tails.length
  return `${n}押 · 韵母 ${finals} · 声调 ${tones}`
}
