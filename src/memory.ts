// Memory 知识库：把写过的歌词结构化存起来，供 AI 读取
// 数据放同步服务器（memory.json），本地 localStorage 兜底，不进 Git
import { uid, currentText } from './types'
import type { Song } from './types'
import { tailOf } from './rhyme'

export interface MemoryEntry {
  id: string
  text: string // 歌词行
  song: string // 歌名
  section: string // Verse / Hook / Bridge
  mood: string // 情绪标签
  final: string // 句尾韵母（引擎预计算）
  tone: string // 句尾声调
  ts: number
}

export interface MemoryStore {
  entries: MemoryEntry[]
  profiles: unknown[] // 二期：风格档案，先占位
}

const LS_KEY = 'sanduan.memory.v1'
const API = '/api/memory'

function lsLoad(): MemoryStore | null {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (!raw) return null
    const d = JSON.parse(raw)
    return { entries: d.entries ?? [], profiles: d.profiles ?? [] }
  } catch {
    return null
  }
}

function lsSave(m: MemoryStore) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(m))
  } catch {
    /* ignore */
  }
}

export async function loadMemory(): Promise<MemoryStore> {
  try {
    const r = await fetch(API, { signal: AbortSignal.timeout(3000) })
    if (r.ok) {
      const d = await r.json()
      const m = { entries: d.entries ?? [], profiles: d.profiles ?? [] }
      lsSave(m)
      return m
    }
  } catch {
    /* 离线 */
  }
  return lsLoad() ?? { entries: [], profiles: [] }
}

export async function saveMemory(m: MemoryStore): Promise<void> {
  lsSave(m)
  try {
    await fetch(API, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(m),
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    /* 离线时本地已存 */
  }
}

/** 把所有歌导入记忆（按文本去重），返回新增行数 */
export function importSongs(mem: MemoryStore, songs: Song[]): { next: MemoryStore; added: number } {
  const seen = new Set(mem.entries.map((e) => e.text))
  const fresh: MemoryEntry[] = []
  for (const song of songs) {
    for (const sec of song.sections) {
      for (const ln of sec.lines) {
        const text = currentText(ln).trim()
        if (!text || seen.has(text)) continue
        seen.add(text)
        const tail = tailOf(text, 1)[0]
        fresh.push({
          id: uid(),
          text,
          song: song.title || '未命名',
          section: sec.type,
          mood: song.mood,
          final: tail?.final ?? '',
          tone: tail?.tone ?? '',
          ts: ln.versions[ln.active]?.ts ?? Date.now(),
        })
      }
    }
  }
  return { next: { ...mem, entries: [...mem.entries, ...fresh] }, added: fresh.length }
}

/** 韵脚分布统计（top N） */
export function finalStats(entries: MemoryEntry[], top = 5): [string, number][] {
  const c = new Map<string, number>()
  for (const e of entries) {
    if (e.final) c.set(e.final, (c.get(e.final) ?? 0) + 1)
  }
  return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, top)
}
