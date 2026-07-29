// 本地押韵词库：4.6 万词条，韵母索引，离线可用，零延迟
import dict from './data/rhymeDict.json'
import { tailOf, rhymeMatch, finalsOfLevel, type Tail, type MatchLevel } from './rhyme'

interface Dict {
  idx1: Record<string, [string, string][]>
  idx2: Record<string, [string, string][]>
}
const D = dict as unknown as Dict

export interface LexWord {
  word: string
  tone: string // 尾字声调；idx2 为尾两字声调
}

/**
 * 查与目标韵脚押韵的词。
 * 先按韵母索引召回，再用引擎复核（宽松档会扩大召回到同韵部）。
 */
export function lookupRhymes(
  tails: Tail[],
  opts: { level?: MatchLevel; limit?: number } = {},
): LexWord[] {
  const { level = 'near', limit = 60 } = opts
  const n = tails.length
  if (!n) return []

  const pool: [string, string][] = []
  if (n === 1) {
    for (const f of finalsOfLevel(tails[0].final, level)) {
      pool.push(...(D.idx1[f] ?? []))
    }
  } else {
    const a = tails[n - 2]
    const b = tails[n - 1]
    for (const fa of finalsOfLevel(a.final, level)) {
      for (const fb of finalsOfLevel(b.final, level)) {
        pool.push(...(D.idx2[`${fa}+${fb}`] ?? []))
      }
    }
  }

  const seen = new Set<string>()
  const out: LexWord[] = []
  for (const [word, tone] of pool) {
    if (seen.has(word) || word.length < n) continue
    seen.add(word)
    // 引擎复核（多音字/召回误差兜底）
    if (n > 2 || level === 'near') {
      if (!rhymeMatch(tailOf(word, n), tails, { level })) continue
    }
    out.push({ word, tone })
    if (out.length >= limit) break
  }
  return out
}
