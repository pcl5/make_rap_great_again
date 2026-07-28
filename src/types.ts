// 三段 · 数据模型

export type SectionType = 'Verse' | 'Hook' | 'Bridge'

export interface LineVersion {
  text: string
  ts: number
}

export interface LyricLine {
  id: string
  versions: LineVersion[] // 最后一个 = 当前版本
  active: number // 当前使用的版本下标
}

export interface Section {
  id: string
  type: SectionType
  lines: LyricLine[]
}

export type BeatSource = 'youtube' | 'bilibili' | 'netease' | 'local'

export interface Beat {
  source: BeatSource
  url: string // 原始链接，本地文件为 objectURL 占位
  name: string
  localData?: string // 本地文件的 dataURL（原型阶段存 localStorage）
}

export interface Song {
  id: string
  title: string
  mood: string // 情绪标签，如 chill / 愤怒，空串 = 未标记
  beat: Beat | null
  sections: Section[]
  updatedAt: number
}

export const uid = () => Math.random().toString(36).slice(2, 10)

export const currentText = (l: LyricLine) => l.versions[l.active]?.text ?? ''
