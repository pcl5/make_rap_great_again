// 押韵引擎：AI 负责想，这里负责验
// 单押/双押/三押 = 句尾 1/2/3 个字的韵母相同；声调可选严格一致
import { pinyin } from 'pinyin-pro'

const INITIALS = [
  'zh', 'ch', 'sh',
  'b', 'p', 'm', 'f', 'd', 't', 'n', 'l',
  'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w',
]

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

/** 两组韵脚是否押上：韵母必须全等；strictTone 时声调也要全等 */
export function rhymeMatch(a: Tail[], b: Tail[], strictTone = false): boolean {
  if (!a.length || a.length !== b.length) return false
  return a.every(
    (t, i) => t.final === b[i].final && t.final !== '' && (!strictTone || t.tone === b[i].tone),
  )
}

/** 韵脚展示用：间(ian1) */
export function tailLabel(tails: Tail[]): string {
  return tails.map((t) => `${t.char}(${t.final}${t.tone})`).join(' ')
}

/** 韵母+声调简述，给 AI 提示和界面展示用 */
export function tailDesc(tails: Tail[]): string {
  if (!tails.length) return ''
  const finals = tails.map((t) => t.final).join('·')
  const tones = tails.map((t) => t.tone || '?').join('·')
  const n = ['', '单', '双', '三', '四', '五'][tails.length] ?? tails.length
  return `${n}押 · 韵母 ${finals} · 声调 ${tones}`
}
