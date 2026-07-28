// AI 客户端：读设置、走服务器代理调用 OpenAI 兼容接口（DeepSeek / Kimi / Ollama 等）

export interface AISettings {
  baseUrl: string
  apiKey: string
  model: string
}

const KEY = 'sanduan.ai.v1'

export const DEFAULT_SETTINGS: AISettings = {
  baseUrl: 'https://api.deepseek.com',
  apiKey: '',
  model: 'deepseek-chat',
}

export function loadAISettings(): AISettings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveAISettings(s: AISettings) {
  localStorage.setItem(KEY, JSON.stringify(s))
}

export function hasAIKey(): boolean {
  return !!loadAISettings().apiKey.trim()
}

export interface AIMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export async function callAI(messages: AIMessage[], temperature = 0.85): Promise<string> {
  const s = loadAISettings()
  if (!s.apiKey.trim()) {
    throw new Error('还没配置 API Key —— 点列表页右上角齿轮，填上 DeepSeek 的 Key')
  }
  const r = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      baseUrl: s.baseUrl,
      apiKey: s.apiKey,
      model: s.model,
      messages,
      temperature,
    }),
  })
  const d = await r.json()
  if (!d.ok) throw new Error(d.error || 'AI 请求失败')
  return String(d.content || '')
}

/** 把 AI 返回的多行文本清洗成候选列表：去编号、去引号、去空行 */
export function parseCandidates(content: string): string[] {
  return content
    .split(/\n+/)
    .map((l) =>
      l
        .replace(/^\s*(?:\d+[.、)]|[-*•]|第?[一二三四五]句[:：]?)\s*/, '')
        .replace(/^["'「『]|["'」』]$/g, '')
        .trim(),
    )
    .filter((l) => /[一-龥a-zA-Z]/.test(l) && l.length <= 60)
}
