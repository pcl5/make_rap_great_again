// 构建本地押韵词典：phrase-pinyin-data → src/data/rhymeDict.json
// 用法：node scripts/build-rhyme-dict.mjs /tmp/phrase-pinyin.txt
import fs from 'node:fs'
import { pinyin } from 'pinyin-pro'

const SRC = process.argv[2] || '/tmp/phrase-pinyin.txt'
const OUT = new URL('../src/data/rhymeDict.json', import.meta.url)

const INITIALS = [
  'zh', 'ch', 'sh',
  'b', 'p', 'm', 'f', 'd', 't', 'n', 'l',
  'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w',
]

function splitPy(py) {
  const tone = py.match(/[1-5]$/)?.[0] ?? ''
  const body = py.replace(/[1-5]$/, '').replace(/u:/g, 'ü').replace(/v/g, 'ü')
  const initial = INITIALS.find((i) => body.startsWith(i))
  return { final: initial ? body.slice(initial.length) : body, tone }
}

const idx1 = {} // final -> [[word, tone]]
const idx2 = {} // final1+final2 -> [[word, tone1tone2]]
const seen = new Set()

const lines = fs.readFileSync(SRC, 'utf8').split('\n')
let count = 0
for (const line of lines) {
  if (!line || line.startsWith('#')) continue
  const word = line.split(':')[0].trim()
  if (word.length < 2 || word.length > 4) continue
  if (!/^[一-龥]+$/.test(word)) continue
  if (seen.has(word)) continue
  seen.add(word)

  const pys = pinyin(word, { toneType: 'num', type: 'array' })
  if (pys.length !== word.length) continue
  const parts = pys.map(splitPy)
  if (parts.some((p) => !p.final)) continue

  const last = parts[parts.length - 1]
  ;(idx1[last.final] ||= []).push([word, last.tone])

  if (parts.length >= 2) {
    const prev = parts[parts.length - 2]
    const key = `${prev.final}+${last.final}`
    ;(idx2[key] ||= []).push([word, `${prev.tone}${last.tone}`])
  }
  count++
}

// 控制体积：idx1 每个韵母最多 400 词（2 字词优先），idx2 每个组合最多 100
for (const k of Object.keys(idx1)) {
  idx1[k].sort((a, b) => a[0].length - b[0].length)
  idx1[k] = idx1[k].slice(0, 400)
}
for (const k of Object.keys(idx2)) {
  idx2[k] = idx2[k].slice(0, 100)
}

fs.mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true })
fs.writeFileSync(OUT, JSON.stringify({ idx1, idx2 }))
console.log(`words: ${count}, idx1 keys: ${Object.keys(idx1).length}, idx2 keys: ${Object.keys(idx2).length}`)
console.log(`size: ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`)
