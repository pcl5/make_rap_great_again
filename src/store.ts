import { uid } from './types'
import type { Song, Section, LyricLine } from './types'

const LS_KEY = 'sanduan.songs.v1'
const API = '/api/songs'

function line(texts: string[]): LyricLine {
  const now = Date.now()
  return {
    id: uid(),
    versions: texts.map((t, i) => ({ text: t, ts: now - (texts.length - i) * 60000 })),
    active: texts.length - 1,
  }
}

function section(type: Section['type'], lines: LyricLine[]): Section {
  return { id: uid(), type, lines }
}

function sampleSongs(): Song[] {
  return [
    {
      id: uid(),
      title: '夜行',
      mood: 'chill',
      beat: {
        source: 'bilibili',
        url: 'https://www.bilibili.com/video/BV1xx411c7mD',
        name: 'Night City · 140BPM',
      },
      updatedAt: Date.now() - 86400000 * 2,
      sections: [
        section('Verse', [
          line(['霓虹在玻璃上写诗 这城市从不安静', '霓虹在玻璃上写字 这城市从不安静', '霓虹在玻璃上写诗 这城市从不睡']),
          line(['我的梦在地下室发霉 但没被现实掩埋']),
          line(['耳机里循环着旧旋律 麻痹我的神经', '耳机里循环旧旋律 麻痹我的神经']),
          line(['他们说我太冷血 我说那是生存必需品']),
        ]),
        section('Hook', [
          line(['从城西到城东 没人真的在听']),
          line(['键盘敲出的节奏 像是毒液在心里蔓延']),
        ]),
        section('Verse', [
          line(['时间不等人 所以我从不浪费时间']),
          line(['把痛苦写成押韵 这就是我的宣言']),
        ]),
      ],
    },
    {
      id: uid(),
      title: '思念了一夜又一夜',
      mood: '孤独',
      beat: null,
      updatedAt: Date.now() - 86400000 * 5,
      sections: [
        section('Hook', [
          line(['思念了一夜又一夜 我的麦克风不挂电']),
          line(['你的城市都变成焦点']),
        ]),
      ],
    },
    {
      id: uid(),
      title: 'what i want is b',
      mood: '',
      beat: null,
      updatedAt: Date.now() - 86400000 * 9,
      sections: [section('Verse', [line(['what i want is be ok'])])],
    },
  ]
}

/* ---------- 本地兜底 ---------- */
function lsLoad(): Song[] | null {
  try {
    const raw = localStorage.getItem(LS_KEY)
    return raw ? (JSON.parse(raw) as Song[]) : null
  } catch {
    return null
  }
}

function lsSave(songs: Song[]) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(songs))
  } catch {
    /* 本地文件过大时静默失败 */
  }
}

/* ---------- 云端（本地同步服务器 / 未来 Supabase） ---------- */
async function apiGet(): Promise<Song[] | null> {
  try {
    const r = await fetch(API, { signal: AbortSignal.timeout(3000) })
    if (!r.ok) return null
    return (await r.json()) as Song[]
  } catch {
    return null
  }
}

async function apiPut(songs: Song[]): Promise<boolean> {
  try {
    const r = await fetch(API, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(songs),
      signal: AbortSignal.timeout(5000),
    })
    return r.ok
  } catch {
    return false
  }
}

export type SyncStatus = 'loading' | 'synced' | 'local'

/**
 * 启动加载：优先云端；云端为空但本地有数据 → 迁移上云；都没有 → 示例数据
 */
export async function loadSongs(): Promise<{ songs: Song[]; status: SyncStatus }> {
  const cloud = await apiGet()
  const local = lsLoad()

  if (cloud && cloud.length > 0) {
    lsSave(cloud)
    return { songs: cloud, status: 'synced' }
  }
  if (cloud && cloud.length === 0 && local && local.length > 0) {
    await apiPut(local) // 本地 → 云端迁移
    return { songs: local, status: 'synced' }
  }
  if (local && local.length > 0) {
    return { songs: local, status: cloud ? 'synced' : 'local' }
  }
  const s = sampleSongs()
  lsSave(s)
  if (cloud) await apiPut(s)
  return { songs: s, status: cloud ? 'synced' : 'local' }
}

/* 防抖保存：本地立即写，云端 800ms 合并写 */
let timer: number | null = null
export function saveSongs(songs: Song[], onSynced?: (ok: boolean) => void) {
  lsSave(songs)
  if (timer) clearTimeout(timer)
  timer = window.setTimeout(async () => {
    const ok = await apiPut(songs)
    onSynced?.(ok)
  }, 800)
}

export function newSong(): Song {
  return {
    id: uid(),
    title: '',
    mood: '',
    beat: null,
    updatedAt: Date.now(),
    sections: [section('Verse', [line([''])])],
  }
}
