// 情绪标签注册表：说唱常用预设 + 自定义，每个标签自动分配独特颜色
export interface Mood {
  name: string
  bg: string
  fg: string
  custom?: boolean
}

const PALETTE: { bg: string; fg: string }[] = [
  { bg: '#DBEAFE', fg: '#1D4ED8' }, // 蓝
  { bg: '#FCE7F3', fg: '#BE185D' }, // 粉
  { bg: '#E0E7FF', fg: '#4338CA' }, // 靛
  { bg: '#FEF3C7', fg: '#B45309' }, // 橙
  { bg: '#DCFCE7', fg: '#15803D' }, // 绿
  { bg: '#F3E8FF', fg: '#7E22CE' }, // 紫
  { bg: '#CFFAFE', fg: '#0E7490' }, // 青
  { bg: '#FFEDD5', fg: '#C2410C' }, // 橘
  { bg: '#ECFCCB', fg: '#4D7C0F' }, // 草
  { bg: '#FAE8FF', fg: '#A21CAF' }, // 品红
  { bg: '#FEE2E2', fg: '#B91C1C' }, // 红
  { bg: '#E2E8F0', fg: '#334155' }, // 岩
]

const PRESET: Mood[] = [
  { name: '帅', ...PALETTE[0] },
  { name: '荡', ...PALETTE[1] },
  { name: 'emo', ...PALETTE[2] },
  { name: '开心', ...PALETTE[3] },
]

const KEY = 'sanduan.moods.v1'

function loadCustom(): Mood[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]')
  } catch {
    return []
  }
}

export function allMoods(): Mood[] {
  return [...PRESET, ...loadCustom()]
}

/** 新增自定义情绪：自动挑一个没被占用的颜色 */
export function addMood(name: string): Mood | null {
  const clean = name.trim().slice(0, 8)
  if (!clean) return null
  const existing = allMoods()
  if (existing.some((m) => m.name === clean)) return existing.find((m) => m.name === clean)!

  const used = new Set(existing.map((m) => m.bg))
  let color = PALETTE.find((c) => !used.has(c.bg))
  if (!color) {
    // 调色板用尽：按名字哈希生成一个 HSL 浅色
    let h = 0
    for (const ch of clean) h = (h * 31 + ch.charCodeAt(0)) % 360
    color = { bg: `hsl(${h} 80% 92%)`, fg: `hsl(${h} 60% 32%)` }
  }
  const mood: Mood = { name: clean, ...color, custom: true }
  localStorage.setItem(KEY, JSON.stringify([...loadCustom(), mood]))
  return mood
}

export function moodColor(name: string): { bg: string; fg: string } | null {
  const m = allMoods().find((x) => x.name === name)
  return m ? { bg: m.bg, fg: m.fg } : null
}
