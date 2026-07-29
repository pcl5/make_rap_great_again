import { useState } from 'react'
import { loadAISettings, saveAISettings, callAI, type AISettings } from '../ai'

export default function Settings({ onBack }: { onBack: () => void }) {
  const [s, setS] = useState<AISettings>(() => loadAISettings())
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null)

  const update = (patch: Partial<AISettings>) => {
    const next = { ...s, ...patch }
    setS(next)
    saveAISettings(next)
    setTestResult(null)
  }

  const test = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const out = await callAI([{ role: 'user', content: '只回复两个字：正常' }], 0)
      setTestResult({ ok: true, msg: `连接正常 · ${out.trim().slice(0, 12)}` })
    } catch (e) {
      setTestResult({ ok: false, msg: String(e) })
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="min-h-dvh bg-[#F5F6F8] text-neutral-900">
      <div className="max-w-md mx-auto px-4 pt-4 pb-10">
        <div className="flex items-center">
          <button
            onClick={onBack}
            className="relative z-10 shrink-0 text-2xl text-neutral-800 leading-none pr-2"
            aria-label="返回"
          >
            ‹
          </button>
          <h1 className="flex-1 text-center text-lg font-semibold -ml-5">AI 设置</h1>
        </div>

        <div className="mt-6 bg-white rounded-2xl shadow-sm px-4 py-4 space-y-4">
          <div>
            <label className="text-xs text-neutral-400">接口地址</label>
            <input
              value={s.baseUrl}
              onChange={(e) => update({ baseUrl: e.target.value })}
              placeholder="https://api.deepseek.com"
              className="mt-1 w-full text-sm px-3 py-2.5 rounded-lg bg-neutral-100 outline-none"
            />
          </div>
          <div>
            <label className="text-xs text-neutral-400">API Key</label>
            <input
              type="password"
              value={s.apiKey}
              onChange={(e) => update({ apiKey: e.target.value })}
              placeholder="sk-..."
              className="mt-1 w-full text-sm px-3 py-2.5 rounded-lg bg-neutral-100 outline-none placeholder:text-neutral-300"
            />
          </div>
          <div>
            <label className="text-xs text-neutral-400">模型</label>
            <input
              value={s.model}
              onChange={(e) => update({ model: e.target.value })}
              placeholder="deepseek-chat"
              className="mt-1 w-full text-sm px-3 py-2.5 rounded-lg bg-neutral-100 outline-none"
            />
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={test}
              disabled={testing}
              className="px-4 py-2 rounded-lg bg-[#3B5BFD] text-white text-sm active:opacity-80 disabled:opacity-50"
            >
              {testing ? '测试中…' : '测试连接'}
            </button>
            {testResult && (
              <span className={`text-xs ${testResult.ok ? 'text-emerald-500' : 'text-red-500'}`}>
                {testResult.ok ? '✓ ' : '✕ '}
                {testResult.msg}
              </span>
            )}
          </div>
        </div>

        <div className="mt-4 px-2 text-xs text-neutral-400 leading-relaxed">
          <p>支持任何 OpenAI 兼容接口：DeepSeek、Kimi、通义、本地 Ollama 等。</p>
          <p className="mt-1">Key 只存在本机浏览器，服务器不落盘，代码可放心开源。</p>
          <p className="mt-1">
            没有 Key？去{' '}
            <a
              href="https://platform.deepseek.com"
              target="_blank"
              rel="noreferrer"
              className="text-[#3B5BFD]"
            >
              platform.deepseek.com
            </a>{' '}
            注册即送额度。
          </p>
        </div>
      </div>
    </div>
  )
}
