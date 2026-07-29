// 三段 · 同步服务器（零依赖，Node 内置 http）
// 手机和电脑连同一 WiFi 即可同步；之后换成 Supabase 时客户端代码不用改，
// 只需要把 /api/songs 的实现替换掉。
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import { Readable } from 'node:stream'

const PORT = 7101
const DB_FILE = new URL('./db.json', import.meta.url)
const MEMORY_FILE = new URL('./memory.json', import.meta.url)

function readJSON(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

function readDB() {
  return readJSON(DB_FILE, { songs: [] })
}

function readMemory() {
  return readJSON(MEMORY_FILE, { entries: [], profiles: [] })
}

function writeDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2))
}

function writeMemory(data) {
  fs.writeFileSync(MEMORY_FILE, JSON.stringify(data, null, 2))
}

function lanIPs() {
  const ips = []
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a.family === 'IPv4' && !a.internal) ips.push({ name, address: a.address })
    }
  }
  return ips
}

function setCORS(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,PUT,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Range')
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range,Content-Length,Accept-Ranges')
}

/* ---------------- B站音频直链解析（个人项目自用方案） ----------------
 * 官方没有网页播放 API，这里用其公开接口在服务端解析出音频流地址并转发，
 * 让前端可以像本地文件一样自由控制播放/进度。仅用于自己的写词工具。
 */
const BILI_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
  Referer: 'https://www.bilibili.com',
}

const biliCache = new Map() // bvid -> { url, exp }

async function resolveBilibili(bvid) {
  const hit = biliCache.get(bvid)
  if (hit && hit.exp > Date.now()) return hit.url

  const pl = await fetch(`https://api.bilibili.com/x/player/pagelist?bvid=${bvid}`, {
    headers: BILI_HEADERS,
  }).then((r) => r.json())
  const cid = pl?.data?.[0]?.cid
  if (!cid) throw new Error('无法获取视频 cid')

  const pu = await fetch(
    `https://api.bilibili.com/x/player/playurl?bvid=${bvid}&cid=${cid}&qn=64&type=mp4&platform=html5&high_quality=1`,
    { headers: BILI_HEADERS },
  ).then((r) => r.json())
  const url = pu?.data?.durl?.[0]?.url
  if (!url) throw new Error('无法解析播放地址')

  biliCache.set(bvid, { url, exp: Date.now() + 30 * 60 * 1000 }) // 直链有时效，缓存 30 分钟
  return url
}

async function handleBiliStream(req, res, bvid) {
  try {
    const src = await resolveBilibili(bvid)
    const headers = { ...BILI_HEADERS }
    if (req.headers.range) headers.Range = req.headers.range // 支持拖进度
    const cdn = await fetch(src, { headers, redirect: 'follow' })

    const out = {
      'Content-Type': cdn.headers.get('content-type') || 'video/mp4',
      'Accept-Ranges': 'bytes',
    }
    const cl = cdn.headers.get('content-length')
    const cr = cdn.headers.get('content-range')
    if (cl) out['Content-Length'] = cl
    if (cr) out['Content-Range'] = cr

    res.writeHead(cdn.status, out)
    if (!cdn.body) return res.end()
    Readable.fromWeb(cdn.body).pipe(res)
  } catch (e) {
    res.writeHead(502, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ ok: false, error: String(e) }))
  }
}

/* ---------------- 路由 ---------------- */
const server = http.createServer(async (req, res) => {
  setCORS(res)
  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    return res.end()
  }

  const url = new URL(req.url, `http://${req.headers.host}`)

  if (url.pathname === '/api/songs' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    return res.end(JSON.stringify(readDB().songs))
  }

  if (url.pathname === '/api/songs' && req.method === 'PUT') {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      try {
        const songs = JSON.parse(body)
        if (!Array.isArray(songs)) throw new Error('not an array')
        writeDB({ songs })
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: true, count: songs.length, ts: Date.now() }))
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: false, error: String(e) }))
      }
    })
    return
  }

  if (url.pathname === '/api/bilibili/stream' && req.method === 'GET') {
    const bvid = url.searchParams.get('bvid')
    if (!bvid) {
      res.writeHead(400)
      return res.end('missing bvid')
    }
    return handleBiliStream(req, res, bvid)
  }

  /* ---------- AI 记忆库 ---------- */
  if (url.pathname === '/api/memory' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    return res.end(JSON.stringify(readMemory()))
  }

  if (url.pathname === '/api/memory' && req.method === 'PUT') {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      try {
        const mem = JSON.parse(body)
        if (!mem || (!Array.isArray(mem.entries) && !Array.isArray(mem.profiles)))
          throw new Error('bad shape')
        writeMemory({ entries: mem.entries ?? [], profiles: mem.profiles ?? [] })
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: true }))
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: false, error: String(e) }))
      }
    })
    return
  }

  /* ---------- AI 代理（OpenAI 兼容接口，如 DeepSeek） ----------
   * 前端把 baseUrl/apiKey/model/messages 发来，服务器转发，避免浏览器 CORS 问题。
   * key 只存在于请求里，不落盘。
   */
  if (url.pathname === '/api/ai/chat' && req.method === 'POST') {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', async () => {
      try {
        const { baseUrl, apiKey, model, messages, temperature } = JSON.parse(body)
        if (!baseUrl || !apiKey || !model || !Array.isArray(messages)) {
          throw new Error('缺参数：baseUrl / apiKey / model / messages')
        }
        const upstream = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            messages,
            temperature: temperature ?? 0.8,
            stream: false,
          }),
          signal: AbortSignal.timeout(60000),
        })
        const data = await upstream.json()
        if (!upstream.ok) throw new Error(data?.error?.message || `上游错误 ${upstream.status}`)
        const content = data?.choices?.[0]?.message?.content ?? ''
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: true, content }))
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: false, error: String(e) }))
      }
    })
    return
  }

  res.writeHead(404)
  res.end('not found')
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[sanduan-sync] listening on :${PORT}`)
  for (const ip of lanIPs()) console.log(`  LAN: http://${ip.address}:${PORT}`)
})
