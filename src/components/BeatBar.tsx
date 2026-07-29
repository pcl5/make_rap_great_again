import { useEffect, useRef, useState } from 'react'
import type { Beat, BeatSource } from '../types'

/* ---------- 来源识别 ---------- */
export function detectSource(url: string): BeatSource | null {
  if (/youtube\.com|youtu\.be/.test(url)) return 'youtube'
  if (/bilibili\.com|b23\.tv/.test(url)) return 'bilibili'
  if (/music\.163\.com|网易云/.test(url)) return 'netease'
  return null
}

export function youtubeId(url: string): string | null {
  const m = url.match(/(?:v=|youtu\.be\/|embed\/)([\w-]{6,})/)
  return m ? m[1] : null
}

export function bilibiliEmbed(url: string): string | null {
  const bv = url.match(/BV[\w]+/)?.[0]
  if (bv) return `https://player.bilibili.com/player.html?bvid=${bv}&autoplay=0&muted=0`
  const aid = url.match(/av(\d+)/i)?.[1]
  if (aid) return `https://player.bilibili.com/player.html?aid=${aid}&autoplay=0`
  return null
}

export function neteaseEmbed(url: string): string | null {
  const id = url.match(/[?&]id=(\d+)/)?.[1] || url.match(/song\/(\d+)/)?.[1]
  if (!id) return null
  return `https://music.163.com/outchain/player?type=2&id=${id}&auto=0&height=66`
}

const SOURCE_LABEL: Record<BeatSource, string> = {
  youtube: 'YouTube',
  bilibili: '哔哩哔哩',
  netease: '网易云',
  local: '本地',
}

const SOURCE_COLOR: Record<BeatSource, string> = {
  youtube: 'bg-red-500',
  bilibili: 'bg-pink-400',
  netease: 'bg-red-600',
  local: 'bg-neutral-500',
}

function fmt(sec: number) {
  if (!isFinite(sec) || sec < 0) sec = 0
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/* ---------- YouTube 播放器（隐藏 iframe，真实播放） ---------- */
declare global {
  interface Window {
    YT?: any
    onYouTubeIframeAPIReady?: () => void
  }
}

let ytApiPromise: Promise<any> | null = null
function loadYT(): Promise<any> {
  if (ytApiPromise) return ytApiPromise
  ytApiPromise = new Promise((resolve) => {
    if (window.YT?.Player) return resolve(window.YT)
    const tag = document.createElement('script')
    tag.src = 'https://www.youtube.com/iframe_api'
    document.head.appendChild(tag)
    window.onYouTubeIframeAPIReady = () => resolve(window.YT)
  })
  return ytApiPromise
}

/* ---------- 组件 ---------- */
interface Props {
  beat: Beat | null
  onAttach: (beat: Beat) => void
  onDetach: () => void
}

export default function BeatBar({ beat, onAttach, onDetach }: Props) {
  const [editing, setEditing] = useState(false)
  const [url, setUrl] = useState('')
  const [err, setErr] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  // 播放状态（YouTube / 本地 / B站直链）
  const [playing, setPlaying] = useState(false)
  const [cur, setCur] = useState(0)
  const [dur, setDur] = useState(0)
  const [embedOpen, setEmbedOpen] = useState(true)
  const [biliErr, setBiliErr] = useState(false)
  const biliRetried = useRef(false)
  const ytPlayer = useRef<any>(null)
  const ytHost = useRef<HTMLDivElement>(null)
  const audioRef = useRef<HTMLAudioElement>(null)

  const bvid = beat?.source === 'bilibili' ? beat.url.match(/BV[\w]+/)?.[0] : null
  const audioSrc =
    beat?.source === 'local' ? beat.localData : bvid ? `/api/bilibili/stream?bvid=${bvid}` : null

  // 网易云走官方内嵌播放器；B站优先走服务器解析的直链（失败时降级为内嵌）
  const embedUrl =
    beat?.source === 'netease'
      ? neteaseEmbed(beat.url)
      : beat?.source === 'bilibili' && biliErr
        ? bilibiliEmbed(beat.url)
        : null
  const hasOwnControls = beat ? !embedUrl : false

  // YouTube 初始化
  useEffect(() => {
    if (!beat || beat.source !== 'youtube') return
    const id = youtubeId(beat.url)
    if (!id) return
    let cancelled = false
    loadYT().then((YT) => {
      if (cancelled || !ytHost.current) return
      ytPlayer.current = new YT.Player(ytHost.current, {
        videoId: id,
        width: 1,
        height: 1,
        playerVars: { controls: 0, disablekb: 1 },
        events: {
          onReady: (e: any) => setDur(e.target.getDuration() || 0),
          onStateChange: (e: any) => {
            if (e.data === 1) setPlaying(true)
            if (e.data === 2 || e.data === 0) setPlaying(false)
          },
        },
      })
    })
    return () => {
      cancelled = true
      try {
        ytPlayer.current?.destroy?.()
      } catch {
        /* ignore */
      }
      ytPlayer.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat?.url])

  // YouTube 进度轮询
  useEffect(() => {
    if (!beat || beat.source !== 'youtube') return
    const t = window.setInterval(() => {
      if (ytPlayer.current?.getCurrentTime) {
        setCur(ytPlayer.current.getCurrentTime())
        setDur(ytPlayer.current.getDuration?.() || 0)
      }
    }, 500)
    return () => clearInterval(t)
  }, [beat])

  useEffect(() => {
    setPlaying(false)
    setCur(0)
    setDur(0)
    setEmbedOpen(true)
    setBiliErr(false)
    biliRetried.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat?.url])

  // B站直链加载失败：先自动重试一次（常见于服务器重启/网络抖动），再失败才降级内嵌
  const onBiliAudioError = () => {
    if (beat?.source !== 'bilibili') return
    if (!biliRetried.current) {
      biliRetried.current = true
      setBiliErr(true)
      window.setTimeout(() => setBiliErr(false), 2500) // 2.5 秒后重建 audio 重试
    } else {
      setBiliErr(true) // 第二次失败：稳定降级为内嵌播放器
    }
  }

  /* ---------- 未关联：输入区 ---------- */
  if (!beat) {
    return (
      <div className="px-4 mt-2">
        {!editing ? (
          <button
            onClick={() => setEditing(true)}
            className="w-full flex items-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-neutral-300 text-neutral-400 text-sm active:bg-neutral-100"
          >
            <span className="text-base">♪</span> 关联伴奏
          </button>
        ) : (
          <div className="rounded-xl bg-white p-3 shadow-sm">
            <div className="flex gap-2">
              <input
                autoFocus
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value)
                  setErr('')
                }}
                placeholder="粘贴链接：B站 / YouTube / 网易云"
                className="flex-1 min-w-0 text-sm px-3 py-2 rounded-lg bg-neutral-100 outline-none placeholder:text-neutral-400"
              />
              <button
                onClick={() => {
                  const src = detectSource(url.trim())
                  if (!src) {
                    setErr('暂未识别，支持 B站 / YouTube / 网易云链接')
                    return
                  }
                  if (src === 'bilibili' && !bilibiliEmbed(url.trim())) {
                    setErr('没认出 B站视频号，链接里需要有 BV 号')
                    return
                  }
                  if (src === 'netease' && !neteaseEmbed(url.trim())) {
                    setErr('没认出网易云歌曲 ID，请复制完整歌曲链接')
                    return
                  }
                  const name =
                    url.trim().replace(/^https?:\/\//, '').slice(0, 32) || SOURCE_LABEL[src]
                  onAttach({ source: src, url: url.trim(), name })
                  setEditing(false)
                  setUrl('')
                }}
                className="shrink-0 px-3 py-2 rounded-lg bg-[#3B5BFD] text-white text-sm active:opacity-80"
              >
                关联
              </button>
            </div>
            <div className="flex items-center justify-between mt-2">
              <button
                onClick={() => fileRef.current?.click()}
                className="text-xs text-[#3B5BFD] active:opacity-70"
              >
                或选择本地音频文件
              </button>
              <button onClick={() => setEditing(false)} className="text-xs text-neutral-400">
                取消
              </button>
            </div>
            {err && <p className="text-xs text-red-500 mt-1.5">{err}</p>}
            <input
              ref={fileRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (!f) return
                const reader = new FileReader()
                reader.onload = () => {
                  onAttach({
                    source: 'local',
                    url: f.name,
                    name: f.name,
                    localData: String(reader.result),
                  })
                  setEditing(false)
                }
                reader.readAsDataURL(f)
              }}
            />
          </div>
        )}
      </div>
    )
  }

  /* ---------- 已关联 ---------- */
  const toggle = () => {
    if (beat.source === 'youtube') {
      const p = ytPlayer.current
      if (!p) return
      playing ? p.pauseVideo?.() : p.playVideo?.()
    } else if (audioSrc) {
      const a = audioRef.current
      if (!a) return
      if (playing) {
        a.pause()
        setPlaying(false)
      } else {
        a.play().catch(onBiliAudioError)
        setPlaying(true)
      }
    }
  }

  const seek = (v: number) => {
    setCur(v)
    if (beat.source === 'youtube') ytPlayer.current?.seekTo?.(v, true)
    else if (audioRef.current) audioRef.current.currentTime = v
  }

  return (
    <div className="px-4 mt-2">
      <div className="rounded-xl bg-white px-3 py-2.5 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span
            className={`shrink-0 w-6 h-6 rounded-md ${SOURCE_COLOR[beat.source]} text-white text-[10px] flex items-center justify-center font-bold`}
          >
            {SOURCE_LABEL[beat.source][0]}
          </span>
          <span className="flex-1 min-w-0 truncate text-sm text-neutral-700">{beat.name}</span>

          {hasOwnControls ? (
            <button
              onClick={toggle}
              className="shrink-0 w-8 h-8 rounded-full bg-[#3B5BFD] text-white flex items-center justify-center active:opacity-80"
              aria-label="播放/暂停"
            >
              {playing ? (
                <span className="flex gap-[3px]">
                  <i className="w-[3px] h-3 bg-white rounded-sm" />
                  <i className="w-[3px] h-3 bg-white rounded-sm" />
                </span>
              ) : (
                <span className="ml-0.5 w-0 h-0 border-y-[6px] border-y-transparent border-l-[9px] border-l-white" />
              )}
            </button>
          ) : (
            <>
              {beat.source === 'bilibili' && (
                <button
                  onClick={() => {
                    biliRetried.current = false
                    setBiliErr(false)
                  }}
                  className="shrink-0 text-[11px] px-2 py-1 rounded-full text-[#3B5BFD] bg-blue-50"
                  title="直链加载失败已降级为内嵌播放器，点我重试直链"
                >
                  重试直链
                </button>
              )}
              <button
                onClick={() => setEmbedOpen((v) => !v)}
                className="shrink-0 text-[11px] px-2.5 py-1 rounded-full bg-neutral-100 text-neutral-500 active:bg-neutral-200"
              >
                {embedOpen ? '收起' : '播放器'}
              </button>
            </>
          )}

          <button
            onClick={onDetach}
            className="shrink-0 text-neutral-300 text-lg leading-none px-1"
            aria-label="移除伴奏"
          >
            ×
          </button>
        </div>

        {hasOwnControls && (
          <div className="flex items-center gap-2 mt-1.5">
            <span className="text-[10px] text-neutral-400 w-9">{fmt(cur)}</span>
            <input
              type="range"
              min={0}
              max={dur || 0}
              step={0.1}
              value={cur}
              onChange={(e) => seek(Number(e.target.value))}
              className="flex-1 h-1 accent-[#3B5BFD]"
            />
            <span className="text-[10px] text-neutral-400 w-9 text-right">{fmt(dur)}</span>
          </div>
        )}
      </div>

      {/* B站 / 网易云：官方内嵌播放器 */}
      {embedUrl && embedOpen && (
        <div className="mt-1.5 rounded-xl overflow-hidden shadow-sm bg-black">
          <iframe
            src={embedUrl}
            className={`w-full border-0 ${beat.source === 'netease' ? 'h-[86px]' : 'aspect-video'}`}
            allow="autoplay; encrypted-media; fullscreen"
            allowFullScreen
            title="伴奏播放器"
          />
        </div>
      )}

      {/* 隐藏的真实播放器 */}
      {beat.source === 'youtube' && (
        <div className="w-px h-px overflow-hidden absolute -left-[9999px]">
          <div ref={ytHost} />
        </div>
      )}
      {audioSrc && (
        <audio
          ref={audioRef}
          src={audioSrc}
          preload="metadata"
          onTimeUpdate={(e) => setCur(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
          onEnded={() => setPlaying(false)}
          onError={onBiliAudioError}
        />
      )}
    </div>
  )
}
